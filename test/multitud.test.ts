import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MULTITUD, PERMANENCIA_MS, claseMultitud, frenarCambios, hayQueCargar, limitesMultitud, olvidar, repartirHorneados } from "../packages/render/src/multitud-politica.ts";
import { CUPO_VRM, VRM_HASTA_M, elegirCercanos } from "../packages/render/src/avatares-politica.ts";

// A4 part 1: the near/far policy of the baked crowd. Pure; index.ts (baked side) and avatares.ts (full side) apply it.

test("A4 policy: the numbers come from the device class, never the browser, and a smaller device never gets more than a bigger one", () => {
  assert.equal(claseMultitud({ mobile: false, xr: false }), "escritorio");
  assert.equal(claseMultitud({ mobile: true, xr: false }), "movil");
  assert.equal(claseMultitud({ mobile: false, xr: true }), "visor");
  assert.equal(claseMultitud({ mobile: true, xr: true }), "visor", "inside a headset session the headset's numbers apply");
  const { escritorio: e, visor: v, movil: m } = MULTITUD;
  for (const k of ["completos", "desdeM", "horneadosMax"] as const) assert.ok(m[k] <= v[k] && v[k] <= e[k], `${k}: phone ≤ headset ≤ PC`);
  assert.ok(m.desdePersonas <= v.desdePersonas && v.desdePersonas <= e.desdePersonas, "a phone loads the crowd no later than a headset, a headset no later than a PC");
  assert.deepEqual(limitesMultitud({ mobile: true, xr: false }), m);
  // the baked path only ever LOWERS what the full path allows (J1 caps, J14 distances)
  assert.ok(e.completos <= CUPO_VRM.escritorio && v.completos <= CUPO_VRM.visor && m.completos <= CUPO_VRM.movil);
  assert.ok(e.desdeM <= VRM_HASTA_M.escritorio && v.desdeM <= VRM_HASTA_M.visor && m.desdeM <= VRM_HASTA_M.movil);
  assert.equal(PERMANENCIA_MS, 1000);
});

test("A4 policy: the baked crowd only loads once enough people are not full avatars", () => {
  const l = MULTITUD.escritorio;
  assert.equal(hayQueCargar(l.desdePersonas - 1, l), false);
  assert.equal(hayQueCargar(l.desdePersonas, l), true);
  assert.equal(hayQueCargar(0, l), false);
});

test("A4 dwell: a person changes at most once per second; a new arrival is never held back", () => {
  const actual = new Set<number>(), ultimo = new Map<number, number>();
  frenarCambios(actual, [1, 2], ultimo, 0, 5);
  assert.deepEqual([...actual], [1, 2], "first sight: in at once");
  frenarCambios(actual, [1], ultimo, 500, 5);
  assert.deepEqual([...actual], [1, 2], "2 wants out after 500 ms: held");
  frenarCambios(actual, [1], ultimo, 1000, 5);
  assert.deepEqual([...actual], [1], "after 1000 ms it goes");
  frenarCambios(actual, [1, 2], ultimo, 1500, 5);
  assert.deepEqual([...actual], [1], "2 wants back 500 ms after leaving: held");
  frenarCambios(actual, [1, 2], ultimo, 2000, 5);
  assert.deepEqual([...actual], [1, 2], "…and enters after a full second");
  frenarCambios(actual, [1, 2, 3], ultimo, 2010, 5);
  assert.ok(actual.has(3), "someone new right now: not a pop, so no wait");
});

test("A4 dwell: the cap holds even while leavers wait, and the nearest waiting one takes a freed place first", () => {
  const actual = new Set<number>(), ultimo = new Map<number, number>();
  frenarCambios(actual, [1, 2, 3], ultimo, 0, 3);
  frenarCambios(actual, [4, 1, 2], ultimo, 100, 3); // 4 is now nearest, 3 is out: but 3 only just came
  assert.deepEqual([...actual].sort(), [1, 2, 3], "3 holds its place for a second, 4 waits: never 4 full");
  frenarCambios(actual, [4, 1, 2], ultimo, 1000, 3);
  assert.deepEqual([...actual].sort(), [1, 2, 4], "after the second, 3 leaves and 4 takes the place");
  assert.ok(actual.size <= 3);
});

test("A4 dwell: someone who left the world frees their place at once and is forgotten", () => {
  const ultimo = new Map<number, number>([[1, 0], [2, 0], [3, 0]]);
  olvidar(ultimo, new Set([2]));
  assert.deepEqual([...ultimo.keys()], [2]);
});

test("A4 baked: until the crowd is ready nobody is baked (everyone stays a capsule), then everyone who is not full is", () => {
  const l = MULTITUD.movil, baked = new Set<number>(), ultimo = new Map<number, number>();
  const gente = Array.from({ length: 30 }, (_, i) => ({ id: i, d2: (i + 1) ** 2 }));
  repartirHorneados(baked, gente, false, ultimo, 0, l);
  assert.equal(baked.size, 0, "not ready: all capsules");
  repartirHorneados(baked, gente, true, ultimo, 50, l);
  assert.equal(baked.size, 30, "ready: all of them");
  repartirHorneados(baked, gente.slice(0, 10), true, ultimo, 60, l);
  assert.equal(baked.size, 10, "who became full (or left) is no longer baked, at once: the full side paced that change");
  repartirHorneados(baked, gente, false, ultimo, 70, l);
  assert.equal(baked.size, 0, "a failed load puts everyone back to capsules");
});

