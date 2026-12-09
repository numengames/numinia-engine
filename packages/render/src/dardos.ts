// dardos (3D, v1): the dartboards of the world and the one on your real wall.
// · crearDianas3D: every board near you stands in the plaza — a backboard on a post, the painted board (diana.ts, one
//   canvas texture shared by all), the throwing line on the ground, and the darts stuck in it right now (anyone's).
//   The board is drawn ESCALA_PLAZA times its real size so you can read it from the third-person camera.
// · crearDianaAR: a JuegoAR (ar.ts) — look at a wall (or the floor, or nothing: then it stands in front of you), tap or
//   pull the trigger and a real-size board hangs there (anchored, 1.73 m centre when it stands on the floor). Then:
//   PRESS and HOLD (a tap held on a phone, the trigger on a headset): a power bar beside the board fills and empties;
//   RELEASE: the dart goes where your ray points (the tap's ray / the controller's) with the bar's strength. The page
//   sends that (x, y in board radii, fuerza) and the server's answer lands the dart on the board.
//   On a headset, when the page passes `tiro` (the VR maths, features/dardos/lanzamiento.ts): no power bar. A round table
//   (78 cm, a standard table's height) stands beside you with THREE darts, no more; the trigger (or a pinch) takes one INTO
//   YOUR HAND (between the thumb and the index finger on a tracked hand), and letting go throws it with the hand's own speed
//   and direction, on a real gravity arc; it may land anywhere on the wall, not only on the board. Too slow or backwards and
//   it falls: it stays on the floor until you pick it up from there. Darts never come back on their own: the reset
//   button on the table (red when you are out) brings the three back; each dart's score pops out of the board.
// Procedural, no .glb. Per board in the plaza: 4 draw calls + 1 per dart (merged dart geometry).
import * as THREE from "three/webgpu";
import { pintarDiana, PINTADA, RADIO_M, ALTURA_M, LINEA_M } from "./diana.ts";
import type { JuegoAR, RayoAR, ManoAR } from "./ar.ts";
import { crearGuia, crearCartelGuia, lineasPaso, lineasCheck, textoSaltar, PASOS_GUIA, CHECK_S, type EventoGuia } from "./dardos-guia.ts";
import { crearConfeti } from "./dardos-confeti.ts";
import { crearManoFantasma } from "./dardos-mano-fantasma.ts";

export type Sitio3D = { id: string; x: number; y: number; z: number; rumbo: number; ocupado?: boolean };
export type Dardo3D = { quien: number; sitio: string; numero: number; x: number; y: number; cuando?: number };
/** The boards in the plaza are this many times their real size (a 0.45 m board is a speck from the camera). */
export const ESCALA_PLAZA = 2.4;
/** The ideal strength (features/dardos FUERZA_IDEAL): the power bar marks it. */
export const IDEAL = 0.65;
/** Half-width of the straight-throw window of the AR wall bar (features/dardos ZONA_FUERZA.ar; test/dardos-barra.test.ts checks they agree).
 *  The page passes the real table's number (`zona`); this is only the default. */
export const ZONA_AR = 0.06;
/** One full fill of the power bar (s); it then empties at the same pace and fills again. */
export const CICLO_S = 1.1;
/** Gravity of the drawn flights and falls (m/s²). */
export const G = 9.81;
/** A thrown dart, read by the page from the hand's motion (`tiro`), or null = not a throw (the dart falls). */
export type TiroAR = { x: number; y: number; fuerza: number; ms: number } | null;
/** What `tiro` gets: the face (centre, normal toward you, right, metres per board radius), the hand at release, its samples. */
export type GestoAR = { cara: { c: [number, number, number]; n: [number, number, number]; r: [number, number, number]; m: number }; p: [number, number, number]; muestras: { t: number; x: number; y: number; z: number }[]; fin: number; mano: boolean };
/** Darts on the table, and how long (ms) the hand's samples are kept. */
export const DARDOS_MESA = 3;
const GUARDA_MS = 700;
/** The table's top over the floor (a tall bar table, so you see it as you come in: 01-12), a standing person's eyes over the
 *  floor, and how near (m) a hand must close to pick a dart up from the floor. */
export const ALTO_MESA = 0.92, OJOS_M = 1.6, COGER_M = 0.35;
/** Where the table goes when the board is hung: this far ahead of you toward the board, and this far to your right (m). In front,
 *  not beside you (01-12: «la mesa tiene que salir delante del jugador y la tiene que ver claramente cuando entre»). */
export const MESA_DELANTE_M = 0.6, MESA_DERECHA_M = 0.15;
/** How near the table a hand must close to take a dart, how near a stuck dart to pull it out, and how near your head's floor
 *  point a falling dart is «on your foot» (m). */
export const MESA_COGER_M = 0.32, SACAR_M = 0.08, PIE_M = 0.13, CAMBIO_M = 0.12;
/** Seconds a blood puddle stays (it fades out over the last 1.5). */
export const CHARCO_S = 5;
/** Start guide (01-12): a step-by-step tutorial on a headset (dardos-guia.ts), only the first time, and missing never
 *  brings it back («cuando fallas no debería de salir el tutorial»). The ghost hand's act-out loop lasts GUIA_S seconds. */
export const GUIA_S = 2.6;
/** One arc of a body under gravity that starts at `a` and is at `b` after `T` s: the start velocity (pure). */
export function velocidadArco(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, T: number): [number, number, number] {
  return [(b.x - a.x) / T, (b.y - a.y) / T + 0.5 * G * T, (b.z - a.z) / T];
}

/** Where a ray meets a board face's plane (z = 0, the face's own space), in board radii (x right, y up). Shared by
 * the plaza's miniature boards and the AR board on your wall (ar.ts had its own copy; motor-vr t_5f6ff048). Null if
 * the ray is parallel to the face or points away from it. Pure: `invCara` is the face's world matrix, inverted. */
export function rayoEnCara(invCara: THREE.Matrix4, origen: THREE.Vector3, dir: THREE.Vector3): { x: number; y: number } | null {
  const o0 = origen.clone().applyMatrix4(invCara);
  const d0 = dir.clone().transformDirection(invCara);
  if (Math.abs(d0.z) < 1e-4) return null;
  const t = -o0.z / d0.z;
  if (t <= 0) return null;
  const p = o0.addScaledVector(d0, t);
  const c = (v: number) => Math.max(-3, Math.min(3, v / RADIO_M));
  return { x: c(p.x), y: c(p.y) };
}

let texturaComun: THREE.CanvasTexture | null = null;
function texturaDiana(): THREE.CanvasTexture {
  if (texturaComun) return texturaComun;
  const c = document.createElement("canvas"); c.width = c.height = 512;
  pintarDiana(c.getContext("2d")!, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (texturaComun = t);
}
/** A dart pointing along -z (tip at the origin), in metres of a REAL dart (15 cm): barrel, shaft and a cross of flights. */
function geometriaDardo(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  // the house's look, like the hands (dark graphite, cream, the ray's gold): a cream needle, a graphite barrel with two gold
  // rings, a slim shaft, and THREE real feathers (28-11): curved vanes, cream at the quill turning gold at the edge
  const punta = new THREE.ConeGeometry(0.0022, 0.022, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.011);
  const barril = new THREE.CylinderGeometry(0.0042, 0.0048, 0.046, 10).rotateX(Math.PI / 2).translate(0, 0, 0.045);
  const aro1 = new THREE.TorusGeometry(0.0049, 0.0009, 4, 12).translate(0, 0, 0.032), aro2 = new THREE.TorusGeometry(0.0049, 0.0009, 4, 12).translate(0, 0, 0.058);
  const cana = new THREE.CylinderGeometry(0.0016, 0.0022, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, 0.093);
  const colores: [THREE.BufferGeometry, number, number?][] = [[punta, 0xf3e6c8], [barril, 0x2b2f36], [aro1, 0xffd27a], [aro2, 0xffd27a], [cana, 0x1a1c20]];
  // a feather: a teardrop vane along +z (the quill at x = 0), swept back and lightly cupped
  const pluma = new THREE.Shape(); pluma.moveTo(0, 0); pluma.bezierCurveTo(0.012, 0.004, 0.019, 0.02, 0.016, 0.04); pluma.bezierCurveTo(0.012, 0.046, 0.004, 0.047, 0, 0.044); pluma.lineTo(0, 0);
  for (let k = 0; k < 3; k++) {
    const g = new THREE.ShapeGeometry(pluma, 6); const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, Math.sin((x / 0.019) * Math.PI) * 0.0015, y); } // cupped
    g.computeVertexNormals(); g.rotateZ((k * Math.PI * 2) / 3).translate(0, 0, 0.098);
    colores.push([g, 0xf3e6c8, 0xffd27a]);
  }
  for (const [g, c, borde] of colores) {
    const ni = g.index ? g.toNonIndexed() : g; const col = new THREE.Color(c), b = new THREE.Color(borde ?? c), m = new THREE.Color(); const n = ni.attributes.position.count; const a = new Float32Array(n * 3);
    const pos = ni.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) { const r = borde === undefined ? 0 : Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / 0.018); m.copy(col).lerp(b, r); a[i * 3] = m.r; a[i * 3 + 1] = m.g; a[i * 3 + 2] = m.b; }
    ni.setAttribute("color", new THREE.BufferAttribute(a, 3)); if (ni.attributes.uv) ni.deleteAttribute("uv"); partes.push(ni);
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const g of partes) { pos.push(...(g.attributes.position.array as Float32Array)); nor.push(...(g.attributes.normal.array as Float32Array)); col.push(...(g.attributes.color.array as Float32Array)); }
  const m = new THREE.BufferGeometry();
  m.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return m;
}
let dardoGeo: THREE.BufferGeometry | null = null, dardoMat: THREE.MeshStandardMaterial | null = null, dardoMatSinLuz: THREE.MeshBasicMaterial | null = null;
/** A dart mesh (merged geometry, one shared material). `sinLuz`: the AR wall board's (see `cara`): the vertex colours as they are, no lights. */
export const dardoMalla = (sinLuz = false) => new THREE.Mesh((dardoGeo ??= geometriaDardo()), sinLuz ? (dardoMatSinLuz ??= new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })) : (dardoMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide })));

/** A board face (real size) + its dark backboard; the face is the +z side, its centre at the origin.
 *  `sinLuz` (the board on your real wall, AR): plain unlit materials. On the Quest the lit materials of an AR session
 *  (MeshStandardMaterial: the board, the darts and the hands) were drawn BLACK while the unlit ones (the power bar, the aim dot)
 *  were fine, so «En tu pared» showed a black square. IWER does not reproduce that (it draws with the base layer, the Quest
 *  with a projection layer); a wall board needs no world light anyway: the painted texture already carries its colours and
 *  the room is lit by the real lamps. The boards in the plaza keep their lit materials. */
