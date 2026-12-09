// medir-pies-cuestas: how far each foot of a house avatar sits above (+) or under (-) the surface it walks on, on the QA Range's
// ramps and stairs, walking and running, up and down. No browser and no GPU: the real simulation walks the course's collision
// mesh at 20 Hz, and the real `createAvatares` (the same code the page runs) dresses a real VRM with the real clips, frame by frame
// at 60 fps, with positions interpolated like the client does. Per frame and per foot it reads every sole point and subtracts the
// surface under THAT point (a ray at the point, never the body's footprint); the worst one is the foot's clearance.
// Run: node tools/medir-pies-cuestas.ts [--avatar nomad|skelly|polybot|astrodisco] [--json out.json] [--only rampa25] [--desfases 0,0.25,0.5,...  (metres to start further back: more phases of the stride, frames pooled)]
// As a module: `crearBanco(avatar)` → { escenarios, correr(escenario) } (test/pies-cuestas.test.ts uses it).
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three/webgpu";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { createSim, spawnAvatar, step, setMesh, setSolids, setBody, solidsFrom, rayBvh, BTN_RUN, TICK_HZ } from "../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { createAvatares } from "../packages/render/src/avatares.ts";
import { sueloDeVista } from "../packages/render/src/avatares-politica.ts";
import { crearSueloTerreno } from "../packages/client/src/suelo-terreno.ts";

const RAIZ = resolve(import.meta.dirname, "..");

// --- a page-less environment: files instead of URLs, textures that need no decoding -------------------------------
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (e: unknown, o?: unknown) => {
  const u = typeof e === "string" ? e : e instanceof URL ? e.href : (e as { url: string }).url;
  if (u.startsWith("file://")) return new Response(readFileSync(new URL(u)));
  return fetchReal(e as never, o as never);
}) as typeof fetch;
const g = globalThis as unknown as Record<string, unknown>;
g.self ??= globalThis;
g.ProgressEvent ??= class extends Event { constructor(t: string, o: object) { super(t); Object.assign(this, o); } };
g.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

export type Escenario = { id: string; x: number; z0: number; z1: number; y0: number; correr: boolean; sube: boolean; grados?: number };
export type Resultado = { id: string; frames: number; izq: { peor_cm: number; hundido_gt2cm_pct: number }; der: { peor_cm: number; hundido_gt2cm_pct: number };
  /** the lower of the two feet: how far its lowest sole point is over the surface (cm): median, p95 and the largest (a run has flight phases) */
  pieMasBajo_mediana_cm: number | null; pieMasBajo_p95_cm: number | null; pieMasBajo_max_cm: number | null;
  /** a foot that touches (its lowest sole point within 2 cm of the surface): the air under the rest of its underside (the sole points at -30°, 0° and +30°) over its lowest point, cm: median and p95.
   * A foot lying on the surface reads a few cm (its own shape, see llano-*); a foot kept flat on a slope has a wedge of air under heel or toe. */
  cuna_mediana_cm: number | null; cuna_p95_cm: number | null;
  /** share of the frames (%) in which even the lower foot is more than 3 cm over the surface under it: neither foot is on the tread */ flota_gt3cm_pct: number;
  /** only in the frames where the clip itself plants a foot (the support phase, `fasesDeApoyo`): how many, and the lower foot over the surface (cm, median and p95) and the share over 3 cm */
  apoyo_frames?: number; apoyo_mediana_cm?: number | null; apoyo_p95_cm?: number | null; apoyo_gt3cm_pct?: number };