test("A4 baked: beyond the cap the nearest are baked and the far remainder stays capsules (never dropped)", () => {
  const l = { ...MULTITUD.movil, horneadosMax: 100 }, baked = new Set<number>(), ultimo = new Map<number, number>();
  const gente = Array.from({ length: 250 }, (_, i) => ({ id: 1000 - i, d2: (i + 1) ** 2 })); // id 1000 nearest
  repartirHorneados(baked, gente, true, ultimo, 0, l);
  assert.equal(baked.size, 100);
  for (let i = 0; i < 100; i++) assert.ok(baked.has(1000 - i), "the 100 nearest");
  assert.ok(!baked.has(1000 - 100), "the 101st is a capsule");
});

type Persona = { id: number; x: number; z: number; vx: number; vz: number };
function simular(clase: { mobile: boolean; xr: boolean }, n: number, segundos: number) {
  let s = 12345; const azar = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const gente: Persona[] = Array.from({ length: n }, (_, id) => ({ id, x: (azar() - 0.5) * 120, z: (azar() - 0.5) * 120, vx: (azar() - 0.5) * 4, vz: (azar() - 0.5) * 4 }));
  const yo = { x: 0, z: 0 }, l = limitesMultitud(clase);
  const cupo = Math.min(l.completos, 100);
  const completos = new Set<number>(), horneados = new Set<number>(), uC = new Map<number, number>(), uH = new Map<number, number>();
  const ultimaRep = new Map<number, { cual: string; ms: number }>();
  let cambiosRapidos = 0, huecos = 0, sobrecupo = 0, maxCompletos = 0, maxHorneados = 0, cambios = 0;
  let lista = false;
  for (let ms = 0; ms <= segundos * 1000; ms += 16) { // 60 Hz
    if (ms === 2000) lista = true; // the crowd finishes loading after two seconds
    const dt = 0.016;
    for (const p of gente) { p.x += p.vx * dt; p.z += p.vz * dt; if (Math.abs(p.x) > 60) p.vx = -p.vx; if (Math.abs(p.z) > 60) p.vz = -p.vz; }
    if (ms % 500 === 0) { // the repaso, twice a second (avatares.ts)
      const quiere = elegirCercanos(yo, gente, cupo, completos, undefined, Math.min(45, l.desdeM));
      frenarCambios(completos, quiere, uC, ms, cupo - 1);
    }
    const cand = gente.filter((p) => !completos.has(p.id)).map((p) => ({ id: p.id, d2: Math.hypot(p.x - yo.x, p.z - yo.z) ** 2 }));
    repartirHorneados(horneados, cand, lista, uH, ms, l);
    let cuantos = 0;
    for (const p of gente) {
      const cual = completos.has(p.id) ? "completo" : horneados.has(p.id) ? "horneado" : "capsula";
      cuantos++;
      const antes = ultimaRep.get(p.id);
      if (!antes) ultimaRep.set(p.id, { cual, ms });
      else if (antes.cual !== cual) {
        cambios++;
        // a change is a pop except the capsule → baked one when the crowd finishes loading (everyone at once, once)
        const porCarga = antes.cual === "capsula" && cual === "horneado" && ms - 2000 < 100;
        if (ms - antes.ms < PERMANENCIA_MS && !porCarga && antes.cual !== "capsula" && cual !== "capsula") cambiosRapidos++;
        ultimaRep.set(p.id, { cual, ms });
      }
    }
    if (cuantos !== n) huecos++;
    if (completos.size > cupo) sobrecupo++;
    maxCompletos = Math.max(maxCompletos, completos.size); maxHorneados = Math.max(maxHorneados, horneados.size);
    for (const id of horneados) if (completos.has(id)) huecos++; // two at once = drawn twice
  }
  return { cambiosRapidos, huecos, sobrecupo, maxCompletos, maxHorneados, cambios, l };
}

test("A4 simulation (300 people walking, 60 s, a PC): nobody pops twice within a second, nobody vanishes or is drawn twice, the caps hold", () => {
  const r = simular({ mobile: false, xr: false }, 300, 60);
  assert.equal(r.huecos, 0);
  assert.equal(r.sobrecupo, 0);
  assert.equal(r.cambiosRapidos, 0, "full ↔ baked changes are ≥ 1 s apart for each person");
  assert.ok(r.maxCompletos <= r.l.completos, `${r.maxCompletos} full at most ${r.l.completos}`);
  assert.ok(r.maxHorneados <= r.l.horneadosMax);
  assert.ok(r.cambios > 0, "the scenario really moves people between representations");
});

test("A4 simulation (200 people, a phone): fewer full avatars, the rest baked up to the phone's cap", () => {
  const r = simular({ mobile: true, xr: false }, 200, 40);
  assert.equal(r.huecos, 0);
  assert.equal(r.cambiosRapidos, 0);
  assert.ok(r.maxCompletos <= MULTITUD.movil.completos);
  assert.ok(r.maxHorneados <= MULTITUD.movil.horneadosMax && r.maxHorneados > 0);
});

test("A4 off by default: the page enables it only with ?multitud, avatares.ts keeps the old path when it is off", () => {
  const main = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(main, /multitud: params\.has\("multitud"\) && params\.get\("multitud"\) !== "0"/);
  const av = readFileSync(new URL("../packages/render/src/avatares.ts", import.meta.url), "utf8");
  assert.match(av, /else conVrm = elegirCercanos\(desde, lista, cupoVRM\(clase\), conVrm, undefined, distanciaVRM\(clase\)\)/, "the J1/J14 call is untouched when the switch is off");
  const idx = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
  assert.match(idx, /if \(multiOn\) \{ \/\/ A4/, "the baked side costs one boolean when off");
  assert.match(idx, /import\("\.\/multitud\.ts"\)/, "the heavy half is a lazy import");
  assert.doesNotMatch(idx, /^import .* from "\.\/multitud\.ts"/m, "never a static import of the heavy half");
});
