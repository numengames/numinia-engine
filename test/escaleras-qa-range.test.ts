// MOV1 (QA 2026-12-05, «las escaleras no las sube… tienen que subirlas», GRAVE): the QA range's four staircases (risers of 10, 18, 25
// and 35 cm, six treads of 40 cm each) are walked with the REAL simulation over the template's own collision mesh, built the way the
// server builds it (`construirMalla` from datos/objetos.jsonl + the .glb files). An avatar is put at the foot of each flight and holds
// «forward» (walking, then running); it must reach the top landing, and the same coming down. Every tick it must stay on the ground
// (no jump pose on a stair) and never stall on a riser.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { createSim, spawnAvatar, step, setMesh, setSolids, setBody, getBody, solidsFrom, groundHeight, INPUT_STRIDE, BTN_RUN } from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import type { Bvh } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";

const PLANTILLA = join(resolve(import.meta.dirname, ".."), "plantillas/qa-range");
const ESCALERAS = [0.10, 0.18, 0.25, 0.35]; // riser, m; six treads of 0.4 m, flight along −z from z −1.6
const PASO_X = 2.6;
const xDe = (i: number): number => -8 - i * PASO_X + 0.8;
let malla: Bvh, cajas: Int32Array;

before(async () => {
  const vivos = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(join(PLANTILLA, "datos/objetos.jsonl"), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(l) as { op: string; key: string; value?: Record<string, unknown> };
    if (e.op === "s" && e.value) vivos.set(e.key, e.value); else if (e.op === "d") vivos.delete(e.key);
  }
  const m = await construirMalla((h, ext) => { try { return new Uint8Array(readFileSync(join(PLANTILLA, "datos/activos", `${h}.${ext}`))); } catch { return null; } })([...vivos]);
  assert.ok(m, "the QA range has a collision mesh");
  malla = m; cajas = solidsFrom([...vivos]);
});

export type Marcha = { llega: boolean; ticksAlFinal: number; yMax: number; yFinal: number; zFinal: number; enElAire: number; parado: number };

/** Hold the stick toward `z1` from (x, z0) at height y0 for `ticks` ticks; `llega` = within 10 cm of z1 along the way and at height `yMeta` (±1 cm). */
function marchar(x: number, z0: number, z1: number, y0: number, yMeta: number, correr: boolean, ticks = 200): Marcha {
  const s: SimState = createSim(2, 1), e = spawnAvatar(s, 0);
  setMesh(s, malla); setSolids(s, cajas);
  setBody(s, e, { x: fx(x), y: fx(y0), z: fx(z0), vy: 0, air: 0, buf: 0 });
  const dir = z1 < z0 ? -1 : 1;
  let enElAire = 0, yMax = y0, parado = 0, ticksAlFinal = -1, previo = z0;
  for (let t = 1; t <= ticks; t++) {
    const inp = new Int32Array(INPUT_STRIDE); inp[0] = e; inp[2] = 127 * dir; inp[3] = correr ? BTN_RUN : 0;
    step(s, inp);
    const b = getBody(s, e), z = b.z / 65536, y = b.y / 65536;
    if (b.y !== groundHeight(b.x, b.z, s, b.y)) enElAire++;
    if (Math.abs(z - previo) < 0.001) parado++;
    previo = z; yMax = Math.max(yMax, y);
    if (ticksAlFinal < 0 && (dir < 0 ? z <= z1 : z >= z1) && Math.abs(y - yMeta) < 0.01) { ticksAlFinal = t; break; } // arrived: the landing's far edge is not part of the climb
  }
  const b = getBody(s, e);
  return { llega: ticksAlFinal >= 0, ticksAlFinal, yMax, yFinal: b.y / 65536, zFinal: b.z / 65536, enElAire, parado };
}

for (const [i, alto] of ESCALERAS.entries()) {
  const cima = 6 * alto, id = `${Math.round(alto * 100)} cm`;
  for (const correr of [false, true]) {
    const modo = correr ? "running" : "walking";
    test(`QA range stairs, riser ${id}: ${modo} up along either edge of the flight (0.7 m off the middle) reaches the top`, () => {
      for (const dx of [-0.7, 0.7]) {
        const r = marchar(xDe(i) + dx, 1.5, -5.5, 0, cima, correr);
        assert.ok(r.llega, `riser ${id} ${modo} up at ${dx} m: stuck at z ${r.zFinal.toFixed(2)}, y ${r.yFinal.toFixed(2)} of ${cima.toFixed(2)}`);
      }
    });
    test(`QA range stairs, riser ${id}: ${modo} up reaches the top landing`, (tc) => {
      const r = marchar(xDe(i), 1.5, -5.5, 0, cima, correr);
      assert.ok(r.llega, `riser ${id} ${modo} up: stuck at z ${r.zFinal.toFixed(2)}, y ${r.yFinal.toFixed(2)} of ${cima.toFixed(2)} (max y ${r.yMax.toFixed(2)})`);
      assert.equal(r.enElAire, 0, `riser ${id} ${modo} up: ticks in the air`);
      tc.diagnostic(`riser ${id} ${modo} up: top after ${r.ticksAlFinal} ticks, max y ${r.yMax.toFixed(3)} m, stalled ticks ${r.parado}`);
      assert.ok(r.ticksAlFinal <= (correr ? 40 : 80), `riser ${id} ${modo} up took ${r.ticksAlFinal} ticks`);
    });
    test(`QA range stairs, riser ${id}: ${modo} down reaches the floor`, () => {
      const r = marchar(xDe(i), -5.5, 1.5, cima, 0, correr);
      assert.ok(r.llega, `riser ${id} ${modo} down: stuck at z ${r.zFinal.toFixed(2)}, y ${r.yFinal.toFixed(2)}`);
      assert.equal(r.enElAire, 0, `riser ${id} ${modo} down: ticks in the air`);
    });
  }
}
