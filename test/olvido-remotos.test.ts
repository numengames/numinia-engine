// AVA2: a page that stalls (a loaded or throttled device, a long task) must not lose the people it sees. The client forgets a
// remote that no snapshot has listed for FORGET_TICKS; that must be judged by the snapshots it RECEIVED, not by the wall clock
// alone: during a stall the snapshots wait unread in the socket, and the clock-only rule dropped every remote (capsule and
// VRM) after 2 s of stall, to bring them back a moment later.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession, FORGET_TICKS } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";

/** Two joined pages on a server whose clock we move by hand. */
function mundo() {
  const reloj = { ms: 1000 };
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, reloj: () => reloj.ms, log: () => {} });
  const gente = Array.from({ length: 2 }, () => {
    const [s, c] = loopbackPair(); inst.connect(s); const p = new ClientSession(c);
    return { p, e: -1, s, c };
  });
  const rondas = (k: number) => { for (let i = 0; i < k; i++) { reloj.ms += 50; for (const g of gente) g.s.flush(); inst.tick(); for (const g of gente) g.c.flush(); } };
  rondas(4); for (const g of gente) g.e = g.p.entity;
  return { inst, gente, rondas };
}

test("a stall of the page (no snapshot read for longer than FORGET_TICKS) does not make a remote vanish", () => {
  const { gente: [yo, otro], rondas } = mundo();
  rondas(10);
  const visto = (ms: number) => yo.p.remotePositions(performance.now() + ms).some((r) => r.id === otro.e);
  assert.ok(visto(0), "seen while snapshots flow");
  const largo = (FORGET_TICKS / TICK_HZ) * 1000 * 3; // three times the forget window, in ms
  assert.ok(visto(largo), "the page stalled for 3 × the window: nothing newer was read, so nothing says the other left");
});

test("a remote the snapshots stopped listing is still forgotten after FORGET_TICKS", () => {
  const { inst, gente: [yo, otro], rondas } = mundo();
  rondas(10);
  const visto = (ms: number) => yo.p.remotePositions(performance.now() + ms).some((r) => r.id === otro.e);
  assert.ok(visto(0));
  inst.disconnect(otro.e);
  rondas(10); // snapshots keep arriving, now without the other
  const ventana = (FORGET_TICKS / TICK_HZ) * 1000;
  assert.ok(visto(0), "just left: inside the grace window it is still drawn");
  assert.ok(!visto(ventana * 2), "past the window, with newer snapshots that do not list it: forgotten");
});
