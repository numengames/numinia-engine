// sim 5: how the body FEELS: ground acceleration and braking, air control (this file grows with each step of the
// movement work: coyote time, jump buffer, variable jump, the gentler double jump, the dash). Every number is in integer
// ticks and Q16.16 metres per tick; nothing here reads a clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import {
  createSim, spawnAvatar, ORDER_QUIETO, step, getBody, setBody, setSolids, solidsFrom, BTN_JUMP, BTN_RUN, BTN_JUMP_RELEASED, JUMP_CUT_GRAVITY, STEP, RUN_STEP, GROUND_ACCEL, GROUND_BRAKE, AIR_CONTROL, COYOTE_TICKS, JUMP_BUFFER, JUMP_V, TICK_HZ,
  replayFingerprint, referenceRecording, REFERENCE,
} from "../packages/sim/src/index.ts";
import type { SimState } from "../packages/sim/src/index.ts";

const RUN = BTN_RUN;
const one = (): SimState => { const s = createSim(2, 1); spawnAvatar(s, 0); return s; };
/** One tick of avatar 0. */
const tick = (s: SimState, mx: number, mz: number, buttons = 0): void => { step(s, new Int32Array([0, mx, mz, buttons])); };
/** The horizontal speed (m/tick, Q16.16) of avatar 0 along -z (positive = north), read from the body. */
const vzN = (s: SimState): number => 0 - (getBody(s, 0).vz ?? 0);

test("feel: from rest the walk reaches 1.6 m/s in 2 ticks (0.10 s) and the run 6 m/s in 6 ticks (0.30 s), exactly, and keeps it", () => {
  const w = one(), r = one();
  const seen: number[] = [], seenR: number[] = [];
  for (let t = 0; t < 10; t++) { tick(w, 0, -127); seen.push(vzN(w)); tick(r, 0, -127, BTN_RUN); seenR.push(vzN(r)); }
  assert.ok(seen[0] > 0 && seen[0] < seen[1] && seen[1] === STEP, "the first tick ramps up");
  assert.deepEqual(seen.slice(1, 4), [STEP, STEP, STEP], "walk: exactly the pace from the second tick");
  assert.equal(seenR.indexOf(RUN_STEP), 5, "run: the sixth tick is the first at 6 m/s");
  assert.ok(seenR.every((v, i) => i === 0 || v >= seenR[i - 1]), "never slows down while the stick holds");
  assert.equal(seenR[9], RUN_STEP); assert.equal(seen[9], STEP);
  assert.equal(Math.round(fxToFloat(GROUND_ACCEL) * TICK_HZ * TICK_HZ), 20); assert.equal(Math.round(fxToFloat(GROUND_BRAKE) * TICK_HZ * TICK_HZ), 40);
});

test("feel: letting go of the stick stops a run in 3 ticks (0.15 s, 0.3 m) and a walk in 2 ticks (0.10 s), to exactly zero", () => {
  const r = one(); for (let t = 0; t < 10; t++) tick(r, 0, -127, BTN_RUN);
  const z0 = getBody(r, 0).z;
  const v: number[] = [];
  for (let t = 0; t < 5; t++) { tick(r, 0, 0, BTN_RUN); v.push(vzN(r)); }
  assert.deepEqual(v.map((x) => Math.round(fxToFloat(x) * 100) / 100 + 0), [0.2, 0.1, 0, 0, 0]);
  assert.ok(Math.abs(fxToFloat(z0 - getBody(r, 0).z) - 0.3) < 0.001, "a run stops in 0.3 m");
  const w = one(); for (let t = 0; t < 10; t++) tick(w, 0, -127);
  const vw: number[] = []; for (let t = 0; t < 3; t++) { tick(w, 0, 0); vw.push(vzN(w)); }
  assert.equal(vw[1], 0, "a walk is still after 2 ticks"); assert.equal(vw[2], 0);
});

test("feel: turning round brakes first (the stick against the way you go), so a reversal at a run takes 9-10 ticks, not 12", () => {
  const s = one(); for (let t = 0; t < 10; t++) tick(s, 0, -127, BTN_RUN);   // running north
  let ticks = 0;
  while (vzN(s) > -RUN_STEP && ticks < 30) { tick(s, 0, 127, BTN_RUN); ticks++; } // now south at a run
  assert.ok(ticks >= 9 && ticks <= 10, `3 ticks to stop, 6 more to be at 6 m/s the other way (+1 of rounding): ${ticks}`);
  const lento = (GROUND_ACCEL > 0) ? 12 : 0; assert.ok(ticks < lento, "snappier than accelerating alone");
});

