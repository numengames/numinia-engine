// The arm throw on the AR wall: the page reads the hand's samples with the VR maths (apps/plaza/dardos-ar-tiro.ts), and the
// drawn flight is a real gravity arc that ends where the dart lands (packages/render/src/dardos.ts velocidadArco).
import { test } from "node:test";
import assert from "node:assert/strict";
import { tiroDeGesto } from "../apps/plaza/dardos-ar-tiro.ts";
import { velocidadArco, G } from "../packages/render/src/dardos.ts";

// a wall board 2.4 m ahead (−z), its face looking back at you (+z), «right» = +x, 0.17 m per board radius
const cara = { c: [0, 1.5, -2.4] as [number, number, number], n: [0, 0, 1] as [number, number, number], r: [1, 0, 0] as [number, number, number], m: 0.17 };
/** A hand moving from `de` at `v` m/s for `ms`, one sample every 11 ms (a 90 Hz headset). */
const mano = (de: [number, number, number], v: [number, number, number], ms: number, t0 = 1000) => {
  const s = [];
  for (let t = 0; t <= ms; t += 11) s.push({ t: t0 + t, x: de[0] + (v[0] * t) / 1000, y: de[1] + (v[1] * t) / 1000, z: de[2] + (v[2] * t) / 1000 });
  return s;
};

test("a quick straight swing at the board is a throw near the middle, with a readable flight", () => {
  const muestras = mano([0, 1.5, -0.1], [0, 0, -4.5], 120);
  const u = muestras[muestras.length - 1];
  const t = tiroDeGesto({ cara, p: [u.x, u.y, u.z], muestras, fin: u.t, mano: false });
  assert.ok(t, "a throw");
  assert.ok(Math.hypot(t.x, t.y) < 0.3, `near the middle: ${t.x}, ${t.y}`);
  assert.ok(t.fuerza > 0.5 && t.fuerza < 0.8, `fuerza ${t.fuerza}`);
  assert.ok(t.ms >= 220 && t.ms <= 900);
});

test("a still hand is not a throw: the dart falls, and the person is told why", () => {
  const muestras = mano([0, 1.5, -0.1], [0, 0, 0], 200);
  const dichos: string[] = [];
  const u = muestras[muestras.length - 1];
  assert.equal(tiroDeGesto({ cara, p: [u.x, u.y, u.z], muestras, fin: u.t, mano: false }, (s) => dichos.push(s)), null);
  assert.equal(dichos.length, 1);
});

test("a swing away from the board is not a throw", () => {
  const muestras = mano([0, 1.5, -0.6], [0, 0, 4], 120);
  const u = muestras[muestras.length - 1];
  assert.equal(tiroDeGesto({ cara, p: [u.x, u.y, u.z], muestras, fin: u.t, mano: false }), null);
});

test("the drawn arc starts at the hand and ends on the board after T seconds, under gravity", () => {
  const a = { x: 0.1, y: 1.4, z: -0.3 }, b = { x: 0, y: 1.5, z: -2.4 }, T = 0.45;
  const v = velocidadArco(a, b, T);
  const en = (s: number) => [a.x + v[0] * s, a.y + v[1] * s - 0.5 * G * s * s, a.z + v[2] * s];
  const fin = en(T);
  assert.ok(Math.abs(fin[0] - b.x) < 1e-9 && Math.abs(fin[1] - b.y) < 1e-9 && Math.abs(fin[2] - b.z) < 1e-9);
  assert.ok(en(T / 2)[1] > (a.y + b.y) / 2, "it rises over the straight line (a dart is thrown a little upward)");
});
