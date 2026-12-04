// Movement against geometry: ordinary stairs (treads shallower than the body is wide) are climbed from any starting point,
// walking or running, on boxes and on a mesh; a jump or a flight stops at a ceiling instead of passing through it and
// ending on top; flying down stops on the floor; a body walking into a wall ends touching it, not one step short.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim, spawnAvatar, step, setSolids, setMesh, setBody, buildBvh, quantizeTriangles, BTN_JUMP, BTN_RUN, BTN_BAJAR, ORDER_VOLAR, BODY_HEIGHT, BODY_RADIUS } from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { sueloBajo } from "../packages/render/src/avatares-politica.ts";

type Caja = [number, number, number, number, number, number];
function cajaTris([x0, y0, z0, x1, y1, z1]: Caja): number[] {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [3, 7, 6], [3, 6, 2], [0, 1, 5], [0, 5, 4], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
  return f.flatMap((t) => t.flatMap((i) => v[i]));
}
function mundo(cajas: Caja[], malla: boolean, z0 = 0, y0 = 0): { s: SimState; e: number } {
  const s = createSim(2, 1);
  const e = spawnAvatar(s, 0);
  if (malla) setMesh(s, buildBvh(quantizeTriangles(cajas.flatMap(cajaTris))));
  else setSolids(s, new Int32Array(cajas.flat().map(fx)));
  setBody(s, e, { x: 0, y: fx(y0), z: fx(z0), vy: 0, air: 0, buf: 0 });
  return { s, e };
}
const paso = (s: SimState, e: number, mx: number, mz: number, b = 0, orden?: number[]) => step(s, new Int32Array([e, mx, mz, b]), orden ? new Int32Array(orden) : undefined);
/** Ten solid steps going +z from z 1 (each a box from the floor up to its tread). */
const escalera = (subida: number, fondo: number): Caja[] => Array.from({ length: 10 }, (_, k): Caja => [-1, 0, 1 + k * fondo, 1, subida * (k + 1), 1 + (k + 1) * fondo]);

test("ordinary stairs are climbed from any starting point, walking or running, on boxes and on a mesh", () => {
  for (const [subida, fondo] of [[0.17, 0.28], [0.2, 0.25], [0.2, 0.3], [0.25, 0.4], [0.3, 0.5], [0.37, 0.6]]) {
    for (const malla of [false, true]) {
      for (const [modo, botones] of [["walking", 0], ["running", BTN_RUN]] as const) {
        for (let off = 0; off < 0.2; off += 0.025) {
          const { s, e } = mundo(escalera(subida, fondo), malla, off);
          let max = 0;
          for (let t = 0; t < 300; t++) { paso(s, e, 0, 127, botones); max = Math.max(max, fxToFloat(s.tf.cols.y[e])); }
          assert.ok(max >= subida * 10 - 0.01, `${subida}×${fondo} ${malla ? "mesh" : "boxes"} ${modo} from z ${off.toFixed(3)}: reached ${max.toFixed(2)} of ${(subida * 10).toFixed(2)}`);
        }
      }
    }
  }
});

test("a jump and a double jump stop at a ceiling (boxes and mesh) and never end standing on it", () => {
  for (const malla of [false, true]) {
    for (const [abajo, arriba] of [[1.8, 1.9], [2.3, 2.5], [2.8, 3.0]]) {
      const { s, e } = mundo([[-3, abajo, -3, 3, arriba, 3]], malla);
      let max = 0;
      for (let t = 0; t < 80; t++) { paso(s, e, 0, 0, t === 0 || t === 6 ? BTN_JUMP : 0); max = Math.max(max, fxToFloat(s.tf.cols.y[e])); }
      assert.ok(max + fxToFloat(BODY_HEIGHT) <= abajo + 0.001, `${malla ? "mesh" : "box"} ceiling at ${abajo}: the head reached ${(max + 1.7).toFixed(2)}`);
      assert.equal(s.tf.cols.y[e], 0, `${malla ? "mesh" : "box"} ceiling at ${abajo}: back on the floor`);
    }
  }
});

test("flying up stops under a ceiling; flying down stops on the floor", () => {
  for (const malla of [false, true]) {
    const { s, e } = mundo([[-3, 3, -3, 3, 3.3, 3], [-3, -0.3, -3, 3, 0, 3]], malla, 0, 0);
    paso(s, e, 0, 0, 0, [e, ORDER_VOLAR, 1, 0, 0, 0]);
    for (let t = 0; t < 80; t++) paso(s, e, 0, 0, BTN_JUMP);
    assert.ok(fxToFloat(s.tf.cols.y[e]) + 1.7 <= 3.001, `${malla ? "mesh" : "box"}: flying up stopped at feet ${fxToFloat(s.tf.cols.y[e])}`);
    for (let t = 0; t < 80; t++) paso(s, e, 0, 0, BTN_BAJAR);
    assert.equal(s.tf.cols.y[e], 0, `${malla ? "mesh" : "box"}: flying down stops on the floor`);
  }
});

test("walking or running into a wall ends touching it", () => {
  for (const [nombre, botones] of [["walking", 0], ["running", BTN_RUN]] as const) {
    for (const malla of [false, true]) {
      const { s, e } = mundo([[-3, 0, 2, 3, 3, 2.3]], malla);
      for (let t = 0; t < 60; t++) paso(s, e, 0, 127, botones);
      const hueco = 2 - fxToFloat(BODY_RADIUS) - fxToFloat(s.tf.cols.z[e]);
      assert.ok(hueco >= 0 && hueco < 0.01, `${nombre} ${malla ? "mesh" : "box"}: ${hueco.toFixed(3)} m short of the wall`);
    }
  }
});

test("the drawn «in the air» reads the ground under the whole body, like the simulation", () => {
  const caja = [0, 0, 0, 2, 0.5, 2];
  assert.equal(sueloBajo(-0.2, 1, 0.5, caja), 0.5, "the body still overlaps the box's edge: on it");
  assert.equal(sueloBajo(-0.4, 1, 0.5, caja), 0, "past the body's radius: off it");
});