test("feel: sideways to the way you go also brakes the part you must lose, and a diagonal start is no faster than straight", () => {
  const s = one(); for (let t = 0; t < 10; t++) tick(s, 0, -127, BTN_RUN);   // north
  for (let t = 0; t < 12; t++) tick(s, 127, 0, BTN_RUN);                       // then east
  const b = getBody(s, 0);
  assert.equal(b.vz, 0, "the north speed is gone, exactly"); assert.equal(b.vx, RUN_STEP);
  const d = one(); for (let t = 0; t < 12; t++) tick(d, 90, -90, BTN_RUN);
  const bd = getBody(d, 0), sp = Math.hypot(fxToFloat(bd.vx!), fxToFloat(bd.vz!)) * TICK_HZ;
  assert.ok(sp <= 6.02 && sp > 4.2, `a diagonal stick of 90,90 is a 4.5-6 m/s push at most, got ${sp}`);
});

test("feel: in the air the body changes speed at AIR_CONTROL (half) of the ground rate, in both directions", () => {
  assert.equal(AIR_CONTROL, fx(0.5));
  const s = one(); for (let t = 0; t < 10; t++) tick(s, 0, -127, BTN_RUN);
  tick(s, 0, -127, BTN_RUN | BTN_JUMP);                       // the jump tick: still the ground's control
  assert.ok(getBody(s, 0).y > 0, "in the air");
  const v0 = vzN(s); tick(s, 0, 0, BTN_RUN);
  assert.equal(v0 - vzN(s), GROUND_BRAKE >> 1, "released in mid-air: 0.05 m/tick lost, not 0.1");
  const a = one(); tick(a, 0, 0, BTN_JUMP); tick(a, 0, -127);
  assert.ok(Math.abs(vzN(a) - (GROUND_ACCEL >> 1)) <= 24, "starting in the air: half the ground's push (within the Q16.16 square root of a slow walk)");
});

test("feel: a wall takes the speed it stops, so you do not slide off it afterwards; a frozen body keeps what it had", () => {
  const s = one(); const b0 = getBody(s, 0); setBody(s, 0, { ...b0, x: 0, z: 0, y: 0 });
  setSolids(s, solidsFrom([["o:muro", { solido: true, bx0: -5, by0: 0, bz0: -3, bx1: 5, by1: 3, bz1: -2 }]]));
  for (let t = 0; t < 40; t++) tick(s, 0, -127, BTN_RUN);
  assert.equal(getBody(s, 0).vz, 0, "straight into the wall: no speed left against it");
  for (let t = 0; t < 3; t++) tick(s, 0, 0, BTN_RUN);
  assert.equal(getBody(s, 0).vz, 0);
  const f = one(); for (let t = 0; t < 10; t++) tick(f, 0, -127);
  const v = getBody(f, 0).vz;
  step(f, new Int32Array([0, 0, 0, 0]), new Int32Array([0, ORDER_QUIETO, 20, 0, 0, 0]));  // ORDER_QUIETO for 20 ticks
  const z = getBody(f, 0).z;
  tick(f, 0, -127);
  assert.equal(getBody(f, 0).z, z, "frozen: it does not move"); assert.equal(getBody(f, 0).vz, v, "and keeps its speed for when it is free");
});

test("feel: the same inputs give the same body, and the reference replay is pinned elsewhere (engine.test.ts)", () => {
  const a = one(), b = one();
  for (let t = 0; t < 200; t++) { const mx = ((t * 37) % 255) - 127, mz = ((t * 91) % 255) - 127, bt = (t % 23 === 0 ? BTN_JUMP : 0) | (t % 5 < 2 ? BTN_RUN : 0); tick(a, mx, mz, bt); tick(b, mx, mz, bt); }
  assert.deepEqual(getBody(a, 0), getBody(b, 0));
  const rec = referenceRecording(REFERENCE.seed, 300, REFERENCE.n);
  assert.equal(replayFingerprint(rec), replayFingerprint(rec));
});

// ---- coyote time and the jump buffer -------------------------------------------------------------------------------------------