/** The QA Range's movement course: 4 stair flights (10/18/25/35 cm risers) and 4 ramps (15/25/35/45°), walked up and down, walking and running, and the flat. */
export function escenariosDelCurso(): Escenario[] {
  const PASO_X = 2.6, out: Escenario[] = [];
  for (const [i, gr] of [15, 25, 35, 45].entries()) {
    const x = -8 - (4 + i) * PASO_X + 0.8, h = 1.5, run = h / Math.tan((gr * Math.PI) / 180);
    for (const correr of [false, true]) {
      const modo = correr ? "correr" : "andar";
      out.push({ id: `rampa${gr}-${modo}-sube`, x, z0: 1.5, z1: -2 - run - 1.2, y0: 0, correr, sube: true, grados: gr });
      out.push({ id: `rampa${gr}-${modo}-baja`, x, z0: -2 - run - 1.2, z1: 1.5 + (correr ? 3 : 0), y0: h, correr, sube: false, grados: gr });
    }
  }
  for (const [i, alto] of [0.10, 0.18, 0.25, 0.35].entries()) {
    const x = -8 - i * PASO_X + 0.8;
    for (const correr of [false, true]) {
      const modo = correr ? "correr" : "andar";
      out.push({ id: `escalera${Math.round(alto * 100)}-${modo}-sube`, x, z0: 1.5, z1: -2 - 6 * 0.4 - 1.2, y0: 0, correr, sube: true });
      out.push({ id: `escalera${Math.round(alto * 100)}-${modo}-baja`, x, z0: -2 - 6 * 0.4 - 1.2, z1: 1.5, y0: 6 * alto, correr, sube: false });
    }
  }
  for (const correr of [false, true]) out.push({ id: `llano-${correr ? "correr" : "andar"}`, x: 3, z0: 12, z1: 30, y0: 0, correr, sube: false });
  return out;
}

