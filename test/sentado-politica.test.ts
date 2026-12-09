// V7 seated mode: the pure maths (lift for a measured head, median measurer, gentle easing).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  acercar, alturaSentado, crearMedidorSentado, CABEZA_MIN_CREIBLE_M, MUESTRAS_SENTADO, OJOS_DE_PIE_M, SENTADO_MAX_M, VELOCIDAD_SENTADO_MS,
} from "../packages/render/src/sentado-politica.ts";

test("alturaSentado: a seated head is lifted to standing eye height, never below 0 or above the cap", () => {
  assert.ok(Math.abs(alturaSentado(1.2) - 0.4) < 1e-9);
  assert.equal(alturaSentado(OJOS_DE_PIE_M), 0, "already standing: no lift");
  assert.equal(alturaSentado(1.9), 0, "taller than the avatar: never lowered");
  assert.equal(alturaSentado(0.6), SENTADO_MAX_M, "a head very low is capped");
});

test("alturaSentado: no floor, NaN or an impossible head means no lift", () => {
  for (const v of [0, 0.1, CABEZA_MIN_CREIBLE_M - 0.01, NaN, Infinity, -1]) assert.equal(alturaSentado(v), 0, String(v));
});

test("medidor: waits for its samples, then gives the lift of the median head", () => {
  const m = crearMedidorSentado();
  for (let i = 0; i < MUESTRAS_SENTADO - 1; i++) { m.anadir(1.2); assert.equal(m.listo(), false); assert.equal(m.objetivo(), 0); }
  m.anadir(1.2);
  assert.equal(m.listo(), true);
  assert.ok(Math.abs(m.objetivo() - 0.4) < 1e-9);
});

test("medidor: a few nods or leans do not move the median; untrusted samples are not counted", () => {
  const m = crearMedidorSentado(9);
  for (const y of [1.2, 1.2, 0.7, 1.2, NaN, 0, 1.9, 1.2, 1.2, 1.2, 1.2]) m.anadir(y); // 0.7 and 1.9 are 2 of the 9 counted: the median stays 1.2
  assert.equal(m.listo(), true);
  assert.ok(Math.abs(m.objetivo() - 0.4) < 1e-9);
});

test("medidor: only the last samples count, and reiniciar forgets them", () => {
  const m = crearMedidorSentado(5);
  for (let i = 0; i < 5; i++) m.anadir(1.0);
  for (let i = 0; i < 5; i++) m.anadir(1.4);
  assert.ok(Math.abs(m.objetivo() - 0.2) < 1e-9, "the old samples left the window");
  m.reiniciar();
  assert.equal(m.listo(), false);
  assert.equal(m.objetivo(), 0);
});

test("medidor: a device with no floor (head near 0) never becomes ready, so it never lifts", () => {
  const m = crearMedidorSentado(5);
  for (let i = 0; i < 100; i++) m.anadir(0.02);
  assert.equal(m.listo(), false);
  assert.equal(m.objetivo(), 0);
});

test("acercar: moves at a fixed speed, lands exactly, ignores a bad dt", () => {
  assert.equal(acercar(0, 0.4, 0.5), VELOCIDAD_SENTADO_MS * 0.5);
  assert.equal(acercar(0.2, 0.4, 1), 0.4, "closer than one step: lands");
  assert.equal(acercar(0.4, 0, 0.1), 0.4 - VELOCIDAD_SENTADO_MS * 0.1, "and comes back down the same way");
  for (const dt of [0, -1, NaN]) assert.equal(acercar(0.1, 0.4, dt), 0.1);
  let v = 0, t = 0;
  while (v !== 0.4 && t < 100) { v = acercar(v, 0.4, 1 / 72); t++; }
  assert.equal(v, 0.4);
  assert.ok(t < 72, `done in under a second at 72 fps (${t} frames)`);
});