/** A 3 m high platform (x −6…6) with the avatar standing on it at x = 5, walking toward the +x edge. Returns the sim and the
 * `go()` that steps one tick walking east (buttons `b`) and says whether the body is off the edge yet. */
function ledge(): { s: SimState; walk: (b?: number) => void; off: () => boolean } {
  const s = one(); setBody(s, 0, { x: fx(5), y: fx(3), z: 0, vy: 0, air: 0, buf: 0 });
  setSolids(s, solidsFrom([["o:plataforma", { solido: true, bx0: -6, by0: 0, bz0: -6, bx1: 6, by1: 3, bz1: 6 }]]));
  tick(s, 0, 0); // settle: standing refills the coyote ticks
  return { s, walk: (b = 0) => tick(s, 127, 0, b), off: () => getBody(s, 0).y < fx(3) };
}

test("coyote: a jump pressed up to COYOTE_TICKS after walking off a ledge is still a ground jump, and the air jump is kept", () => {
  assert.equal(COYOTE_TICKS, 3);
  for (let late = 0; late < COYOTE_TICKS - 1; late++) { // `off()` is true after the first tick in the air, which already spent one of the ticks
    const { s, walk, off } = ledge();
    let n = 0; while (!off() && n++ < 40) walk(RUN);
    assert.ok(off(), "walked off the edge");
    for (let k = 0; k < late; k++) walk(RUN);
    walk(RUN | BTN_JUMP);
    const b = getBody(s, 0);
    assert.ok(b.vy! > 0, `pressed ${late} tick(s) after the edge: rising (vy ${b.vy})`);
    assert.equal(b.air, 0, "a ground jump: the jump in the air is still there");
    walk(RUN | BTN_JUMP);
    assert.equal(getBody(s, 0).air, 1, "and a second press takes it");
  }
});

test("coyote: one tick too late is the jump in the air (it spends it), a jump from the ground empties the coyote ticks, and landing refills them", () => {
  const { s, walk, off } = ledge();
  let n = 0; while (!off() && n++ < 40) walk(RUN);
  for (let k = 0; k < COYOTE_TICKS - 1; k++) walk(RUN);
  walk(RUN | BTN_JUMP);
  assert.equal(getBody(s, 0).air, 1, "too late for the coyote: the jump in the air");
  const g = one(); tick(g, 0, 0, BTN_JUMP);
  assert.equal(getBody(g, 0).cy, 0, "jumping from the ground leaves no coyote");
  tick(g, 0, 0, BTN_JUMP);
  assert.equal(getBody(g, 0).air, 1, "so the second press in the air is the air jump");
  for (let t = 0; t < 40; t++) tick(g, 0, 0);
  assert.equal(getBody(g, 0).cy, COYOTE_TICKS, "back on the ground: refilled");
});

test("jump buffer: a press up to JUMP_BUFFER ticks before landing fires on landing (with the air jump spent); a longer wait does not", () => {
  assert.equal(JUMP_BUFFER, 3);
  /** Jump, spend the air jump, fall until `n` ticks above the floor are left, press, then say if the body jumps again on landing. */
  const wait = (n: number): boolean => {
    const s = one(); tick(s, 0, 0, BTN_JUMP); tick(s, 0, 0, BTN_JUMP);
    const ticksToFloor = (): number => { const t = one(); setBody(t, 0, getBody(s, 0)); let k = 0; while (getBody(t, 0).y > 0 && k < 80) { tick(t, 0, 0); k++; } return k; };
    let guard = 0; while (guard++ < 80 && !(getBody(s, 0).vy! < 0 && ticksToFloor() === n)) tick(s, 0, 0);
    assert.equal(ticksToFloor(), n, "found the tick");
    tick(s, 0, 0, BTN_JUMP);
    for (let k = 0; k < 8; k++) { tick(s, 0, 0); if (getBody(s, 0).vy! > 0) return true; }
    return false;
  };
  assert.equal(wait(2), true, "2 ticks (100 ms) before the floor: jumps on landing");
  assert.equal(wait(3), true, "3 ticks: still inside the buffer");
  assert.equal(wait(7), false, "7 ticks (350 ms) before the floor: forgotten");
});

// ---- variable jump height -----------------------------------------------------------------------------------------------------

