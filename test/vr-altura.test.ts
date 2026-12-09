// J19: «Altura del suelo en VR» (controles.alturaPieVR): a headset whose floor is wrong gets a correction on the session's
// reference space, so eyes and hands move together. The pure helper (clamp, sign, 0 = no transform), the setting as data, and
// the view's behaviour against a fake WebXR (0 = today's path with no extra call; live change; always from the unshifted space).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { ALTURA_PIE_CM, acotarOffsetCm, transformDeOffset } from "../packages/render/src/vr-altura.ts";
import { createVR } from "../packages/render/src/vr.ts";
import { AJUSTES_MOTOR } from "../packages/client/src/ajustes-motor.ts";

test("acotarOffsetCm: whole centimetres inside −60…60; NaN, text that is not a number and non-numbers are 0; never −0", () => {
  assert.equal(acotarOffsetCm(10), 10);
  assert.equal(acotarOffsetCm(10.4), 10);
  assert.equal(acotarOffsetCm(10.5), 11);
  assert.equal(acotarOffsetCm(-10), -10);
  assert.equal(acotarOffsetCm(999), 60);
  assert.equal(acotarOffsetCm(-999), -60);
  assert.equal(acotarOffsetCm(Infinity), 0, "not finite is 0, not the cap");
  assert.equal(acotarOffsetCm(NaN), 0);
  assert.equal(acotarOffsetCm(undefined), 0);
  assert.equal(acotarOffsetCm(null), 0);
  assert.equal(acotarOffsetCm({}), 0);
  assert.equal(acotarOffsetCm(""), 0);
  assert.equal(acotarOffsetCm("abc"), 0);
  assert.equal(acotarOffsetCm("25"), 25, "a saved value that came back as text");
  assert.ok(Object.is(acotarOffsetCm(-0.2), 0), "−0.2 rounds to 0, not to −0");
  assert.deepEqual(ALTURA_PIE_CM, { min: -60, max: 60 });
});

test("transformDeOffset: 0 is no transform; raising the view by m is a position of y = −m (the new origin sits above the old one)", () => {
  assert.equal(transformDeOffset(0), null);
  assert.equal(transformDeOffset(NaN), null);
  assert.equal(transformDeOffset(0.4), null, "rounds to 0");
  assert.deepEqual(transformDeOffset(10), { y: -0.1 });
  assert.deepEqual(transformDeOffset(-25), { y: 0.25 });
  assert.deepEqual(transformDeOffset(500), { y: -0.6 }, "clamped");
  assert.ok(!Object.is(transformDeOffset(10)!.y, -0), "a non-zero value, never −0");
});

test("the setting is data: centimetres, −60…60 in steps of 1, 0 by default, VR only, with both languages", () => {
  const a = AJUSTES_MOTOR.find((x) => x.id === "alturaPieVR") as { grupo: string; tipo: string; min: number; max: number; paso: number; unidad: string; defecto: number; requiere: string[]; nombre: { en: string; es: string }; describe: { en: string; es: string } };
  assert.ok(a, "controles.alturaPieVR exists");
  assert.deepEqual([a.grupo, a.tipo, a.min, a.max, a.paso, a.unidad, a.defecto, a.requiere], ["controles", "numero", ALTURA_PIE_CM.min, ALTURA_PIE_CM.max, 1, "cm", 0, ["xrVr"]]);
  for (const t of [a.nombre, a.describe]) assert.ok(t.en.length > 3 && t.es.length > 3 && t.en !== t.es);
});

// ---- the view against a fake WebXR ----
const ctxFalso: unknown = new Proxy(function () {}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : ctxFalso), apply: () => ctxFalso, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctxFalso }) };
(globalThis as { XRRigidTransform?: unknown }).XRRigidTransform ??= class { position: { x: number; y: number; z: number }; constructor(p: { x?: number; y?: number; z?: number } = {}) { this.position = { x: p.x ?? 0, y: p.y ?? 0, z: p.z ?? 0 }; } };