function cara(sinLuz = false): THREE.Group {
  const g = new THREE.Group();
  const R = RADIO_M * PINTADA;
  const mat = (color: number, rugosidad: number, mapa?: THREE.Texture): THREE.Material => sinLuz
    ? new THREE.MeshBasicMaterial(mapa ? { map: mapa } : { color })
    : new THREE.MeshStandardMaterial(mapa ? { map: mapa, roughness: rugosidad } : { color, roughness: rugosidad });
  const tabla = new THREE.Mesh(new THREE.BoxGeometry(R * 2.5, R * 2.5, 0.025).translate(0, 0, -0.0125), mat(0x2b2f36, 0.9));
  const disco = new THREE.Mesh(new THREE.CircleGeometry(R, 64).translate(0, 0, 0.012), mat(0xffffff, 0.85, texturaDiana()));
  const canto = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.012, 64, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.006), mat(0x1a1c20, 0.5));
  g.add(tabla, disco, canto);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
export function crearDianas3D(h: { world: THREE.Object3D }) {
  type Una = { g: THREE.Group; face: THREE.Group; dardos: Map<string, THREE.Mesh>; s: Sitio3D };
  const dianas = new Map<string, Una>();
  const S = ESCALA_PLAZA;
  const poste = new THREE.CylinderGeometry(0.07, 0.09, 1, 8).translate(0, 0.5, 0);
  const posteMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
  const lineaMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0x3a2a00 });
  const crear = (s: Sitio3D): Una => {
    const g = new THREE.Group(); g.name = `dardos:${s.id}`;
    const face = cara(); face.scale.setScalar(S); face.position.set(0, ALTURA_M * 1.15, 0.12); g.add(face);
    const p = new THREE.Mesh(poste, posteMat); p.scale.set(1, ALTURA_M * 1.15 + RADIO_M * PINTADA * S, 1); g.add(p);
    const linea = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.08).translate(0, 0.01, 0), lineaMat); linea.position.set(0, 0, LINEA_M * 1.1); g.add(linea);
    h.world.add(g);
    return { g, face, dardos: new Map(), s };
  };
  const ganchos = new Set<(dt: number) => void>();
  return {
    /** AR-D4 handles (dardos-duelo-plaza-3d.ts): a board's group and face, one stuck dart's mesh, and a per-frame hook. */
    grupo: (id: string) => { const d = dianas.get(id); return d ? { g: d.g, face: d.face } : null; },
    malla: (id: string, quien: number, numero: number): THREE.Object3D | null => dianas.get(id)?.dardos.get(`${quien}:${numero}`) ?? null,
    alFotograma(fn: (dt: number) => void): () => void { ganchos.add(fn); return () => ganchos.delete(fn); },
    actualizar(dt: number): void { for (const fn of ganchos) fn(dt); },
    sitios(lista: Sitio3D[]): void {
      const vivos = new Set(lista.map((s) => s.id));
      for (const [id, d] of dianas) if (!vivos.has(id)) { h.world.remove(d.g); dianas.delete(id); }
      for (const s of lista) {
        const d = dianas.get(s.id) ?? crear(s); dianas.set(s.id, d); d.s = s;
        d.g.position.set(s.x, s.y, s.z); d.g.rotation.y = (s.rumbo * Math.PI) / 180;
      }
    },
    clavados(lista: Dardo3D[]): void {
      const vistos = new Map<string, Set<string>>();
      for (const x of lista) {
        const d = dianas.get(x.sitio); if (!d) continue;
        const k = `${x.quien}:${x.numero}`;
        (vistos.get(x.sitio) ?? vistos.set(x.sitio, new Set()).get(x.sitio)!).add(k);
        let m = d.dardos.get(k);
        if (!m) { m = dardoMalla(); d.face.add(m); d.dardos.set(k, m); }
        const fuera = Math.hypot(x.x, x.y) > PINTADA * 1.2; // way off: it falls under the board
        m.position.set(x.x * RADIO_M, fuera ? -RADIO_M * PINTADA * 1.3 : x.y * RADIO_M, 0.012);
        m.rotation.set(fuera ? Math.PI / 2.4 : 0.08 * ((x.numero % 3) - 1), 0.1 * ((x.numero % 2) - 0.5), 0);
      }
      for (const [id, d] of dianas) { const v = vistos.get(id); for (const [k, m] of d.dardos) if (!v?.has(k)) { d.face.remove(m); d.dardos.delete(k); } }
    },
    /** Where a board's throwing line is and which way to face it (radians, the avatar's rumbo), or null. */
    linea(id: string): { x: number; z: number; rumbo: number } | null {
      const d = dianas.get(id); if (!d) return null;
      const a = (d.s.rumbo * Math.PI) / 180, L = LINEA_M * 1.1;
      return { x: d.s.x + Math.sin(a) * L, z: d.s.z + Math.cos(a) * L, rumbo: a + Math.PI };
    },
    /** VR (J10, motor-vr t_5f6ff048): where a hand's ray meets this board's face (board radii), or null (no board,
     * or the ray does not reach the face). `dardos-vr.ts` throws along whichever controller's ray sent this; plain
     * numbers in, not a THREE.Vector3 (a page never needs to import three for this). */
    apuntar(id: string, origen: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }): { x: number; y: number } | null {
      const d = dianas.get(id); if (!d) return null;
      d.face.updateMatrixWorld();
      return rayoEnCara(new THREE.Matrix4().copy(d.face.matrixWorld).invert(), new THREE.Vector3(origen.x, origen.y, origen.z), new THREE.Vector3(dir.x, dir.y, dir.z));
    },
    /** VR throws (dardos-vr.ts, lazy: it does the maths): a board's group, its scaled face and its site. */
    una: (id: string) => dianas.get(id),
    contar: () => ({ dianas: dianas.size, dardos: [...dianas.values()].reduce((n, d) => n + d.dardos.size, 0) }),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
export type FaseAR = "buscando" | "colocada";
export type DianaAR = JuegoAR & {
  /** The darts the server landed on this board (this player's turn and anyone's near: same list as the plaza). */
  clavados(lista: Dardo3D[]): void;
  /** Take the board off the wall and look for a place again. */
  recolocar(): void;
  /** Show or hide the machine's own display (a duel puts its two-player scoreboard there instead). */
  pantallaVisible?(v: boolean): void;
  /** The machine's display over the board: first line big (e.g. «Tirada 47»), then one per player. */
  marcador?(lineas: string[]): void;
  /** Every dart back on the table (the reset button on the table does the same; for a key, an HTML button or an agent). */
  reiniciar(): void;
  /** Leave the start guide (its «Saltar guía» button does the same; for a key, an HTML button or an agent). */
  saltarGuia?(): void;
  /** A dart's score pops out of the board where it landed (board radii), then rises and fades. `anillo`: gold for a triple, a double or the bull. */
  puntos?(texto: string, x: number, y: number, anillo?: string): void;
  estado(): { fase: FaseAR; pared: boolean | null; cargando: boolean; potencia: number; lanzados: number; clavados: number; ultimo: { x: number; y: number; fuerza: number } | null; zona: number;
    /** headset throw: the hand that holds a dart (or null), darts on the table, whether the table stands, darts that fell, the
     *  darts lying on the floor (to pick up), darts thrown this round, the score shown last */
    visor: boolean; enMano: string | null; enMesa: number; mesa: boolean; caidos: number; suelo: { x: number; y: number; z: number }[]; enRonda: number; marcado: string;
    /** where each hand's grip is now (the AR space's metres) */ manos: Record<string, { x: number; y: number; z: number }>;
    /** the start guide's sign is up, the step it is on (PASOS_GUIA.length = over or skipped), and the darts fallen in a row */ guia: boolean; pasoGuia: number; seguidosCaidos: number;
    /** the step being ticked on the sign right now (its «✓» beat), -1 when none */ tachando: number;
    /** two hands carry the table now; where the table stands (the AR space's metres), null while it is not up */ llevando: boolean; /** confetti is falling (the guide just ended), and how many showers so far */ confeti: boolean; confetis: number; mesaPos: { x: number; y: number; z: number } | null;
    /** hands are moving the board on its wall now; where the board hangs (the AR space's metres), null while it is not hung */ moviendoDiana: boolean; dianaPos: { x: number; y: number; z: number } | null };
};
/** The power bar: 0 → 1 in CICLO_S, then back to 0, and again (timing matters: IDEAL is marked). */
export const potenciaDe = (s: number): number => { const t = (s / CICLO_S) % 2; return t <= 1 ? t : 2 - t; };