/** The apex (m) of a jump from the ground that holds the control for `held` ticks and then lets go (held = Infinity: never). */
function apex(held: number, extra: (t: number) => number = () => 0): number {
  const s = one(); let top = 0;
  for (let t = 0; t < 40; t++) {
    tick(s, 0, 0, (t === 0 ? BTN_JUMP : 0) | (t >= held ? BTN_JUMP_RELEASED : 0) | extra(t));
    top = Math.max(top, getBody(s, 0).y);
  }
  return fxToFloat(top);
}

test("variable jump: held to the top it is the full 1.5 m; a tap is a hop of about 0.5 m; in between is in between", () => {
  assert.equal(JUMP_CUT_GRAVITY, 3);
  const full = apex(Infinity), tap = apex(0), mid = apex(4), mid2 = apex(7);
  assert.ok(full > 1.45 && full <= 1.5, `held: ${full}`);
  assert.ok(tap > 0.35 && tap < 0.6, `tap: ${tap}`);
  assert.ok(tap < mid && mid < mid2 && mid2 < full, `${tap} < ${mid} < ${mid2} < ${full}`);
  assert.equal(apex(Infinity), apex(30), "letting go after the top changes nothing");
});

test("variable jump: only when the page says the control is up — an input without the bit (a bot, an agent, VR) always jumps full height", () => {
  const s = one(); let top = 0;
  for (let t = 0; t < 40; t++) { tick(s, 0, 0, t === 0 ? BTN_JUMP : 0); top = Math.max(top, getBody(s, 0).y); }
  assert.ok(fxToFloat(top) > 1.45, "no bit, no cut");
});

test("variable jump: the air jump can be cut too, and the cut never makes the body fall faster than a fall", () => {
  const full = (() => { const s = one(); let top = 0; for (let t = 0; t < 60; t++) { tick(s, 0, 0, t === 0 || t === 10 ? BTN_JUMP : 0); top = Math.max(top, getBody(s, 0).y); } return fxToFloat(top); })();
  const cut = (() => { const s = one(); let top = 0, minVy = 0; for (let t = 0; t < 60; t++) { tick(s, 0, 0, (t === 0 || t === 10 ? BTN_JUMP : 0) | (t > 10 ? BTN_JUMP_RELEASED : 0)); top = Math.max(top, getBody(s, 0).y); minVy = Math.min(minVy, getBody(s, 0).vy!); } assert.ok(minVy >= -50 * 65536 / 20); return fxToFloat(top); })();
  assert.ok(cut < full, `${cut} < ${full}`);
});

// sim 9 (lane F): a quarter turn at a run. The velocity took 0.45 s to turn (the push only brakes when the stick is behind the body: a turn short of
// 90° used the starting rate, 20 m/s²), so the body faced the key 0.3 s late. Now a turn of more than ~27° uses the braking rate.
test("feel: a quarter turn at a run (stick sideways) has the velocity along the new direction within 0.25 s; a straight run still starts at the gentle rate", () => {
  const s = one(); for (let t = 0; t < 12; t++) tick(s, 0, -127, RUN);
  let t90 = -1;
  for (let t = 1; t <= 12; t++) {
    tick(s, 127, 0, RUN);
    const b = getBody(s, 0), vx = fxToFloat(b.vx ?? 0), vz = fxToFloat(b.vz ?? 0);
    if (t90 < 0 && vx > 0 && Math.abs(vz) < 0.1 * Math.hypot(vx, vz) + 1e-9 + 0.0) t90 = t; // along the new direction (within ~6°)
  }
  assert.ok(t90 > 0 && t90 / TICK_HZ <= 0.25, `along the new direction after ${t90} ticks`);
  // the straight run is unchanged: 6 ticks to 6 m/s (same as the first feel test)
  const r = one(); const seen: number[] = []; for (let t = 0; t < 8; t++) { tick(r, 0, -127, RUN); seen.push(vzN(r)); }
  assert.equal(seen.indexOf(RUN_STEP), 5);
  // a small correction (about 10° off) is still a gentle one
  const c = one(); for (let t = 0; t < 12; t++) tick(c, 0, -127, RUN);
  const antes = vzN(c); tick(c, 22, -127, RUN); // ~10° to the right, same speed wanted
  assert.ok(Math.abs(vzN(c) - antes) < GROUND_ACCEL * 1.01, "a small correction moves the velocity by at most the gentle rate");
});