type Espacio = { nombre: string; desde?: Espacio; y: number };
function montar(opts: { sinOffset?: boolean } = {}) {
  const llamadas: string[] = [];
  const base: Espacio & { getOffsetReferenceSpace?: (t: { position: { y: number } }) => Espacio } = { nombre: "local-floor", y: 0 };
  if (!opts.sinOffset) base.getOffsetReferenceSpace = (t) => { llamadas.push(`offset(${t.position.y})`); return { nombre: "desplazado", desde: base, y: t.position.y }; };
  let custom: Espacio | null = null;
  const sesion = Object.assign(new EventTarget(), { inputSources: [], visibilityState: "visible", frameRate: 100, end: async () => { sesion.dispatchEvent(new Event("end")); } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { xr: { isSessionSupported: async () => true, requestSession: async () => sesion } } });
  const renderer = { xr: {
    enabled: false, setReferenceSpaceType() {}, setFoveation() {}, setFramebufferScaleFactor() {}, getCamera: () => new THREE.Camera(), updateCamera() {},
    setSession: async () => {}, getReferenceSpace: () => custom ?? base,
    setReferenceSpace: (e: Espacio | null) => { llamadas.push(`set(${e ? `${e.nombre}:${e.y}` : "null"})`); custom = e; },
  }, info: {} } as never;
  const manos = { cargar: () => Promise.resolve(), montar() {}, update() {}, raiz: () => new THREE.Group() };
  const vr = createVR({ renderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), manos: manos as never });
  return { vr, llamadas, base, sesion, actual: () => custom };
}

test("offset 0 is exactly today's path: entering and leaving VR ask for no shifted space and set none", async () => {
  const { vr, llamadas, sesion } = montar();
  await vr.enter();
  assert.deepEqual(llamadas, []);
  vr.alturaPieCm = 0;
  assert.deepEqual(llamadas, [], "setting 0 again changes nothing");
  await sesion.end();
  assert.deepEqual(llamadas, [], "and a session that never had a correction has nothing to undo");
});

test("a correction set before entering is applied when the session starts, from the session's own floor", async () => {
  const { vr, llamadas, base, actual } = montar();
  vr.alturaPieCm = 10;
  assert.deepEqual(llamadas, [], "not presenting: only remembered");
  await vr.enter();
  assert.deepEqual(llamadas, ["offset(-0.1)", "set(desplazado:-0.1)"]);
  assert.equal(actual()!.desde, base);
});

test("changing it while presenting moves the view live, always measured from the unshifted floor; back to 0 gives the floor back", async () => {
  const { vr, llamadas, base, actual } = montar();
  await vr.enter();
  vr.alturaPieCm = 10;
  vr.alturaPieCm = 25;
  assert.equal(actual()!.desde, base, "the second shift is not stacked on the first");
  assert.equal(actual()!.y, -0.25);
  vr.alturaPieCm = -15;
  assert.equal(actual()!.y, 0.15);
  vr.alturaPieCm = 0;
  assert.equal(actual(), null, "0 hands the floor back to the session");
  assert.equal(llamadas.at(-1), "set(null)");
  assert.equal(vr.alturaPieCm, 0);
});

test("the same value twice, a value outside the range and a value that is not a number", async () => {
  const { vr, llamadas } = montar();
  await vr.enter();
  vr.alturaPieCm = 10; vr.alturaPieCm = 10;
  assert.equal(llamadas.filter((l) => l.startsWith("offset")).length, 1, "same value: no second space");
  vr.alturaPieCm = 900;
  assert.equal(vr.alturaPieCm, 60);
  vr.alturaPieCm = NaN;
  assert.equal(vr.alturaPieCm, 0, "not a number is 0: the floor is given back");
});

test("a shifted floor does not outlive its session", async () => {
  const { vr, llamadas, sesion, actual } = montar();
  await vr.enter();
  vr.alturaPieCm = 20;
  assert.ok(actual());
  await sesion.end();
  assert.equal(actual(), null);
  assert.equal(llamadas.at(-1), "set(null)");
  assert.equal(vr.alturaPieCm, 20, "the setting itself stays: the next session starts with it");
});

test("a browser with no offset spaces: the setting does nothing and nothing breaks", async () => {
  const { vr, llamadas, actual } = montar({ sinOffset: true });
  await vr.enter();
  assert.doesNotThrow(() => { vr.alturaPieCm = 30; });
  assert.deepEqual(llamadas, []);
  assert.equal(actual(), null);
});
