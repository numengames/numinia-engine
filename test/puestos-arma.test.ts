// Y2 part 1: where a carried weapon is attached. On a VRM avatar it hangs from the right-hand bone; on any other avatar
// (the capsule) it hangs beside the capsule's right side, turned with the person; it is fitted to a weapon's length by its
// top; the good in the same hand waits while a weapon is drawn; nothing is drawn for a body that is not drawn here.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { ajustar, crearPuestos, TAMANO_ARMA_M, TAMANO_M } from "../packages/render/src/puestos.ts";
import type { AyudasPuestos, Quien } from "../packages/render/src/puestos.ts";

const tick = () => new Promise<void>((r) => setImmediate(r));
const caja = (x: number, y: number, z: number) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), new THREE.MeshBasicMaterial());

type Mundo = { cuerpos: Map<Quien, THREE.Object3D>; huesos: Map<Quien, THREE.Vector3>; ocultos: Set<Quien>; rumbos: Map<Quien, number> };
function montar() {
  const world = new THREE.Group();
  const m: Mundo = { cuerpos: new Map(), huesos: new Map(), ocultos: new Set(), rumbos: new Map() };
  const h: AyudasPuestos = {
    world,
    cargar: async () => caja(0.1, 2, 0.1), // a long thing: 2 m tall, so the fit has something to do
    cuerpo: (q) => m.cuerpos.get(q) ?? null,
    visible: (q) => !m.ocultos.has(q),
    // the bone is the same whatever the slot asks for in the test; the real one answers for the hand or the head
    hueso: (q, donde, out) => { const b = m.huesos.get(q); return b ? out.copy(b).add(new THREE.Vector3(0, donde === "cabeza" ? 0.5 : 0, 0)) : null; },
    rumbo: (q) => m.rumbos.get(q),
  };
  const body = (q: Quien, x: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, 0.85, z); m.cuerpos.set(q, o); };
  return { p: crearPuestos(h), m, body, world };
}
const MODELO = "b".repeat(64);
const arma = { model: MODELO, donde: "mano" as const, nombre: "Espada" };

test("a weapon is fitted by its top to a weapon's length, whatever the file measures", () => {
  const g = ajustar(caja(0.1, 2, 0.1), "mano", true);
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(Math.max(size.x, size.y, size.z) - TAMANO_ARMA_M) < 1e-6, "0.7 m on its longest side");
  assert.ok(Math.abs(box.max.y) < 1e-6, "hangs from the hand by its top");
  const bien = new THREE.Box3().setFromObject(ajustar(caja(0.1, 2, 0.1), "mano")).getSize(new THREE.Vector3());
  assert.ok(Math.abs(Math.max(bien.x, bien.y, bien.z) - TAMANO_M.mano) < 1e-6, "a good is smaller than a weapon");
});

test("with a VRM the weapon follows the right-hand bone; without one it hangs at the capsule's right side, turned with the person", async () => {
  const { p, m, body } = montar();
  body(1, 5, 7); body(2, -3, 4); m.rumbos.set(1, 0); m.rumbos.set(2, Math.PI / 2);
  m.huesos.set(1, new THREE.Vector3(5.3, 1.1, 7.2)); // person 1 wears a VRM; person 2 is a capsule
  p.poner(1, arma, "arma"); p.poner(2, arma, "arma");
  assert.deepEqual(Object.values(p.estado()).map((x) => x.dibujado), [false, false], "nothing is drawn before the model has loaded");
  await tick(); await tick();
  p.actualizar();
  const e = p.estado();
  assert.deepEqual([e["1#arma"].cargado, e["1#arma"].dibujado, e["2#arma"].dibujado], [true, true, true]);
  assert.ok(Math.abs(e["1#arma"].y - 1.08) < 0.011, "on the bone (a hand's width under it): y 1.08");
  // capsule: feet at 0.85 - 0.85 = 0, hand 0.95 up
  assert.ok(Math.abs(e["2#arma"].y - 0.95) < 0.011, "capsule hand height: 0.95 m over the feet");
});

test("the good in the same hand waits while a weapon is drawn; a good on the head never does; putting the weapon away brings the good back", async () => {
  const { p, body } = montar();
  body(1, 0, 0);
  p.poner(1, { model: "c".repeat(64), donde: "mano", nombre: "Farolillo" });
  p.poner(1, { model: "c".repeat(64), donde: "cabeza", nombre: "Sombrero" }); // same slot: replaces the first (one good per person)
  p.poner(1, { model: "c".repeat(64), donde: "mano", nombre: "Farolillo" });
  p.poner(1, arma, "arma");
  await tick(); await tick(); p.actualizar();
  let e = p.estado();
  assert.equal(e["1"].dibujado, false, "the good waits");
  assert.equal(e["1#arma"].dibujado, true, "the weapon is in the hand");
  p.poner(1, { model: "c".repeat(64), donde: "cabeza", nombre: "Sombrero" });
  await tick(); await tick(); p.actualizar();
  e = p.estado();
  assert.equal(e["1"].donde, "cabeza"); assert.equal(e["1"].dibujado, true, "on the head it never collides with the weapon");
  p.poner(1, { model: "c".repeat(64), donde: "mano", nombre: "Farolillo" });
  await tick(); await tick(); p.actualizar();
  assert.equal(p.estado()["1"].dibujado, false);
  p.poner(1, null, "arma"); p.actualizar();
  e = p.estado();
  assert.deepEqual(Object.keys(e), ["1"], "only the weapon was taken off");
  assert.equal(e["1"].dibujado, true, "the good is back in the hand");
});

test("nothing is drawn for a body that is gone, far or hidden (your own in first person); each wearer has their own weapon", async () => {
  const { p, m, body } = montar();
  body(1, 0, 0); body(2, 3, 0);
  p.poner(1, arma, "arma"); p.poner(2, arma, "arma"); p.poner("self", arma, "arma"); // "self" has no body here
  await tick(); await tick(); p.actualizar();
  let e = p.estado();
  assert.deepEqual([e["1#arma"].dibujado, e["2#arma"].dibujado, e["self#arma"].dibujado], [true, true, false]);
  m.ocultos.add(2); m.cuerpos.delete(1); p.actualizar();
  e = p.estado();
  assert.deepEqual([e["1#arma"].dibujado, e["2#arma"].dibujado], [false, false], "no body / hidden body: no weapon floating alone");
  p.poner(2, null, "arma"); assert.deepEqual(Object.keys(p.estado()).sort(), ["1#arma", "self#arma"], "taking one off leaves the others");
});

test("a model that fails to load is reported as failed and never drawn", async () => {
  const w = new THREE.Group();
  const p = crearPuestos({ world: w, cargar: () => Promise.reject(new Error("no file")), cuerpo: () => new THREE.Object3D(), visible: () => true, hueso: () => null, rumbo: () => 0 });
  const aviso = console.warn; console.warn = () => {};
  try { p.poner(1, arma, "arma"); await tick(); await tick(); p.actualizar(); } finally { console.warn = aviso; }
  const e = p.estado()["1#arma"];
  assert.deepEqual([e.fallo, e.cargado, e.dibujado], [true, false, false]);
});