export function crearDianaAR(o: { alLanzar: (x: number, y: number, fuerza: number) => void; alColocar?: (pared: boolean) => void; zona?: number; tiro?: (g: GestoAR) => TiroAR; alReiniciar?: () => void; alPie?: () => void; alBoton?: (abajo: boolean) => void; idioma?: () => string;
  /** the start guide moved on: the step now on (0 = welcome, PASOS_GUIA.length = done; `saltada` = left with «Saltar guía»), for the
   *  page's «cling» and to remember it was seen */ alGuia?: (paso: number, saltada?: boolean) => void;
  /** this person already saw (or skipped) the start guide: it is not shown again (the page remembers it) */ guiaVista?: () => boolean }): DianaAR {
  const cabeza = new THREE.Vector3(), pies = new THREE.Vector3();
  const tx = (en: string, es: string): string => (o.idioma?.() === "en" ? en : es); // render may not import idioma.ts: the page tells
  /** A flat sign drawn on a canvas (unlit, always readable): `pintar` rewrites its lines; the first line is the big one. */
  const letrero = (w: number, h: number, px = 512, fondo = "rgba(11,14,18,0.82)") => {
    const c = document.createElement("canvas"); c.width = px; c.height = Math.round((px * h) / w); const x = c.getContext("2d")!;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    let antes = "";
    const pintar = (lineas: string[], acento = "#ffd27a") => {
      const k = lineas.join("\n"); if (k === antes) return; antes = k;
      x.clearRect(0, 0, c.width, c.height); x.fillStyle = fondo; x.beginPath(); x.roundRect(4, 4, c.width - 8, c.height - 8, 18); x.fill();
      const alto = (c.height - 16) / Math.max(1, lineas.length + 0.6);
      lineas.forEach((l, i) => { x.font = `${i ? "" : "bold "}${Math.round(alto * (i ? 0.62 : 0.8))}px system-ui, sans-serif`; x.fillStyle = i ? "#ffffff" : acento; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(l, c.width / 2, 8 + alto * (i + (i ? 0.85 : 0.6)), c.width - 24); });
      t.needsUpdate = true;
    };
    return { m, pintar };
  };
  const zona = o.zona ?? ZONA_AR;
  const root = new THREE.Group();
  const reticula = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.07, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide }));
  reticula.matrixAutoUpdate = false; reticula.visible = false; root.add(reticula);
  const diana = new THREE.Group(); diana.visible = false; root.add(diana);
  const face = cara(true); diana.add(face); // unlit: see `cara`
  // the power bar, to the right of the board: a white frame, a dark track, the fill (scaled in y: teal under the window, red over
  // it), and the straight-throw WINDOW (±zona, the server's number): a flat gold band with a white border and two notches that
  // lights up while the bar is inside it. The fill is never gold, so the window is never hidden by another gold.
  const altoBarra = RADIO_M * PINTADA * 2;
  const barra = new THREE.Group(); barra.position.set(RADIO_M * PINTADA * 1.5, 0, 0.02); diana.add(barra);
  const plano = (w: number, h: number, color: number, z: number, y = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color })); m.position.set(0, y, z); barra.add(m); return m; };
  plano(0.092, altoBarra + 0.02, 0xffffff, 0);                       // white frame
  plano(0.08, altoBarra + 0.008, 0x0b0e12, 0.003);                   // dark track
  const relleno = new THREE.Mesh(new THREE.PlaneGeometry(0.05, altoBarra).translate(0, altoBarra / 2, 0), new THREE.MeshBasicMaterial({ color: 0x3fb6a8 }));
  relleno.position.set(0, -altoBarra / 2, 0.006); barra.add(relleno);
  const yIdeal = -altoBarra / 2 + altoBarra * IDEAL, altoZona = Math.max(0.012, 2 * zona * altoBarra);
  plano(0.092, altoZona + 0.01, 0xffffff, 0.009, yIdeal);            // the window's white border
  const banda = plano(0.084, altoZona, 0xffd27a, 0.012, yIdeal);     // the window
  for (const lado of [-1, 1]) { // two white notches on the sides, pointing at the window
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.014, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    if (lado > 0) m.rotation.z = Math.PI;
    m.position.set(lado * 0.064, yIdeal, 0.012); barra.add(m);
  }
  barra.visible = false;
  // where you aim right now (the gaze on a phone): a small dot on the face
  const punto = new THREE.Mesh(new THREE.CircleGeometry(0.006, 12).translate(0, 0, 0.014), new THREE.MeshBasicMaterial({ color: 0xffffff })); punto.visible = false; face.add(punto);
  // the board is a dart MACHINE: a dark cabinet around it, and a display on top with the scores (the page sends the lines)
  const RC = RADIO_M * PINTADA;
  { const gab = new THREE.Mesh(new THREE.BoxGeometry(RC * 2.9, RC * 3.9, 0.03).translate(0, RC * 0.45, -0.03), new THREE.MeshBasicMaterial({ color: 0x2b2f36 }));
    const filo = new THREE.Mesh(new THREE.BoxGeometry(RC * 2.96, RC * 3.96, 0.02).translate(0, RC * 0.45, -0.045), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    // the same neon as the table: a blue ring around the board and a thin gold one at its edge
    const aro = new THREE.Mesh(new THREE.RingGeometry(RC * 1.04, RC * 1.07, 96), new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    const aroOro = new THREE.Mesh(new THREE.RingGeometry(RC * 1.005, RC * 1.018, 96), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    aro.position.z = 0.013; aroOro.position.z = 0.0135;
    face.add(filo, gab, aro, aroOro); }
  const pantalla = letrero(RC * 2.6, RC * 0.85, 768, "rgba(6,10,14,0.96)"); pantalla.m.position.set(0, RC * 1.85, 0.002); face.add(pantalla.m);
  pantalla.pintar(["DARDOS", "—"], "#ffd27a");
  const vuelo = dardoMalla(true); vuelo.visible = false; root.add(vuelo); // the dart on its way, until it reaches the board
  // its trail: the arc already flown, a thin pale line that fades with the dart (so you SEE it leave your hand and fly)
  const ESTELA = 24, estelaPos = new Float32Array(ESTELA * 3), estelaGeo = new THREE.BufferGeometry();
  estelaGeo.setAttribute("position", new THREE.BufferAttribute(estelaPos, 3));
  const estela = new THREE.Line(estelaGeo, new THREE.LineBasicMaterial({ color: 0xfff4cf, transparent: true, opacity: 0.8, depthWrite: false }));
  estela.frustumCulled = false; estela.visible = false; root.add(estela);
  /** Darts the server already placed but whose drawn flight has not arrived yet: shown when it does. */
  const esperando: { m: THREE.Mesh; en: number }[] = [];
  // headset throw: the table beside you (white top, dark legs: the house's black and white), its darts, the dart in your hand
  // a round FLOATING table (28-11: no leg): a white disc 40 cm across at ALTO_MESA over the floor, a dark rim, and a soft
  // glowing ring under it (additive, no light: cheap on a phone or a headset)
  const mesa = new THREE.Group(); mesa.visible = false; root.add(mesa);
  const neonMesa = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.004, 6, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  const luzSuelo = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)); luzSuelo.visible = false;
  { const blanco = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }), negro = new THREE.MeshBasicMaterial({ color: 0x1a1c20 });
    // the top is wood (28-11): a canvas grain, warm planks with darker lines, drawn once
    const cm = document.createElement("canvas"); cm.width = cm.height = 256; const xm = cm.getContext("2d")!;
    xm.fillStyle = "#c99a68"; xm.fillRect(0, 0, 256, 256); // a lighter, creamier wood (the darts' cream)
    for (let i = 0; i < 90; i++) { const y = (i * 37) % 256, w = 1 + (i % 3); xm.strokeStyle = i % 4 ? "rgba(90,50,20,0.25)" : "rgba(60,30,10,0.4)"; xm.lineWidth = w; xm.beginPath(); xm.moveTo(0, y); for (let x = 0; x <= 256; x += 16) xm.lineTo(x, y + Math.sin((x + i * 13) / 40) * 4); xm.stroke(); }
    for (const y of [64, 128, 192]) { xm.fillStyle = "rgba(40,20,5,0.55)"; xm.fillRect(0, y - 1, 256, 2); }
    const madera = new THREE.CanvasTexture(cm); madera.colorSpace = THREE.SRGBColorSpace;
    const tapa = new THREE.MeshBasicMaterial({ color: 0xffffff, map: madera });
    mesa.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 40).translate(0, -0.0125, 0), [new THREE.MeshBasicMaterial({ color: 0x2b2f36 }), tapa, new THREE.MeshBasicMaterial({ color: 0x1a1c20 })]));
    mesa.add(new THREE.Mesh(new THREE.CylinderGeometry(0.203, 0.16, 0.02, 40).translate(0, -0.035, 0), negro)); // a graphite underside
    // the house's neon: a thin gold ring on the top's edge and a blue one around the rim (like the button)
    const oro = new THREE.Mesh(new THREE.TorusGeometry(0.197, 0.0018, 4, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    oro.position.y = 0.0005; mesa.add(oro);
    neonMesa.position.y = -0.0125; mesa.add(neonMesa);
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
    const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, "rgba(90,170,255,0.9)"); g.addColorStop(0.35, "rgba(70,150,255,0.55)"); g.addColorStop(0.7, "rgba(60,130,255,0.2)"); g.addColorStop(1, "rgba(60,130,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const brillo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    brillo.position.y = -0.047; brillo.scale.setScalar(0.6); mesa.add(brillo); // the lamp under the table
    // its light on the floor: a soft blue pool right under the table (placed each frame: the table moves), and a faint cone
    luzSuelo.material = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
    root.add(luzSuelo);
    const cono = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.32, 1, 32, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0x4a9cff, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    cono.position.y = -0.047; cono.scale.y = ALTO_MESA - 0.05; mesa.add(cono); }
  // on the table's rim: a round RESET button (touch it with a finger, or point and press: the three darts come back) and a
  // dark HANDLE (close the hand on it and drag: the table follows your hand)
  const botonReset = new THREE.Group(); botonReset.position.set(0.12, 0.012, -0.11); mesa.add(botonReset);
  // a modern flat button: a dark glass disc, a thin glowing teal ring that brightens when a hand is near, a white «↻»
  let texBoton: THREE.CanvasTexture | null = null, texBotonRojo: THREE.CanvasTexture | null = null, caraBoton: THREE.Mesh | null = null;
  const anilloBoton = new THREE.Mesh(new THREE.RingGeometry(0.0255, 0.0295, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  { // its face: a dark gradient disc with a «↻»; white with darts on the table, red when none is left (press me)
    const dibujar = (col: string): THREE.CanvasTexture => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
      const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "#2a2f38"); g.addColorStop(1, "#0b0e12");
      x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
      x.strokeStyle = col; x.lineWidth = 8; x.lineCap = "round"; x.beginPath(); x.arc(64, 64, 26, -Math.PI * 0.3, Math.PI * 1.35); x.stroke();
      x.fillStyle = col; x.beginPath(); x.moveTo(80, 26); x.lineTo(96, 48); x.lineTo(70, 48); x.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const t = dibujar("#ffffff"); texBoton = t; texBotonRojo = dibujar("#ff3b3b");
    botonReset.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.01, 32), new THREE.MeshBasicMaterial({ color: 0x0b0e12 })));
    const cara = new THREE.Mesh(new THREE.CircleGeometry(0.029, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t })); cara.position.y = 0.0055; botonReset.add(cara); caraBoton = cara;
    anilloBoton.position.y = 0.0058; botonReset.add(anilloBoton); }
  // carrying the table takes BOTH hands on its rim (28-11): it follows the two hands (place, height and turn) and stays
  // exactly where you open them
  const agarreMesa = new Map<string, true>();
  let llevando = false; const mesaDesde = new THREE.Vector3(), centroDesde = new THREE.Vector3(); let giroDesde = 0, yawDesde = 0;
  // moving the board on its wall (01-12: «no te deja bajarlo… que la puedas mover con las manos como la mesa»): a hand (or
  // two) closed on the board drags it along the wall, up, down and sideways, still flat on it; it stays where the hands let go
  const agarreDiana = new Map<string, true>();
  let moviendoDiana = false; const dianaDesde = new THREE.Vector3(), manosDesde = new THREE.Vector3();
  let resetEn = 0, botonAbajo = false;
  // how to play, floating over the table: it tells what to do NOW (take a dart / throw it), and goes away after a few good throws
  const ayuda = letrero(0.26, 0.06); ayuda.m.position.set(0, 0.2, 0); mesa.add(ayuda.m);
  let buenos = 0;
  // HOW TO THROW (01-12: a second player let go once his arm had stopped, and half his darts fell): the start guide's
  // ghost dart acts the throw out on a loop: lifted from the table, pulled back, pushed at the board, let go
  // the start guide (dardos-guia.ts): one sign in front of your eyes until the board hangs, then over the table; a ghost hand acts
  // each step out; a golden ring bursts from the sign when a step is done
  const guia = letrero(0.46, 0.24, 768); guia.m.visible = false; root.add(guia.m);
  const tuto = crearGuia(!!o.guiaVista?.()), tachar = crearCartelGuia(); let pasoEn = -9, listoHasta = 0, bienvenida = false, guiaPuesta = false;
  // «Saltar guía» (01-12: «tiene que tener algún modo de saltárselo»): a small button under the sign, pressed with a finger,
  // a pinch or a ray on it (and `saltarGuia()` for a key, an HTML button or an agent)
  const saltar = letrero(0.17, 0.05, 256, "rgba(61,139,255,0.85)"); saltar.m.position.set(0, -0.155, 0.002); guia.m.add(saltar.m);
  // two ghost hands (blue, the house's circuits): the one-hand steps use the hand you play with (a left-hander sees a left hand,
  // from the hand that pinched to hang the board or took a dart), the table takes both
  const manoDer = crearManoFantasma(false), manoIzq = crearManoFantasma(true);
  for (const h of [manoDer, manoIzq]) { h.grupo.visible = false; root.add(h.grupo); }
  let zurdo = false;
  // the guide over (not skipped): confetti from the sky around you (01-12)
  const confeti = crearConfeti(); root.add(confeti.grupo); let confetiEn = 0, confetis = 0;
  const destello = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.215, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  destello.visible = false; root.add(destello);
  // the board shows FIRST, see-through, where it will hang (01-12): it follows the wall you look at until you pinch
  const previa = cara(true); previa.visible = false; root.add(previa);
  previa.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; } });
  let colgadaEn = -9, mesaEn = -9;
  let seguidosCaidos = 0;
  const fantasma = dardoMalla(true);
  fantasma.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false });
  fantasma.visible = false; root.add(fantasma);
  // a dart lying on the table rests on its tip and its feathers (they are 1.7 cm wide), never through the top (28-11)
  const TUMBADO = -0.14;
  const enLaMesa: THREE.Mesh[] = [];
  for (let i = 0; i < DARDOS_MESA; i++) { const d = dardoMalla(true); d.rotation.set(TUMBADO, Math.PI / 2 + (i - 1) * 0.25, 0, "YXZ"); d.position.set((i - 1) * 0.02 - 0.06, 0.002, (i - 1) * 0.07); mesa.add(d); enLaMesa.push(d); }
  const enLaMano = dardoMalla(true); enLaMano.visible = false; enLaMano.matrixAutoUpdate = false; root.add(enLaMano);
  /** Darts let go too softly: falling (until they reach the floor), then lying there until a hand picks them up. */
  type Caido = { m: THREE.Mesh; a: THREE.Vector3; v: THREE.Vector3; t0: number; quieto: boolean; enLaTabla?: boolean };
  const caidosV: Caido[] = [];
  // the score popping out of the board: one reused canvas texture on a plane in front of the face
  const lienzo = document.createElement("canvas"); lienzo.width = 512; lienzo.height = 128;
  const texPuntos = new THREE.CanvasTexture(lienzo); texPuntos.colorSpace = THREE.SRGBColorSpace;
  const cartel = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.1), new THREE.MeshBasicMaterial({ map: texPuntos, transparent: true, depthTest: false }));
  cartel.visible = false; cartel.renderOrder = 10; face.add(cartel);
  let cartelDesde = 0, marcado = ""; const cartelDe = new THREE.Vector2();

  let fase: FaseAR = "buscando", pared: boolean | null = null, superficie: THREE.Matrix4 | null = null;
  let cargando = false, desde = 0, potencia = 0, lanzados = 0, ultimo: { x: number; y: number; fuerza: number } | null = null;
  let vueloDesde = 0, vueloT = 0.28; const vueloA = new THREE.Vector3(), vueloB = new THREE.Vector3(), vueloV = new THREE.Vector3();
  // the three darts, always: on the table (enMesa), in a hand (enMano), lying on the floor (caidosV quietos), or thrown this round (enRonda)
  let visor = false, enMano: string | null = null, enMesa = DARDOS_MESA, enRonda = 0, ultimoTiroEn = 0, caidos = 0, sueloY = 0;
  const muestras = new Map<string, { t: number; x: number; y: number; z: number }[]>();
  const grips = new Map<string, { m: THREE.Matrix4; mano: boolean; pinza?: THREE.Vector3; apunta?: THREE.Vector3; palma?: THREE.Vector3; dedos?: THREE.Vector3[] }>();
  /** Where a hand holds a dart: between thumb and index on a tracked hand, a hand's width ahead of a controller's grip. */
  const puntoMano = (g: { m: THREE.Matrix4; mano: boolean; pinza?: THREE.Vector3 }, out: THREE.Vector3): THREE.Vector3 =>
    g.pinza ? out.copy(g.pinza) : out.setFromMatrixPosition(g.m).add(N.set(0, 0, -1).transformDirection(g.m).multiplyScalar(g.mano ? 0.06 : 0.07));
  const pintarMesa = () => { enLaMesa.forEach((d, i) => { d.visible = i < enMesa; }); };
  const volarArco = (a: THREE.Vector3, b: THREE.Vector3, T: number) => {
    vueloA.copy(a); vueloB.copy(b); vueloT = T; const v = velocidadArco(a, b, T); vueloV.set(v[0], v[1], v[2]);
    vueloDesde = ahora(); vuelo.visible = true;
  };
  const clav = new Map<string, THREE.Mesh>();
  const M = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion();
  const ahora = () => performance.now() / 1000;

  // the wall's facing, smoothed over the frames you aim at the same wall (01-12: «no se queda totalmente plana, se queda un
  // poco levantada»): one hit's normal on a headset's room mesh wobbles a few degrees, and the board hung with it stood off the wall
  const normalPared = new THREE.Vector3(); let hayNormal = false;
  /** Where the board goes for a surface (or none): its centre in `outV`, its facing (level) in `outN`; true on a wall. */
  function dondeVa(sup: THREE.Matrix4 | null, ojo: THREE.Vector3, mira: THREE.Vector3, outV: THREE.Vector3, outN: THREE.Vector3): boolean {
    if (sup) {
      outV.setFromMatrixPosition(sup);
      outN.set(0, 1, 0).transformDirection(sup);
      if (Math.abs(outN.y) < 0.5) { // a wall: hang it there, facing out of the wall (toward you)
        outN.y = 0; outN.normalize(); if (outN.dot(outV.clone().sub(ojo)) > 0) outN.negate();
        if (hayNormal && outN.dot(normalPared) > Math.cos(0.45)) outN.copy(normalPared.lerp(outN, 0.12).normalize()); // the same wall
        else { normalPared.copy(outN); hayNormal = true; } // another wall: start over from this one
        // at a real board's height, wherever you point on the wall (01-12: «la diana se me ha quedado muy baja»): the
        // bullseye 1.73 m over the floor, which is your eyes (OJOS_M) plus a little
        outV.y = ojo.y + (1.73 - OJOS_M);
        return true;
      }
      hayNormal = false; // the floor or a table: stand it up, centre at a real board's height (never above your eyes), facing you
      outN.copy(ojo).sub(outV); outN.y = 0; if (outN.lengthSq() < 1e-6) outN.set(0, 0, 1); outN.normalize();
      outV.y = Math.min(outV.y + ALTURA_M, ojo.y + 0.05); return false;
    } // no surface (or no hit-test): in front of you at the throwing line, at your eyes
    outN.copy(mira).negate(); outN.y = 0; if (outN.lengthSq() < 1e-6) outN.set(0, 0, 1); outN.normalize();
    outV.copy(ojo).addScaledVector(outN, -LINEA_M); outV.y = ojo.y - 0.05; return false;
  }
  /** The start guide hears what happened: a step done → the next one, a golden ring and the page's «cling». */
  function avanzar(e: EventoGuia): void {
    if (!visor || !o.tiro) return;
    const desde = tuto.paso(), k = tuto.hecho(e); if (!k) return;
    // each step closed is ticked on the sign on its own beat (CHECK_S), with its «cling», one after another; a player ahead
    // sees every check before the step now on (01-12: «no te va indicando los pasos uno a uno»)
    pasoEn = ahora(); const fin = tuto.paso(), retraso = Math.max(0, tachar.libreEn() - pasoEn); tachar.cerrar(desde, k, pasoEn);
    for (let i = 1; i <= k; i++) { const n = fin - k + i, ms = (retraso + CHECK_S * (i - 1)) * 1000; if (ms <= 0) o.alGuia?.(n); else setTimeout(() => o.alGuia?.(n), ms); }
    if (tuto.terminada()) { listoHasta = tachar.libreEn() + 3.5; confetis++; confeti.lanzar(mesa.visible ? V.set(mesa.position.x, cabeza.y, mesa.position.z).lerp(cabeza, 0.2) : cabeza, sueloY); confetiEn = ahora(); }
  }
  /** Leave the start guide now (the button under the sign, a key, an HTML button, an agent): no «¡Listo!», a soft close. */
  function saltarGuia(): void {
    if (tuto.terminada()) return;
    tuto.saltar(); listoHasta = 0; o.alGuia?.(tuto.paso(), true);
  }
  /** A ray or a hand on the «Saltar guía» button (only while the sign is up). */
  const enSaltar = (r?: RayoAR, p?: THREE.Vector3 | null): boolean => {
    if (!guia.m.visible || tuto.terminada()) return false;
    saltar.m.updateWorldMatrix(true, false); const b = new THREE.Vector3().setFromMatrixPosition(saltar.m.matrixWorld);
    if (p && p.distanceTo(b) < 0.06) return true;
    if (!r) return false; const w = b.clone().sub(r.origen), t = w.dot(r.dir); return t > 0 && w.addScaledVector(r.dir, -t).length() < 0.06;
  };
  /** The hand you play with: the one that pinched to hang the board, then the one that takes a dart. */
  const manoDeJuego = (lado?: string | null) => { if (lado === "left") zurdo = true; else if (lado === "right") zurdo = false; };
  function colocar(cam: THREE.Camera): void {
    const ojo = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    const mira = new THREE.Vector3(); cam.getWorldDirection(mira);
    pared = dondeVa(superficie, ojo, mira, V, N);
    diana.position.copy(V); diana.rotation.set(0, Math.atan2(N.x, N.z), 0); // N is level: a turn about y, never upside down
    diana.visible = true; reticula.visible = false; previa.visible = false; fase = "colocada"; barra.visible = !(visor && o.tiro);
    colgadaEn = ahora(); mesaEn = ahora() + 0.35; // the board pops onto the wall, then the table rises in front of you
    // the table: IN FRONT of you, toward the board (MESA_DELANTE_M ahead, MESA_DERECHA_M to the right), where you see it
    const derecha = new THREE.Vector3(-N.z, 0, N.x).negate(); // you face -N: your right is (-N) × up
    sueloY = ojo.y - OJOS_M; // the floor, from a standing person's eyes (the AR space is «local»: it does not know the floor)
    const delante = Math.min(MESA_DELANTE_M, Math.max(0.3, Math.hypot(ojo.x - V.x, ojo.z - V.z) - 0.5)); // never past the board
    const lado = zurdo ? -MESA_DERECHA_M : MESA_DERECHA_M; // a left-hander's table leans to the left
    mesa.position.set(ojo.x - N.x * delante + derecha.x * lado, sueloY + ALTO_MESA, ojo.z - N.z * delante + derecha.z * lado);
    mesa.rotation.set(0, Math.atan2(N.x, N.z), 0);
    mesa.visible = visor && !!o.tiro; pintarMesa();
    avanzar("colgada");
    o.alColocar?.(pared);
  }
  /** Where a ray meets the board's face, in board radii (x right, y up), or null (parallel / behind you). */
  function enLaCara(r: RayoAR): { x: number; y: number } | null {
    diana.updateMatrixWorld();
    return rayoEnCara(M.copy(face.matrixWorld).invert(), r.origen, r.dir);
  }
  const rayoMirada = (cam: THREE.Camera): RayoAR => { const d = new THREE.Vector3(); cam.getWorldDirection(d); return { origen: new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), dir: d }; };
  /** The hand that holds a dart lets go: the page reads the hand's motion (`tiro`); a throw flies on its arc, else it falls. */
  function soltarDeLaMano(): void {
    const lado = enMano!; enMano = null; enLaMano.visible = false;
    const g = grips.get(lado), q = muestras.get(lado) ?? [];
    const p = new THREE.Vector3(); if (g) puntoMano(g, p); else if (q.length) p.set(q[q.length - 1].x, q[q.length - 1].y, q[q.length - 1].z);
    diana.updateMatrixWorld();
    const c = new THREE.Vector3().setFromMatrixPosition(face.matrixWorld);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(face.matrixWorld), r = new THREE.Vector3(1, 0, 0).transformDirection(face.matrixWorld);
    const tiro = o.tiro!({ cara: { c: [c.x, c.y, c.z], n: [n.x, n.y, n.z], r: [r.x, r.y, r.z], m: RADIO_M }, p: [p.x, p.y, p.z], muestras: q.slice(), fin: performance.now(), mano: !!g?.mano });
    ultimoTiroEn = ahora();
    if (tiro) {
      ultimo = { x: tiro.x, y: tiro.y, fuerza: tiro.fuerza }; lanzados++; enRonda++; buenos++; seguidosCaidos = 0;
      avanzar("lanzado"); if (enRonda >= DARDOS_MESA) avanzar("tres");
      volarArco(p, V.set(tiro.x * RADIO_M, tiro.y * RADIO_M, 0.012).applyMatrix4(face.matrixWorld).clone(), Math.max(0.2, tiro.ms / 1000));
      o.alLanzar(tiro.x, tiro.y, tiro.fuerza);
      return;
    }
    // let go over the table: it is put back on it (28-11: «los dardos se tienen que poder volver a dejar en la mesa»)
    // (over it, it falls onto the top below; a hand already at the top's height puts it down right there)
    // not a throw: it falls from the hand (with a little of the hand's motion) and stays on the floor until picked up
    caidos++; seguidosCaidos++;
    const m = dardoMalla(true); m.position.copy(p); m.quaternion.copy(enLaMano.quaternion.setFromRotationMatrix(enLaMano.matrix)); root.add(m);
    const a = q[q.length - 1], b = q.length > 3 ? q[q.length - 4] : undefined, dt = a && b ? (a.t - b.t) / 1000 : 0;
    const v = a && b && dt > 0 ? new THREE.Vector3(((a.x - b.x) / dt) * 0.3, Math.min(0, ((a.y - b.y) / dt) * 0.3), ((a.z - b.z) / dt) * 0.3) : new THREE.Vector3();
    const cd: Caido = { m, a: p.clone(), v, t0: ahora(), quieto: false }; caidosV.push(cd);
    if (sobreLaMesa(p, 0.02)) ponerEnLaTabla(cd, p);
  }
  /** A dart lands on the table's top: it lies there, where it fell, and moves with the table; pick it up from there. */
  function ponerEnLaTabla(c: Caido, p: THREE.Vector3): void {
    mesa.updateMatrixWorld(); const l = mesa.worldToLocal(p.clone());
    const yaw = Math.atan2(c.v.x, c.v.z) - mesa.rotation.y + (c.v.lengthSq() < 1e-4 ? Math.PI * 0.3 : 0);
    c.m.removeFromParent(); mesa.add(c.m); c.m.position.set(l.x, 0.002, l.z); c.m.rotation.set(TUMBADO, yaw, 0, "YXZ");
    c.quieto = true; c.enLaTabla = true; o.alBoton?.(false); // a soft «tac»
  }
  /** A point over the table's top (inside its rim, from just under the top to `alto` over it). */
  const sobreLaMesa = (p: THREE.Vector3, alto: number): boolean => mesa.visible && Math.hypot(p.x - mesa.position.x, p.z - mesa.position.z) < 0.19 && p.y > mesa.position.y - 0.03 && p.y < mesa.position.y + alto;
  /** The round starts again on your side: every dart (on the floor, in a hand, gone astray) is back on the table. */
  function reiniciar(): void {
    for (const c of caidosV) c.m.removeFromParent();
    caidosV.length = 0; enMano = null; enLaMano.visible = false; enMesa = DARDOS_MESA; enRonda = 0; pintarMesa(); resetEn = ahora();
    botonReset.scale.set(1, 0.4, 1); // pressed in, for a moment
    avanzar("recogidos");
    o.alReiniciar?.();
  }
  const cerca = (obj: THREE.Object3D, p: THREE.Vector3, d: number) => { obj.updateWorldMatrix(true, false); return V.setFromMatrixPosition(obj.matrixWorld).distanceTo(p) < d; };
  const ARRIBA = new THREE.Vector3(0, 1, 0);
  /** A hand at the table's rim (between the darts and the edge, about its top's height). */
  const enElBorde = (p: THREE.Vector3): boolean => { if (!mesa.visible) return false; const r = Math.hypot(p.x - mesa.position.x, p.z - mesa.position.z); return r > 0.13 && r < 0.3 && Math.abs(p.y - mesa.position.y) < 0.12; };
  /** The two hands on the rim: their midpoint and the heading of the line between them. */
  const dosManos = (): { centro: THREE.Vector3; giro: number } | null => {
    const l = [...agarreMesa.keys()].map((k) => grips.get(k)).filter((g): g is NonNullable<typeof g> => !!g);
    if (l.length < 2) return null;
    const a = puntoMano(l[0], new THREE.Vector3()), b = puntoMano(l[1], new THREE.Vector3());
    return { centro: a.clone().add(b).multiplyScalar(0.5), giro: Math.atan2(b.x - a.x, b.z - a.z) };
  };
  /** A hand on the board hung on the wall: in front of its face (a little behind it too: a real wall stops the hand), over the
   *  board or its number ring. */
  const enLaDiana = (p: THREE.Vector3): boolean => {
    if (fase !== "colocada" || !diana.visible) return false;
    diana.updateMatrixWorld(); const c = N.setFromMatrixPosition(face.matrixWorld), n = new THREE.Vector3(0, 0, 1).transformDirection(face.matrixWorld);
    const d = p.clone().sub(c), fuera = d.dot(n); if (fuera < -0.05 || fuera > 0.15) return false;
    return d.addScaledVector(n, -fuera).length() < RADIO_M * 1.4;
  };
  /** A dart stuck in the board within reach of the fingers (they pull it out instead of taking the board). */
  const clavadoCerca = (p: THREE.Vector3): boolean => { for (const [, m] of clav) if (m.visible && !m.userData.sacado && V.setFromMatrixPosition(m.matrixWorld).distanceTo(p) < SACAR_M) return true; return false; };
  /** The middle of the hands holding the board (where the fingers close). */
  const centroDiana = (out: THREE.Vector3): THREE.Vector3 | null => {
    const l = [...agarreDiana.keys()].map((k) => grips.get(k)).filter((g): g is NonNullable<typeof g> => !!g); if (!l.length) return null;
    out.set(0, 0, 0); for (const g of l) out.add(puntoMano(g, new THREE.Vector3())); return out.multiplyScalar(1 / l.length);
  };
  function empezarALlevar(): void { const d = dosManos(); if (!d) return; llevando = true; mesaDesde.copy(mesa.position); centroDesde.copy(d.centro); giroDesde = d.giro; yawDesde = mesa.rotation.y; }
  /** A small blood puddle (an uneven blob, darker in the middle) that spreads a little and fades away in CHARCO_S. */
  const charcos: { m: THREE.Mesh; t0: number }[] = [];
  const charco = (x: number, z: number): THREE.Mesh => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!;
    g.fillStyle = "#7a0710"; g.beginPath();
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2, r = 18 + ((i * 7919) % 11) - (i % 3) * 2; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.8); } g.fill();
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(32 + Math.cos(i * 1.9) * 24, 32 + Math.sin(i * 1.9) * 20, 2 + (i % 2) * 2, 0, Math.PI * 2); g.fill(); } // drops
    g.fillStyle = "rgba(170,20,30,0.7)"; g.beginPath(); g.ellipse(28, 28, 8, 5, 0.5, 0, Math.PI * 2); g.fill(); // wet shine
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.position.set(x, sueloY + 0.002, z); m.rotation.y = Math.random() * Math.PI * 2; m.scale.setScalar(0.4); charcos.push({ m, t0: ahora() }); return m;
  };
  let lejos = -9; // when a hand closed too far from the table (the sign says so for a moment)
  /** A ray passing within `r` of an object's centre, in front of it. */
  const rayoA = (obj: THREE.Object3D, ra: RayoAR, r: number): boolean => { obj.updateWorldMatrix(true, false); const w = V.setFromMatrixPosition(obj.matrixWorld).clone().sub(ra.origen), t = w.dot(ra.dir); return t > 0 && w.addScaledVector(ra.dir, -t).length() < r; };
  /** A ray pointed at the reset button (its disc, from above or the side). */
  const rayoAlBoton = (r: RayoAR | undefined): boolean => {
    if (!r || !mesa.visible) return false;
    botonReset.updateWorldMatrix(true, false); const c = V.setFromMatrixPosition(botonReset.matrixWorld);
    const w = c.clone().sub(r.origen), t = w.dot(r.dir); if (t <= 0) return false;
    return w.addScaledVector(r.dir, -t).length() < 0.05;
  };
  /** A hand closes: it takes the dart lying on the floor next to it (within COGER_M), else one from the table (from anywhere: easy to reach). */
  function coger(lado: string, rayo?: RayoAR): void {
    const g = grips.get(lado);
    const hp = g ? puntoMano(g, new THREE.Vector3()) : null;
    let mejor = -1, dMejor = COGER_M;
    const gp = g ? new THREE.Vector3().setFromMatrixPosition(g.m) : null; // the fingers or the grip itself, whichever is nearer
    if (hp && gp) caidosV.forEach((c, i) => { const w = c.m.getWorldPosition(new THREE.Vector3()), d = Math.min(w.distanceTo(hp), w.distanceTo(gp)); if (c.quieto && d < dMejor) { dMejor = d; mejor = i; } });
    if (mejor >= 0) { const [c] = caidosV.splice(mejor, 1); c.m.removeFromParent(); enMano = lado; return; }
    // a dart stuck in the board or the wall: pinch it and pull it out (it is yours again for this round)
    if (hp) { diana.updateMatrixWorld(); let dm: THREE.Mesh | null = null, dd = SACAR_M;
      for (const [, m] of clav) if (m.visible && !m.userData.sacado) { const d = V.setFromMatrixPosition(m.matrixWorld).distanceTo(hp); if (d < dd) { dd = d; dm = m; } }
      if (dm) { dm.userData.sacado = true; dm.visible = false; enRonda = Math.max(0, enRonda - 1); enMano = lado; return; } }
    // from the table: the hand must reach it (or, with a controller, point at it): either hand
    // (28-11: a dart appearing in your hand wherever you close it was better: no reaching for the table needed)
    if (enMesa > 0) { enMesa--; pintarMesa(); enMano = lado; }
  }
  function pintarCartel(texto: string, anillo?: string): void {
    const x = lienzo.getContext("2d")!; x.clearRect(0, 0, 512, 128);
    x.font = "bold 76px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 12; x.strokeStyle = "#0b0e12"; x.strokeText(texto, 256, 66);
    x.fillStyle = anillo === "triple" || anillo === "doble" || anillo === "bull" || anillo === "dobleBull" ? "#ffd27a" : "#ffffff"; x.fillText(texto, 256, 66);
    texPuntos.needsUpdate = true;
  }

  return {
    root,
    superficie(hit, cam, sinHitTest) {
      superficie = sinHitTest ? null : hit;
      if (fase === "buscando") {
        if (hit) {
          // the ring lies on the surface: for a wall it stands up facing you
          reticula.matrix.copy(hit); reticula.visible = true;
          // and the board itself, see-through, exactly where a pinch would hang it (01-12: «tiene que aparecer primero la Diana»)
          const ojo = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), mira = new THREE.Vector3(); cam.getWorldDirection(mira);
          const pv = new THREE.Vector3(), pn = new THREE.Vector3(), enPared = dondeVa(hit, ojo, mira, pv, pn);
          previa.position.copy(pv); previa.rotation.set(0, Math.atan2(pn.x, pn.z), 0); previa.visible = true;
          if (enPared) reticula.visible = false; // on a wall the board itself is the marker
        } else { reticula.visible = false; previa.visible = false; }
      } else {
        const p = enLaCara(rayoMirada(cam));
        punto.visible = !!p && Math.hypot(p.x, p.y) < PINTADA * 1.6;
        if (p) punto.position.set(p.x * RADIO_M, p.y * RADIO_M, 0);
      }
    },
    pulsar(rayo, _cam) {
      if (fase !== "colocada") return; // placing happens on release (a tap = press + release)
      if (rayo?.visor && o.tiro) { // a headset: take a dart (the floor's next to your hand, or the table's) into that hand
        visor = true; barra.visible = false; mesa.visible = true;
        const g = grips.get(rayo.lado ?? "none"), hp = g ? puntoMano(g, new THREE.Vector3()) : null;
        if (enMano) { // the other hand closing on the dart you hold takes it (change hands)
          if (hp && rayo.lado && rayo.lado !== enMano && V.setFromMatrixPosition(enLaMano.matrix).distanceTo(hp) < CAMBIO_M) enMano = rayo.lado;
          return; }
        if (enSaltar(rayo.lado && !g?.mano ? rayo : undefined, hp)) { saltarGuia(); return; } // «Saltar guía» under the sign
        if (hp && enElBorde(hp)) return; // a hand on the rim holds the table (per frame, in mandos), never takes a dart
        // a hand on the board takes the board (to move it on the wall, in mandos), unless its fingers are on a stuck dart
        const gp = g ? new THREE.Vector3().setFromMatrixPosition(g.m) : null;
        if (hp && gp && !clavadoCerca(hp) && (enLaDiana(hp) || enLaDiana(gp))) return;
        if ((hp && cerca(botonReset, hp, 0.07)) || rayoAlBoton(rayo)) { reiniciar(); return; }
        coger(rayo.lado ?? "none", rayo.lado && !grips.get(rayo.lado)?.mano ? rayo : undefined);
        if (enMano) { manoDeJuego(enMano); avanzar("cogido"); }
        return;
      }
      cargando = true; desde = ahora(); potencia = 0;
    },
    soltar(rayo, cam) {
      if (fase === "buscando") { // a surface, or none: then in front of you (or the guide's «Saltar guía», pointed at)
        if (rayo?.visor && enSaltar(rayo)) { saltarGuia(); return; }
        if (rayo?.visor) manoDeJuego(rayo.lado);
        colocar(cam); return; }
      // the hand holding a dart throws it, even if it brushed the table's rim on the way (Quest 3S, 01-12: a pinch closing near
      // the rim a frame before the dart was taken left that hand «holding the table», and its release was swallowed: no dart left the hand)
      if (enMano && o.tiro && (!rayo?.lado || rayo.lado === enMano)) { agarreMesa.delete(enMano); soltarDeLaMano(); return; }
      if (rayo?.lado && agarreMesa.has(rayo.lado)) return; // that hand was holding the table
      if (!cargando) return;
      potencia = potenciaDe(ahora() - desde); cargando = false; // from the clock, not the last frame
      const p = enLaCara(rayo ?? rayoMirada(cam));
      if (!p) return;
      const fuerza = Math.round(potencia * 1000) / 1000;
      ultimo = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, fuerza };
      lanzados++;
      // the dart flies from just under your hand toward where you aimed; the server's answer puts it where it lands
      vueloA.copy((rayo ?? rayoMirada(cam)).origen).add(V.set(0, -0.08, 0));
      vueloB.set(p.x * RADIO_M, p.y * RADIO_M, 0.012).applyMatrix4(face.matrixWorld);
      volarArco(vueloA, vueloB, 0.28);
      o.alLanzar(ultimo.x, ultimo.y, ultimo.fuerza);
    },
    mandos(lista: ManoAR[], t: number) {
      if (!lista.length) return;
      if (o.tiro && !visor) { visor = true; barra.visible = false; mesa.visible = fase === "colocada"; }
      grips.clear();
      for (const m of lista) {
        grips.set(m.lado, { m: m.grip, mano: m.mano, pinza: m.pinza, apunta: m.apunta, palma: m.palma, dedos: m.dedos });
        const q = muestras.get(m.lado) ?? muestras.set(m.lado, []).get(m.lado)!;
        V.setFromMatrixPosition(m.grip); q.push({ t, x: V.x, y: V.y, z: V.z });
        while (q.length && t - q[0].t > GUARDA_MS) q.shift();
      }
      // carrying the table: BOTH hands closed on its rim (a fist, a pinch, the grip or the trigger); it goes where they go, at
      // any height, and stays exactly there when either hand opens
      if (mesa.visible && !enMano) for (const m of lista) {
        const p = V.setFromMatrixPosition(m.grip);
        if (m.cerrada && (agarreMesa.has(m.lado) || enElBorde(p) || (m.pinza && enElBorde(m.pinza)))) agarreMesa.set(m.lado, true); else agarreMesa.delete(m.lado);
      }
      else agarreMesa.clear(); // a dart in a hand: nobody is holding the table (no stale grip left over from before the dart was taken)
      if (agarreMesa.size >= 2 && !llevando) empezarALlevar();
      if (agarreMesa.size < 2) { if (llevando) avanzar("mesa"); llevando = false; } // the table put down where you wanted: step done
      if (llevando) { const d = dosManos(); if (d) { // the table moves with the two hands' midpoint and turns with the line between them
        const giro = d.giro - giroDesde;
        mesa.position.copy(mesaDesde).sub(centroDesde).applyAxisAngle(ARRIBA, giro).add(d.centro); mesa.rotation.y = yawDesde + giro; } }
      // moving the board: the hands' motion along the wall (the part toward or away from the wall is dropped: it stays flat on it)
      if (fase === "colocada" && !enMano && !llevando) for (const m of lista) {
        const gp = new THREE.Vector3().setFromMatrixPosition(m.grip), hp = puntoMano({ m: m.grip, mano: m.mano, pinza: m.pinza }, new THREE.Vector3());
        if (m.cerrada && !agarreMesa.has(m.lado) && (agarreDiana.has(m.lado) || ((enLaDiana(hp) || enLaDiana(gp)) && !clavadoCerca(hp)))) agarreDiana.set(m.lado, true);
        else agarreDiana.delete(m.lado);
      }
      else agarreDiana.clear();
      { const c = centroDiana(new THREE.Vector3());
        if (c && !moviendoDiana) { moviendoDiana = true; dianaDesde.copy(diana.position); manosDesde.copy(c); o.alBoton?.(true); }
        else if (c) { const n = new THREE.Vector3(Math.sin(diana.rotation.y), 0, Math.cos(diana.rotation.y)), d = c.sub(manosDesde);
          d.addScaledVector(n, -d.dot(n)); diana.position.copy(dianaDesde).add(d); }
        else if (moviendoDiana) { moviendoDiana = false; o.alBoton?.(false); } } // let go: it stays there («clic»)
      // a finger touching the reset button presses it (once a second at most)
      // the reset button sinks under a finger or a whole hand coming down on it, and presses at the bottom (once a second)
      // (a wider catch than the disc, 6 cm, and from 3 cm over it: a real hand is never exactly on top; «clac» down, «clic» up)
      { botonReset.updateWorldMatrix(true, false); const b = N.setFromMatrixPosition(botonReset.matrixWorld); let hundido = 0;
        if (mesa.visible && !llevando) for (const m of lista) for (const q of [...(m.dedos ?? []), ...(m.pinza ? [m.pinza] : []), V.setFromMatrixPosition(m.grip).clone()]) {
          if (Math.hypot(q.x - b.x, q.z - b.z) > 0.06) continue; const h = b.y + 0.03 - q.y; if (h > 0 && h < 0.08) hundido = Math.max(hundido, Math.min(1, h / 0.025)); }
        if (hundido > 0) botonReset.scale.y = Math.min(botonReset.scale.y, 1 - 0.6 * hundido);
        if (hundido >= 1 && !botonAbajo) { botonAbajo = true; o.alBoton?.(true); if (!enMano && ahora() - resetEn > 1) reiniciar(); }
        else if (hundido < 0.4 && botonAbajo) { botonAbajo = false; o.alBoton?.(false); } }
      const g = enMano ? grips.get(enMano) : undefined;
      enLaMano.visible = !!g;
      if (g) { // the dart in your hand, a hand's width ahead of the grip, its tip pointing AT THE BOARD (a grip's own axes
        // point down or sideways on a real headset: a dart held along them looked backwards — Quest 3S, 28-11)
        const en = puntoMano(g, new THREE.Vector3());
        diana.updateMatrixWorld();
        // held like a real dart (measured with a ruler, 28-11): a stick lying ALONG the index finger, pinched between the
        // thumb's and the index's pads, glued to the hand: it turns exactly as the hand turns, never pulled toward the board
        const aDiana = N.setFromMatrixPosition(face.matrixWorld).sub(en).normalize();
        const hacia = g.apunta ? g.apunta.clone() : aDiana.clone(); if (hacia.lengthSq() < 1e-6) hacia.set(0, 0, -1); hacia.normalize();
        if (g.pinza) en.copy(g.pinza); // the barrel between the two pads
        en.addScaledVector(hacia, 0.045); // the tip 4.5 cm ahead of where the fingers close
        enLaMano.matrix.compose(en, Q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), hacia), new THREE.Vector3(1, 1, 1));
        enLaMano.matrixWorldNeedsUpdate = true;
      }
    },
    update(_dt, _cam) {
      luzSuelo.visible = mesa.visible; if (mesa.visible) luzSuelo.position.set(mesa.position.x, sueloY + 0.003, mesa.position.z);
      (neonMesa.material as THREE.MeshBasicMaterial).opacity = llevando ? 1 : agarreMesa.size ? 0.95 : 0.6 + 0.15 * Math.sin(ahora() * 2);
      if (_cam) { cabeza.setFromMatrixPosition(_cam.matrixWorld); // your feet: under your head, a little ahead of it
        V.set(0, 0, -1).transformDirection(_cam.matrixWorld); V.y = 0; if (V.lengthSq() > 1e-6) V.normalize(); pies.copy(cabeza).addScaledVector(V, 0.05); }
      if (confeti.activo()) { const t = ahora(); confeti.paso(t - confetiEn); confetiEn = t; } // nothing while none falls
      for (let i = charcos.length - 1; i >= 0; i--) { const { m, t0 } = charcos[i], s = ahora() - t0; // spreads in 0.4 s, fades out
        m.scale.setScalar(Math.min(1, 0.4 + s * 1.5)); (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, (CHARCO_S - s) / 1.5));
        if (s > CHARCO_S) { root.remove(m); charcos.splice(i, 1); } }
      const mirar = (m: THREE.Object3D) => { m.rotation.y = Math.atan2(cabeza.x - mesa.position.x, cabeza.z - mesa.position.z) - mesa.rotation.y; };
      const suave = (t: number) => t * t * (3 - 2 * t);
      // the board pops onto the wall (0.3 s), then the table rises in front of you (headset only: a phone throws from the bar)
      if (visor && o.tiro) { const kd = Math.min(1, (ahora() - colgadaEn) / 0.3); diana.scale.setScalar(kd >= 1 ? 1 : 0.7 + 0.3 * suave(kd) + 0.08 * Math.sin(kd * Math.PI));
        const km = Math.max(0, Math.min(1, (ahora() - mesaEn) / 0.35)); mesa.scale.setScalar(km >= 1 ? 1 : Math.max(0.001, suave(km))); }
      if (previa.visible) previa.traverse((x) => { const m = (x as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m) m.opacity = 0.4 + 0.15 * Math.sin(ahora() * 3); });
      // the start guide (dardos-guia.ts): like a game's tutorial, «now do this», and a «cling» when you do it
      const tutoOn = visor && !!o.tiro && !tuto.terminada();
      const listo = ahora() < listoHasta, chk = tachar.enCheck(ahora());
      // the sign's last beat: a check starting, or the step on showing once the checks are over (its pop and golden ring)
      const latido = chk ? chk.inicio : Math.max(pasoEn, Math.min(ahora(), tachar.libreEn()));
      const conGuia = (tutoOn && (fase === "buscando" || (mesa.visible && !llevando))) || listo;
      if (tutoOn && fase === "buscando" && !bienvenida) { bienvenida = true; o.alGuia?.(0); } // the welcome's sound
      guia.m.visible = conGuia;
      const idi = o.idioma?.() === "en" ? "en" : "es";
      if (conGuia && _cam) {
        if (fase === "buscando") { // in front of your eyes, a little low, following your gaze lazily (never stuck to your face)
          const quiero = V.set(0, -0.1, -0.8).applyMatrix4(_cam.matrixWorld);
          if (!guiaPuesta) guia.m.position.copy(quiero); else guia.m.position.lerp(quiero, 0.06);
        } else guia.m.position.copy(mesa.position).add(V.set(0, 0.36, 0));
        guiaPuesta = true;
        guia.m.rotation.set(0, Math.atan2(cabeza.x - guia.m.position.x, cabeza.z - guia.m.position.z), 0);
        const k = Math.max(0, 1 - (ahora() - latido) / 0.3); guia.m.scale.setScalar(1 + 0.12 * k); // a little pop on each beat
        if (chk) guia.pintar(lineasCheck(chk.paso, idi), "#7dffa0"); // «✓ ¡Paso n hecho!», in green, for a beat
        else guia.pintar(lineasPaso(tuto.paso(), idi, fase === "buscando" && tuto.paso() === 0));
        saltar.m.visible = tutoOn; if (tutoOn) saltar.pintar([textoSaltar(idi)], "#ffffff");
      } else if (!conGuia) guiaPuesta = false;
      { const s = ahora() - latido; destello.visible = s < 0.6 && guia.m.visible; // a golden ring bursting out of the sign
        if (destello.visible) { destello.position.copy(guia.m.position); destello.rotation.copy(guia.m.rotation); destello.scale.setScalar(1 + s * 2.2);
          (destello.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - s / 0.6)); } }
      // the ghost hands (and the ghost dart) act the step out on a loop (GUIA_S)
      // (they stay in the scene while the guide runs and only fade to 0 when not wanted: switching `visible` on and off made the
      // renderer rebuild them on every dart taken, and the frames it lost mid-swing read as a «too soft» throw)
      const yo = zurdo ? manoIzq : manoDer, otra = zurdo ? manoDer : manoIzq;
      manoDer.grupo.visible = manoIzq.grupo.visible = fantasma.visible = tutoOn;
      let opFantasma = 0, opMano = 0, opOtra = 0;
      if (tutoOn && conGuia && _cam && !chk) { // (not while a step is being ticked: the sign has the stage)
        const ev = PASOS_GUIA[tuto.paso()]?.evento, s = (ahora() % GUIA_S) / GUIA_S, signo = zurdo ? -1 : 1;
        /** Put a hand so its pinch is at `p`, fingers along `dir` (palm down). */
        const ponerMano = (h: typeof yo, p: THREE.Vector3, dir: THREE.Vector3, cierre: number) => {
          h.grupo.quaternion.copy(Q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir));
          h.grupo.position.copy(p).sub(h.pinza.clone().applyQuaternion(h.grupo.quaternion)); h.cerrar(cierre); };
        const adelante = N.set(0, 0, -1).transformDirection(_cam.matrixWorld).clone(); adelante.y = 0; if (adelante.lengthSq() < 1e-6) adelante.set(0, 0, -1); adelante.normalize();
        const derechaV = new THREE.Vector3(-adelante.z, 0, adelante.x); // your right, level
        if (ev === "colgada" && fase === "buscando") { // pinch toward the wall: under the welcome sign, on your hand's side
          ponerMano(yo, guia.m.position.clone().addScaledVector(derechaV, 0.12 * signo).add(V.set(0, -0.2, 0)), adelante, s > 0.45 && s < 0.75 ? 1 : 0); opMano = 1;
        } else if (ev === "mesa" && mesa.visible) { // both hands close on the near rim, lift and slide the table a little, let go
          const lleva = s < 0.25 ? 0 : s < 0.75 ? suave((s - 0.25) / 0.5) : 1;
          const cierre = s < 0.15 ? 0 : s < 0.2 ? (s - 0.15) / 0.05 : s < 0.8 ? 1 : Math.max(0, 1 - (s - 0.8) / 0.08);
          const centro = mesa.position.clone().addScaledVector(adelante, -0.24).add(V.set(0, 0.02 + 0.06 * lleva, 0)).addScaledVector(derechaV, 0.06 * lleva);
          ponerMano(manoDer, centro.clone().addScaledVector(derechaV, 0.13), adelante, cierre);
          ponerMano(manoIzq, centro.clone().addScaledVector(derechaV, -0.13), adelante, cierre);
          opMano = opOtra = s > 0.9 ? Math.max(0, 1 - (s - 0.9) / 0.1) : 1;
        } else if (ev === "recogidos" && mesa.visible) { // press the round button: a finger coming down on it
          botonReset.updateWorldMatrix(true, false); const b = V.setFromMatrixPosition(botonReset.matrixWorld).clone();
          const baja = s < 0.4 ? suave(s / 0.4) : s < 0.6 ? 1 : 1 - suave((s - 0.6) / 0.4);
          ponerMano(yo, b.add(N.set(0, 0.03 + 0.1 * (1 - baja), 0)), adelante, 0); opMano = 1;
        } else if ((ev === "cogido" || ev === "lanzado" || ev === "tres") && mesa.visible && diana.visible && !enMano) { // (with a dart in
          // your hand it steps aside: your own swing is what counts, and drawing it then cost a slow box the frames that read the throw)
          const a = V.set(-0.06, 0.03, 0).applyMatrix4(mesa.matrixWorld).clone();
          const b = a.clone().lerp(cabeza, 0.55); b.y = cabeza.y - 0.08; b.addScaledVector(derechaV, 0.12 * signo); // by your throwing shoulder
          diana.updateMatrixWorld(); const cd = N.setFromMatrixPosition(face.matrixWorld).clone();
          const haciaD = cd.clone().sub(b).normalize(), c = b.clone().addScaledVector(haciaD, 0.32);
          opMano = 1;
          if (ev === "cogido") { // take one: down onto a dart, pinch, lift it
            const arriba = a.clone().add(V.set(0, 0.12, 0));
            const p = s < 0.3 ? arriba.clone().lerp(a, suave(s / 0.3)) : s < 0.45 ? a : a.clone().lerp(b, suave(Math.min(1, (s - 0.45) / 0.35)));
            const cierre = s < 0.3 ? 0 : Math.min(1, (s - 0.3) / 0.1);
            ponerMano(yo, p.clone().addScaledVector(adelante, -0.045), adelante, cierre);
            if (s >= 0.4) { fantasma.position.copy(p); fantasma.quaternion.copy(Q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), adelante)); opFantasma = 0.5; }
          } else { // the throw: up from the table, back by the face, a push at the board, open, and it flies
            const p = s < 0.25 ? a.clone().lerp(b, suave(s / 0.25)) : s < 0.4 ? b : s < 0.52 ? b.clone().lerp(c, (s - 0.4) / 0.12) : c.clone().lerp(cd, Math.min(1, (s - 0.52) / 0.2));
            const enMano2 = s < 0.52 ? p : c; // the hand stays where it let go
            ponerMano(yo, enMano2.clone().addScaledVector(haciaD, -0.045), haciaD, s < 0.52 ? 1 : Math.max(0, 1 - (s - 0.52) / 0.06));
            if (s < 0.8) { fantasma.position.copy(p); fantasma.quaternion.copy(Q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), haciaD));
              opFantasma = s < 0.52 ? 0.5 : Math.max(0, 0.5 * (1 - (s - 0.52) / 0.2)); }
            if (s > 0.85) opMano = Math.max(0, 1 - (s - 0.85) / 0.15);
          }
        }
      }
      (fantasma.material as THREE.MeshBasicMaterial).opacity = opFantasma; yo.opacidad(opMano); otra.opacidad(opOtra);
      if (!conGuia && mesa.visible && (buenos < 3 || (enMesa === 0 && !enMano))) { ayuda.m.visible = true;
        // it always faces you (turns about the vertical only), whichever way the table is turned
        mirar(ayuda.m);
        // one short line (28-11: «demasiada información»)
        ayuda.pintar([ahora() - lejos < 2 ? tx("Closer", "Más cerca") : llevando ? tx("Let go to leave it", "Suelta para dejarla")
          : agarreMesa.size === 1 ? tx("Other hand too", "Y la otra mano") : enMano ? tx("Throw!", "¡Lánzalo!") : enMesa === 0 ? tx("Press the button", "Pulsa el botón") : tx("Take a dart", "Coge un dardo")]); }
      else ayuda.m.visible = false;
      { let cercaB = false; for (const [, gg] of grips) if (cerca(botonReset, puntoMano(gg, new THREE.Vector3()), 0.1)) cercaB = true;
        // out of darts (none on the table, none in a hand): the ring and the «↻» turn red and pulse, «press me»
        const sin = enMesa === 0 && !enMano, am = anilloBoton.material as THREE.MeshBasicMaterial;
        am.color.setHex(sin ? 0xff3b3b : 0xffd27a);
        am.opacity = cercaB ? 1 : sin ? 0.6 + 0.4 * Math.abs(Math.sin(ahora() * 4)) : 0.55 + 0.15 * Math.sin(ahora() * 3);
        const cm = caraBoton?.material as THREE.MeshBasicMaterial | undefined, quiero = sin ? texBotonRojo : texBoton;
        if (cm && quiero && cm.map !== quiero) { cm.map = quiero; cm.needsUpdate = true; } }
      if (cargando) {
        potencia = potenciaDe(ahora() - desde);
        relleno.scale.y = Math.max(0.001, potencia);
        const dentro = Math.abs(Math.round((potencia - IDEAL) * 1e6) / 1e6) <= zona;
        (relleno.material as THREE.MeshBasicMaterial).color.setHex(potencia > IDEAL + zona ? 0xe5484d : 0x3fb6a8);
        (banda.material as THREE.MeshBasicMaterial).color.setHex(dentro ? 0xfff4cf : 0xffd27a); // lit while inside the window
      } else relleno.scale.y = Math.max(0.001, potencia);
      if (vuelo.visible) { // a real arc under gravity, from the hand to where it lands; it stays in the air its whole flight
        const s = Math.min(vueloT, ahora() - vueloDesde);
        vuelo.position.copy(vueloA).addScaledVector(vueloV, s); vuelo.position.y -= 0.5 * G * s * s;
        V.copy(vueloV); V.y -= G * s; if (V.lengthSq() > 1e-6) vuelo.quaternion.copy(Q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), V.normalize()));
        for (let i = 0; i < ESTELA; i++) { const si = (s * i) / (ESTELA - 1); estelaPos[i * 3] = vueloA.x + vueloV.x * si; estelaPos[i * 3 + 1] = vueloA.y + vueloV.y * si - 0.5 * G * si * si; estelaPos[i * 3 + 2] = vueloA.z + vueloV.z * si; }
        estelaGeo.attributes.position.needsUpdate = true; estela.visible = true;
        (estela.material as THREE.LineBasicMaterial).opacity = s < vueloT ? 0.8 : Math.max(0, 0.8 - (ahora() - vueloDesde - vueloT) * 3);
        const llegado = ahora() - vueloDesde >= vueloT;
        if (llegado && esperando.length) vuelo.visible = false; // the server's dart takes its place
        if (ahora() - vueloDesde > vueloT + 1.5) vuelo.visible = false; // the server never answered: drop it
      } else if (estela.visible) { const op = (estela.material as THREE.LineBasicMaterial).opacity - 0.05; (estela.material as THREE.LineBasicMaterial).opacity = op; if (op <= 0) estela.visible = false; }
      for (let i = esperando.length - 1; i >= 0; i--) if (ahora() >= esperando[i].en) { esperando[i].m.userData.listo = true; esperando[i].m.visible = esperando[i].m.userData.ver; esperando.splice(i, 1); }
      for (let i = caidosV.length - 1; i >= 0; i--) { const c = caidosV[i]; // a dart let go too softly: it falls and lies there, flat
        if (c.quieto) continue;
        const s = ahora() - c.t0, antes = c.m.position.y;
        c.m.position.copy(c.a).addScaledVector(c.v, s); c.m.position.y -= 0.5 * G * s * s;
        // falling onto the table: it stays on the table (back in its place)
        if (antes >= mesa.position.y && c.m.position.y < mesa.position.y && sobreLaMesa(V.set(c.m.position.x, mesa.position.y, c.m.position.z), 0.01)) {
          ponerEnLaTabla(c, V.clone()); continue; }
        if (c.m.position.y <= sueloY) { // it sticks in the floor, tip down, a little tilted the way it was falling
          c.t0 = ahora(); c.m.position.y = sueloY;
          N.set(c.v.x * 0.15, -1, c.v.z * 0.15).normalize(); c.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), N); c.quieto = true;
          // on your foot (under your head, within PIE_M): «ouch» and a little red splash on the floor
          if (Math.hypot(c.m.position.x - pies.x, c.m.position.z - pies.z) < PIE_M) { root.add(charco(c.m.position.x, c.m.position.z)); o.alPie?.(); }
        }
      }
      // (28-11: darts never come back on their own: a fallen one stays on the floor to pick up, and the button brings all three)

      if (botonReset.scale.y < 1) botonReset.scale.y = Math.min(1, botonReset.scale.y + 0.05);
      if (cartel.visible) { // the score: pops (0.15 s), rises 12 cm, fades over its last half second
        const s = ahora() - cartelDesde, k = s < 0.15 ? 0.6 + (s / 0.15) * 0.55 : s < 0.3 ? 1.15 - ((s - 0.15) / 0.15) * 0.15 : 1;
        cartel.scale.setScalar(k); cartel.position.set(cartelDe.x, cartelDe.y + Math.min(1, s / 1.6) * 0.12, 0.05);
        (cartel.material as THREE.MeshBasicMaterial).opacity = s > 1.6 ? Math.max(0, 1 - (s - 1.6) / 0.5) : 1;
        if (s > 2.1) cartel.visible = false;
      }
    },
    reiniciar,
    saltarGuia,
    marcador(lineas) { pantalla.pintar(lineas.length ? lineas : ["DARDOS"], "#ffd27a"); },
    pantallaVisible(v) { pantalla.m.visible = v; },
    fin() { guia.m.visible = false; fantasma.visible = false; manoDer.grupo.visible = false; manoIzq.grupo.visible = false; previa.visible = false; destello.visible = false; agarreMesa.clear(); llevando = false; cargando = false; vuelo.visible = false; estela.visible = false; enMano = null; enLaMano.visible = false; cartel.visible = false; },
    puntos(texto, x, y, anillo) {
      marcado = texto; pintarCartel(texto, anillo);
      // over the dart, held inside a band around the board so it never leaves your view
      const r = Math.hypot(x, y), k = r > 1.4 ? 1.4 / r : 1;
      cartelDe.set(x * k * RADIO_M, y * k * RADIO_M + 0.06); cartelDesde = ahora(); cartel.visible = true;
    },
    clavados(lista) {
      const vistos = new Set<string>();
      for (const x of lista) {
        const k = `${x.quien}:${x.numero}`; vistos.add(k);
        let m = clav.get(k);
        if (!m) { m = dardoMalla(true); face.add(m); clav.set(k, m);
          const llega = vuelo.visible ? vueloDesde + vueloT : 0; // my dart still in the air: it sticks when its flight arrives
          m.userData.listo = ahora() >= llega; if (!m.userData.listo) esperando.push({ m, en: llega }); }
        const fuera = Math.hypot(x.x, x.y) > PINTADA * 1.2;
        m.userData.ver = !fuera || pared === true; // off the board: stuck in the wall around it (no wall behind a standing board: not drawn)
        m.visible = m.userData.listo && m.userData.ver;
        m.position.set(x.x * RADIO_M, x.y * RADIO_M, 0.012);
        m.rotation.set(0.08 * ((x.numero % 3) - 1), 0.1 * ((x.numero % 2) - 0.5), 0);
      }
      for (const [k, m] of clav) if (!vistos.has(k)) { face.remove(m); clav.delete(k); }
    },
    recolocar() { fase = "buscando"; diana.visible = false; barra.visible = false; pared = null; },
    estado: () => ({ fase, pared, cargando, potencia: Math.round(potencia * 1000) / 1000, lanzados, clavados: clav.size, ultimo, zona, visor, enMano, enMesa, mesa: mesa.visible, caidos,
      suelo: caidosV.filter((c) => c.quieto).map((c) => ({ x: Math.round(c.m.position.x * 1000) / 1000, y: Math.round(c.m.position.y * 1000) / 1000, z: Math.round(c.m.position.z * 1000) / 1000 })), enRonda, marcado,
      guia: guia.m.visible, pasoGuia: tuto.paso(), tachando: tachar.enCheck(ahora())?.paso ?? -1, seguidosCaidos, llevando, confeti: confeti.activo(), confetis,
      moviendoDiana, dianaPos: diana.visible ? { x: Math.round(diana.position.x * 1000) / 1000, y: Math.round(diana.position.y * 1000) / 1000, z: Math.round(diana.position.z * 1000) / 1000 } : null,
      mesaPos: mesa.visible ? { x: Math.round(mesa.position.x * 1000) / 1000, y: Math.round(mesa.position.y * 1000) / 1000, z: Math.round(mesa.position.z * 1000) / 1000 } : null,
      manos: Object.fromEntries([...grips].map(([l, g]) => { V.setFromMatrixPosition(g.m); return [l, { x: Math.round(V.x * 1000) / 1000, y: Math.round(V.y * 1000) / 1000, z: Math.round(V.z * 1000) / 1000 }]; })) }),
  };
}
