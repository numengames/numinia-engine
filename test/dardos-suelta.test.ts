// One release, read the same in VR and in AR (features/dardos/suelta.ts): a controller at the release itself, a tracked hand at
// the fastest of a few moments before the pinch opened (the opening is seen late, when the hand has slowed down).
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerSuelta, LECTURAS_PELLIZCO } from "../features/dardos/suelta.ts";
import { FIN_PELLIZCO_MS, TOPE_PARED, TOPE_RADIOS } from "../features/dardos/lanzamiento.ts";
import { tiroDeGesto } from "../apps/plaza/dardos-ar-tiro.ts";
import type { Muestra, V3 } from "../features/dardos/lanzamiento.ts";

const cara = { c: [0, 1.5, -2.4] as V3, n: [0, 0, 1] as V3, r: [1, 0, 0] as V3, m: 0.17 };
/** A swing at 4.5 m/s toward the board for `rapido` ms, then the hand nearly stops for `frena` ms (90 Hz samples). */
const swing = (rapido: number, frena: number): Muestra[] => {
  const s: Muestra[] = []; let z = -0.1;
  for (let t = 0; t <= rapido + frena; t += 11) { s.push({ t: 1000 + t, x: 0, y: 1.5, z }); z -= (t < rapido ? 4.5 : 0.2) * 0.011; }
  return s;
};

test("a controller is read at the release: a quick swing that ends at the release is a throw", () => {
  const m = swing(150, 0), u = m[m.length - 1];
  const r = leerSuelta(cara, [u.x, u.y, u.z], m, u.t, false);
  assert.equal(r.tiro.tipo, "tiro");
  assert.equal(r.fin, u.t);
});

test("a hand that slowed down before its pinch opened still throws: the fastest moment before the opening is read", () => {
  const m = swing(150, 120), u = m[m.length - 1]; // the pinch is seen open 120 ms after the swing ended
  const r = leerSuelta(cara, [u.x, u.y, u.z], m, u.t, true);
  assert.equal(r.tiro.tipo, "tiro", "a throw");
  assert.ok(r.fin < u.t - FIN_PELLIZCO_MS && r.fin >= u.t - FIN_PELLIZCO_MS * LECTURAS_PELLIZCO, `read before the opening: ${u.t - r.fin} ms`);
  // the same samples on a controller, read only at the release (the hand already still), drop the dart
  assert.equal(leerSuelta(cara, [u.x, u.y, u.z], m, u.t, false).tiro.tipo, "suelta");
});

test("the AR wall and VR read one release the same; only how far off the board a throw may go differs", () => {
  const m = swing(150, 60), u = m[m.length - 1], p: V3 = [u.x, u.y, u.z];
  const vr = leerSuelta(cara, p, m, u.t, true, TOPE_RADIOS), pared = leerSuelta(cara, p, m, u.t, true, TOPE_PARED);
  assert.equal(vr.tiro.tipo, "tiro"); assert.equal(pared.tiro.tipo, "tiro");
  assert.deepEqual(vr.v, pared.v); assert.equal(vr.gesto.puntos, pared.gesto.puntos);
  const ar = tiroDeGesto({ cara, p, muestras: m, fin: u.t, mano: true });
  assert.ok(ar && pared.tiro.tipo === "tiro" && ar.x === pared.tiro.x && ar.y === pared.tiro.y && ar.fuerza === pared.tiro.fuerza);
});
