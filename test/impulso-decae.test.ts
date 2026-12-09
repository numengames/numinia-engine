// impulso-decae: a push dies out to exactly 0 (both signs, both axes). Before: `v -= v >> 3` left a positive residue of up
// to 7 units for ever (a negative one fell to 0), so a dashed avatar drifted on by a hair and the server disagreed with
// the owner's prediction on every snapshot.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { createSim, spawnAvatar, step, getMotionExtra, ORDER_EMPUJAR } from "../packages/sim/src/index.ts";

const idle = (e: number) => new Int32Array([e, 0, 0, 0]);

test("impulse decay reaches exactly 0 whatever the sign of the push", () => {
  for (const [ax, az] of [[11.25, 0], [-11.25, 0], [0, 11.25], [0, -11.25], [7.3, -4.1], [-0.0004, 0.0004]]) {
    const s = createSim(2, 5); const e = spawnAvatar(s, 0);
    step(s, idle(e), new Int32Array([e, ORDER_EMPUJAR, fx(ax), 0, fx(az), 0]));
    for (let i = 0; i < 200; i++) step(s, idle(e));
    const m = getMotionExtra(s, e);
    assert.equal(m.ix, 0, `ix after a push of (${ax}, ${az})`);
    assert.equal(m.iz, 0, `iz after a push of (${ax}, ${az})`);
  }
});

test("a dashed avatar comes to rest: no drift after the push", () => {
  const s = createSim(2, 5); const e = spawnAvatar(s, 0);
  step(s, idle(e), new Int32Array([e, ORDER_EMPUJAR, fx(11.25), 0, 0, 0]));
  for (let i = 0; i < 120; i++) step(s, idle(e));
  const x = s.tf.cols.x[e];
  for (let i = 0; i < 100; i++) step(s, idle(e));
  assert.equal(s.tf.cols.x[e], x);
});
