// E2E3: the page's tick burst after a stall never exceeds what the server's input queue holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearRafagaTicks, RAFAGA_MAX_TICKS } from "../packages/client/src/rafaga-ticks.ts";
import { MAX_QUEUE } from "../packages/instance/src/index.ts";

const TICK_MS = 50;

test("the burst is always at least 2 below the server's input queue (one input per tick is applied, the rest wait)", () => {
  assert.ok(RAFAGA_MAX_TICKS + 2 <= MAX_QUEUE, `burst ${RAFAGA_MAX_TICKS} vs queue ${MAX_QUEUE}`);
});

test("steady state: one tick per tick-length of wall time, never refused", () => {
  const r = crearRafagaTicks(TICK_MS, 0);
  let ran = 0, refused = 0;
  for (let t = 0; t <= 10_000; t += 50) { r.rellenar(t); if (r.tomar()) ran++; else refused++; }
  assert.equal(refused, 0);
  assert.equal(ran, 201);
});

test("a long stall: two frame callbacks a few ms apart run at most RAFAGA_MAX_TICKS ticks together, not the 10 the 250 ms clamp allows twice", () => {
  const r = crearRafagaTicks(TICK_MS, 0);
  for (let t = 50; t <= 1000; t += 50) { r.rellenar(t); r.tomar(); } // smooth until 1 s
  // main thread stalled 550 ms; the browser then delivers two callbacks 4 ms apart, each with a 250+ ms timestamp step
  let ran = 0;
  for (const wall of [1550, 1554]) {
    r.rellenar(wall);
    for (let acc = 250; acc >= TICK_MS; acc -= TICK_MS) if (r.tomar()) ran++; // what main.ts's `while (acc >= TICK_MS)` offers
  }
  assert.ok(ran <= RAFAGA_MAX_TICKS, `ran ${ran}`);
  assert.equal(ran, RAFAGA_MAX_TICKS);
});

test("after a burst the bucket refills at the tick rate, and holds no more than the cap however long the pause", () => {
  const r = crearRafagaTicks(TICK_MS, 0);
  for (let i = 0; i < RAFAGA_MAX_TICKS; i++) assert.ok(r.tomar());
  assert.equal(r.tomar(), false);
  r.rellenar(100); // two ticks of wall time
  assert.ok(r.tomar() && r.tomar());
  assert.equal(r.tomar(), false);
  r.rellenar(1_000_000);
  assert.equal(r.fichas, RAFAGA_MAX_TICKS);
});

test("a clock that does not move forward earns nothing (and never goes negative)", () => {
  const r = crearRafagaTicks(TICK_MS, 500);
  while (r.tomar()) { /* empty it */ }
  r.rellenar(400); r.rellenar(500);
  assert.equal(r.tomar(), false);
});