export async function crearBanco(avatar: string) {
  const cat = JSON.parse(readFileSync(join(RAIZ, "activos/avatares/catalogo.json"), "utf8")) as { modelos: { id: string; nombre: string; fichero: string }[]; animaciones: Record<string, { fichero: string; pasoPorCadera: number; duracion?: number }> };
  const url = (f: string) => `file://${join(RAIZ, f)}`;
  const modelo = cat.modelos.find((m) => m.id.toLowerCase().includes(avatar));
  if (!modelo) throw new Error(`no avatar «${avatar}»: ${cat.modelos.map((m) => m.id).join(", ")}`);
  const catalogo = {
    modelos: [{ nombre: modelo.nombre, url: url(modelo.fichero) }],
    animaciones: Object.fromEntries(Object.entries(cat.animaciones).map(([k, a]) => [k, { url: url(a.fichero), pasoPorCadera: a.pasoPorCadera, duracion: a.duracion }])),
  };

  // the QA Range's collision mesh, as the server builds it
  const plantilla = join(RAIZ, "plantillas/qa-range");
  const vivos = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(join(plantilla, "datos/objetos.jsonl"), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(l) as { op: string; key: string; value?: Record<string, unknown> };
    if (e.op === "s" && e.value) vivos.set(e.key, e.value); else if (e.op === "d") vivos.delete(e.key);
  }
  const malla = await construirMalla((h, ext) => { try { return new Uint8Array(readFileSync(join(plantilla, "datos/activos", `${h}.${ext}`))); } catch { return null; } })([...vivos]);
  if (!malla) throw new Error("the QA Range has no collision mesh");
  const bvh = malla;
  const solidos = solidsFrom([...vivos]);
  /** The surface under (x, z) seen from `desde` metres up: a ray straight down at that exact point (the truth the feet are judged against). */
  const superficie = (x: number, z: number, desde: number): number => { const h = rayBvh(bvh, fx(x), fx(desde), fx(z), 0, -65536, 0, fx(desde + 5)); return Math.max(0, h ? h.y / 65536 : -Infinity); }; // the flat plaza (0) is under everything

  const world = new THREE.Group();
  // what the page wires from the client session (render/index.ts): the ground the simulation walks on, per scenario
  let ts: ReturnType<typeof crearSueloTerreno> | null = null;
  const avs = createAvatares({
    world, mobile: false, xr: () => false, catalogo, yo: () => 0, mando: () => true,
    suelo: sueloDeVista(() => [], () => ts), punto: (x, z, y) => ts?.punto(x, z, y) ?? NaN,
  });
  const { crearCargador } = await import("../packages/render/src/avatares-vrm.ts");
  const plant = await crearCargador().modelo(catalogo.modelos[0].url);
  const nombreHueso = (h: "leftFoot" | "rightFoot") => plant.vrm.humanoid.getRawBoneNode(h)!.name;
  const SOLE = 7; // SUELA_PUNTOS
  const pasoMs = 1000 / 60, tickMs = 1000 / TICK_HZ;
  const vuelta = () => new Promise<void>((r) => setImmediate(r));

  // warm-up: dress the avatar and fetch the clips, standing on the flat
  {
    const a = new THREE.Object3D(); world.add(a); a.position.set(3, 0.85, 12);
    avs.precargar(["quieto", "andar", "brioso", "trotar", "correr"]);
    for (let f = 0; f < 600; f++) { avs.sync(a, new Map(), false, 5e4 + f * pasoMs); await vuelta(); await new Promise((r) => setTimeout(r, 2)); if (avs.stats().animaciones.length >= 5 && avs.raiz("yo")) break; }
    world.remove(a);
  }
  const cabecera = `avatar ${modelo.nombre}: clips ${avs.stats().animaciones.join(",")}, dressed ${!!avs.raiz("yo")}, errors ${avs.stats().errores}`;

  async function correr(e0: Escenario, traza?: (f: { z: number; y: number; izq: number; der: number; raizY: number; pie: number[]; sup: number[]; pz: number[] }) => void, desfases: number[] = [0]): Promise<Resultado> {
    // `desfases`: metres to start the same run further back (so the clip meets the stairs at another phase of its stride); the frames of all of them are pooled
    const L = [{ n: 0, min: Infinity, mal: 0 }, { n: 0, min: Infinity, mal: 0 }], bajos: number[] = [], cunas: number[] = [], mascara: boolean[] = [];
    for (const des of desfases) {
    const e: Escenario = { ...e0, z0: e0.z0 + (e0.z1 < e0.z0 ? des : -des) };
    const serie: { f: number; bx: number; bz: number; p: number[] }[] = [], n0 = bajos.length;
    const s = createSim(2, 1), ent = spawnAvatar(s, 0);
    setMesh(s, bvh); setSolids(s, solidos);
    setBody(s, ent, { x: fx(e.x), y: fx(e.y0), z: fx(e.z0), vy: 0, air: 0, buf: 0 });
    ts = crearSueloTerreno(s, bvh);
    const ancla = new THREE.Object3D(); world.add(ancla);
    const dir = e.z1 < e.z0 ? -1 : 1;
    const pos = (): { x: number; y: number; z: number } => { const t = s.tf.cols; return { x: fxToFloat(t.x[ent]), y: fxToFloat(t.y[ent]), z: fxToFloat(t.z[ent]) }; };
    let anterior = pos(), actual = pos(), tAhora = 0;
    const huesos: THREE.Object3D[] = [];
    const pt = new THREE.Vector3();
    const mover = (anda: boolean) => {
      step(s, new Int32Array([ent, 0, anda ? 127 * dir : 0, anda && e.correr ? BTN_RUN : 0]));
      anterior = actual; actual = pos();
    };
    // 1.5 s standing at the start (the clips arrive and the idle settles), then walk until the far end
    let caminando = false, ahora = 1e5, fin = false, margen = 0, sinSuelo = false;
    for (let f = 0; f < 30 * 60 && !fin; f++) {
      if (f === 30 && Math.abs(actual.y - e.y0) > 0.03) { sinSuelo = true; break; } // this start has no floor under it (further back than the landing): not a run of the stairs
      ahora += pasoMs; tAhora += pasoMs;
      while (tAhora >= tickMs) { tAhora -= tickMs; if (!caminando && f * pasoMs > 1500) caminando = true; mover(caminando); }
      const k = tAhora / tickMs;
      ancla.position.set(anterior.x + (actual.x - anterior.x) * k, anterior.y + (actual.y - anterior.y) * k + 0.85, anterior.z + (actual.z - anterior.z) * k);
      avs.sync(ancla, new Map(), false, ahora);
      if (f % 20 === 0) await vuelta(); // fetches and the dynamic import resolve between frames
      const raiz = avs.raiz("yo");
      if (raiz && !huesos.length) for (const n of [nombreHueso("leftFoot"), nombreHueso("rightFoot")]) huesos.push(raiz.getObjectByName(n)!);
      if (!raiz || !caminando) continue;
      world.updateMatrixWorld(true);
      const llegado = dir < 0 ? actual.z <= e.z1 : actual.z >= e.z1;
      if (llegado) { if (++margen > 20) fin = true; continue; }
      if (Math.abs(actual.z - e.z0) < 0.6) continue; // the start-up
      const clip = avs.stats().lista[0]?.clip; if (clip === "quieto" || clip === "saltar") continue;
      const c: number[] = [], dbgPie: number[] = [], dbgSup: number[] = [], dbgZ: number[] = [];
      for (let lado = 0; lado < 2; lado++) {
        huesos[lado].updateWorldMatrix(true, false);
        let mejor = Infinity;
        const P: { x: number; y: number; z: number; sup: number }[] = [];
        for (let q = 0; q < SOLE; q++) {
          pt.fromArray(plant.suela!, (lado * SOLE + q) * 3).applyMatrix4(huesos[lado].matrixWorld);
          const sup = superficie(pt.x, pt.z, pt.y + 0.5);
          if (Number.isFinite(sup)) { mejor = Math.min(mejor, pt.y - sup); P.push({ x: pt.x, y: pt.y, z: pt.z, sup }); }
        }
        if (!Number.isFinite(mejor)) continue;
        if (mejor < 0.02 && P.length === SOLE) { // planted: the air under the sole's underside (the points at -30, 0 and +30 degrees: heel, flat, ball), over the lowest point
          const bajo = [P[2], P[3], P[4]].map((q) => q.y - q.sup);
          cunas.push(Math.max(...bajo) - mejor);
        }
        c.push(mejor);
        if (traza) { let k = 0, cm = Infinity; for (let q = 0; q < SOLE; q++) { pt.fromArray(plant.suela!, (lado * SOLE + q) * 3).applyMatrix4(huesos[lado].matrixWorld); const cq = pt.y - superficie(pt.x, pt.z, pt.y + 0.5); if (cq < cm) { cm = cq; k = q; } } pt.fromArray(plant.suela!, (lado * SOLE + k) * 3).applyMatrix4(huesos[lado].matrixWorld); dbgPie.push(pt.y); dbgSup.push(superficie(pt.x, pt.z, pt.y + 0.5)); dbgZ.push(pt.z); }
        const p = L[lado]; p.n++; p.min = Math.min(p.min, mejor); if (mejor < -0.02) p.mal++;
      }
      if (c.length === 2) { bajos.push(Math.min(c[0], c[1])); serie.push({ f, bx: ancla.position.x, bz: ancla.position.z, p: [0, 1].flatMap((l) => [huesos[l].matrixWorld.elements[12], huesos[l].matrixWorld.elements[14]]) }); traza?.({ z: actual.z, y: actual.y, izq: c[0], der: c[1], raizY: raiz.position.y, pie: dbgPie, sup: dbgSup, pz: dbgZ }); }
    }
    world.remove(ancla);
    if (sinSuelo) continue;
    mascara.push(...fasesDeApoyo(serie, bajos.length - n0));
    }
    const cm = (m: number) => Math.round(m * 1000) / 10;
    const med = bajos.slice().sort((a, b) => a - b), cu = cunas.slice().sort((a, b) => a - b);
    const lado = (p: typeof L[number]) => ({ peor_cm: cm(p.min), hundido_gt2cm_pct: Math.round((100 * p.mal) / Math.max(1, p.n)) });
    const flota = bajos.filter((b) => b > 0.03).length;
    // the support phase: the frames in which a foot is in stance (see `fasesDeApoyo`)
    const ap = bajos.filter((_, i) => mascara[i]).sort((a, b) => a - b);
    const apoyo = {
      apoyo_frames: ap.length, apoyo_mediana_cm: ap.length ? cm(ap[ap.length >> 1]) : null, apoyo_p95_cm: ap.length ? cm(ap[Math.floor(ap.length * 0.95)]) : null,
      apoyo_gt3cm_pct: Math.round((100 * ap.filter((b) => b > 0.03).length) / Math.max(1, ap.length)),
    };
    return { id: e0.id, frames: L[0].n, izq: lado(L[0]), der: lado(L[1]), flota_gt3cm_pct: Math.round((100 * flota) / Math.max(1, bajos.length)), pieMasBajo_mediana_cm: med.length ? cm(med[med.length >> 1]) : null, pieMasBajo_p95_cm: med.length ? cm(med[Math.floor(med.length * 0.95)]) : null, pieMasBajo_max_cm: med.length ? cm(med[med.length - 1]) : null,
      cuna_mediana_cm: cu.length ? cm(cu[cu.length >> 1]) : null, cuna_p95_cm: cu.length ? cm(cu[Math.floor(cu.length * 0.95)]) : null, ...apoyo };
  }
  /**
   * Which measured frames are SUPPORT frames: some foot is in stance, i.e. its ankle moves over the ground at less than a quarter of the body's speed (a foot in flight or
   * swing moves faster than the body). This is the gait's own definition and does not look at the floor, so it holds on any stair. A run's clip has long phases with no foot
   * in stance (the lower foot is a median 9.9 cm over the flat), so «the lower foot over the tread» is a fault only in the frames where a foot is meant to be down.
   * Needs the frame before and after (consecutive frames, by index `f`); a frame without both is not support.
   */
  function fasesDeApoyo(serie: { f: number; bx: number; bz: number; p: number[] }[], n: number): boolean[] {
    const out: boolean[] = new Array(n).fill(false);
    for (let i = 1; i < serie.length - 1; i++) {
      const a = serie[i - 1], b = serie[i + 1];
      if (b.f - a.f !== 2 || serie[i].f - a.f !== 1) continue;
      const cuerpo = Math.hypot(b.bx - a.bx, b.bz - a.bz);
      for (let lado = 0; lado < 2; lado++) if (Math.hypot(b.p[lado * 2] - a.p[lado * 2], b.p[lado * 2 + 1] - a.p[lado * 2 + 1]) < 0.25 * cuerpo) out[i] = true;
    }
    return out;
  }
  return { escenarios: escenariosDelCurso(), correr, cabecera, nombre: modelo.nombre };
}

if (import.meta.main) {
  const arg = (k: string): string | undefined => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : undefined; };
  const banco = await crearBanco(arg("avatar") ?? "nomad");
  console.log(`# ${banco.cabecera}`);
  const salida: Resultado[] = [];
  for (const e of banco.escenarios) {
    if (arg("only") && !arg("only")!.split(",").every((k) => e.id.includes(k))) continue; // `--only escalera,correr`: every part must match
    const r = await banco.correr(e, undefined, arg("desfases") ? arg("desfases")!.split(",").map(Number) : [0]); salida.push(r);
    console.log(JSON.stringify(r));
  }
  if (arg("json")) writeFileSync(arg("json")!, JSON.stringify({ avatar: banco.nombre, resultados: salida }, null, 1));
  process.exit(0);
}
