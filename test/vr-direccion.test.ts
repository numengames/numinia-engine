import { test } from "node:test";
import assert from "node:assert/strict";
import { aplanar, empujeEnMundo, rumboDeYaw, rumboVR } from "../packages/render/src/vr-direccion.ts";

const casi = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} vs ${b}`));

test("stick forward follows the heading at yaw 0, 90, 180 and -90", () => {
  casi(empujeEnMundo(0, -1, rumboDeYaw(0)), [0, -1]);
  casi(empujeEnMundo(0, -1, rumboDeYaw(Math.PI / 2)), [-1, 0]);
  casi(empujeEnMundo(0, -1, rumboDeYaw(Math.PI)), [0, 1]);
  casi(empujeEnMundo(0, -1, rumboDeYaw(-Math.PI / 2)), [1, 0]);
});

test("stick right goes to the right of the heading", () => {
  casi(empujeEnMundo(1, 0, rumboDeYaw(0)), [1, 0]); // facing -Z: right is +X
  casi(empujeEnMundo(1, 0, rumboDeYaw(Math.PI / 2)), [0, -1]);
});

test("mirada is the shipped arithmetic, byte for byte", () => {
  for (const [lx, ly, fx, fz] of [[0.3, -0.8, 0.6, -0.8], [-1, 0, 1, 0], [0.5, 0.5, 0, 1]] as const) {
    assert.deepEqual(empujeEnMundo(lx, ly, [fx, fz]), [fx * -ly + -fz * lx, fz * -ly + fx * lx]);
  }
});

test("each mode takes its own heading", () => {
  const mirada = [1, 0] as const, mando = [0, 1] as const, cuerpo = [-1, 0] as const;
  assert.deepEqual(rumboVR("mirada", mirada, mando, cuerpo), [1, 0]);
  assert.deepEqual(rumboVR("mando", mirada, mando, cuerpo), [0, 1]);
  assert.deepEqual(rumboVR("cuerpo", mirada, mando, cuerpo), [-1, 0]);
});

test("a missing controller pose falls back to the head, then the rig, then -Z", () => {
  assert.deepEqual(rumboVR("mando", [1, 0], null, [-1, 0]), [1, 0]);
  assert.deepEqual(rumboVR("mando", null, null, [-1, 0]), [-1, 0]);
  assert.deepEqual(rumboVR("mando", null, null, null), [0, -1]);
  assert.deepEqual(rumboVR("cuerpo", [1, 0], null, null), [1, 0]);
});

test("aplanar: a controller pointing at the ceiling has no floor heading", () => {
  assert.equal(aplanar(0, 0), null);
  assert.equal(aplanar(0.1, 0.1, 0.2), null);
  casi(aplanar(3, 4)!, [0.6, 0.8]);
  assert.equal(aplanar(Number.NaN, 1), null);
});
