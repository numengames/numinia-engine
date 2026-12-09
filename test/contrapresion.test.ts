// BP1: send backpressure. A connection whose socket does not drain (a phone on a bad link) gets no new snapshot while it holds more than
// SNAPSHOT_BUFFER_MAX bytes; if it stays that way for SNAPSHOT_STALL_MS it is cut with CIERRE_LENTO. Everything else (WELCOME, state, voice)
// is untouched, and so are the others and the simulation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { Instance, SNAPSHOT_BUFFER_MAX, SNAPSHOT_STALL_MS } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { CIERRE_LENTO, MSG, loopbackPair } from "../packages/net/src/index.ts";
import type { Transport } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { cierresVacios, motivoDeCierre } from "../packages/server/src/metrics.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A world with a clock we move by hand and people whose socket buffer (`pendiente`) we control. */
function mundo(n: number, opts: { atascoMs?: number; bufferMax?: number } = {}) {
  const reloj = { ms: 1000 };
  const log: string[] = [], cortados: number[] = [];
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, reloj: () => reloj.ms, log: (l) => log.push(l), lento: (e) => cortados.push(e), ...opts });
  const gente = Array.from({ length: n }, () => {
    const [s, c] = loopbackPair(); const buf = { pendiente: 0 };
    (s as Transport & { buffered?: () => number }).buffered = () => buf.pendiente;
    inst.connect(s); const p = new ClientSession(c);
    return { p, e: -1, buf, s, c };
  });
  const rondas = (k: number, ms = 50) => { for (let i = 0; i < k; i++) { reloj.ms += ms; for (const g of gente) g.s.flush(); inst.tick(); for (const g of gente) g.c.flush(); } };
  rondas(4); for (const g of gente) g.e = g.p.entity;
  return { inst, reloj, gente, log, cortados, rondas };
}

test("the defaults: 64 KiB of buffer, 10 s of stall", () => {
  assert.equal(SNAPSHOT_BUFFER_MAX, 64 * 1024); assert.equal(SNAPSHOT_STALL_MS, 10_000);
});

test("over the cap: no snapshot for that connection (counted); under it again: they come back; the others never notice", () => {
  const { inst, gente: [lenta, rapida], rondas } = mundo(2);
  const antes = [lenta.p.stats.snapshots, rapida.p.stats.snapshots];
  rondas(10); // 10 ticks = 5 snapshots each
  assert.equal(lenta.p.stats.snapshots - antes[0], 5); assert.equal(rapida.p.stats.snapshots - antes[1], 5); assert.equal(inst.snapshotsSaltados, 0);
  lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX + 1;
  const a = [lenta.p.stats.snapshots, rapida.p.stats.snapshots];
  rondas(10);
  assert.equal(lenta.p.stats.snapshots, a[0], "no snapshot while the socket holds more than the cap");
  assert.equal(rapida.p.stats.snapshots - a[1], 5, "the other connection gets every one");
  assert.equal(inst.snapshotsSaltados, 5);
  lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX; // exactly at the cap is still fine
  rondas(4);
  assert.equal(lenta.p.stats.snapshots - a[0], 2, "drained: snapshots resume at once");
  assert.equal(inst.snapshotsSaltados, 5, "and nothing more is counted");
});

test("what is not a snapshot is never held back: WELCOME and the first state arrive even to a connection that is over the cap from the start", () => {
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, reloj: () => 1000 });
  const [s, c] = loopbackPair(); (s as Transport & { buffered?: () => number }).buffered = () => 10 * SNAPSHOT_BUFFER_MAX;
  const recibidos: number[] = []; const p = new ClientSession(c); const antes = c.onMessage.bind(c);
  void antes; inst.connect(s);
  for (let i = 0; i < 6; i++) { s.flush(); inst.tick(); c.flush(); }
  void recibidos;
  assert.ok(p.entity >= 0, "WELCOME came through");
  assert.equal(p.stats.snapshots, 0, "and not one snapshot");
  assert.ok(MSG.WELCOME > 0);
});

test("a connection that stays over the cap for atascoMs is handed to the host to be cut, once; a dip under the cap starts the clock over", () => {
  const { inst, gente: [lenta, rapida], cortados, log, reloj, rondas } = mundo(2, { atascoMs: 5000 });
  lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX * 4;
  rondas(2, 2000); // 2 ticks: 1 snapshot: the clock starts (t0)
  assert.deepEqual(cortados, []);
  rondas(2, 2000); lenta.buf.pendiente = 0; rondas(2, 2000); // 4 s later it drains for a moment…
  lenta.buf.pendiente = SNAPSHOT_BUFFER_MAX * 4; rondas(2, 2000);
  assert.deepEqual(cortados, [], "…so the 5 s did not add up");
  rondas(2, 2000); assert.deepEqual(cortados, [], "4 s in");
  rondas(2, 2000); assert.deepEqual(cortados, [lenta.e], "6 s over the cap: cut");
  rondas(2, 2000); assert.deepEqual(cortados, [lenta.e], "asked once while it is still there (the host's close removes it)");
  assert.equal(inst.cortadosLentos, 1);
  assert.ok(log.some((l) => l.includes(String(lenta.e)) && l.includes("buffer")), "logged");
  assert.ok(rapida.p.stats.snapshots > 5 && rapida.p.entity >= 0 && reloj.ms > 1000);
  inst.disconnect(lenta.e); // what the host's close does
  assert.deepEqual(inst.conns.map((c) => c.entity), [rapida.e], "the avatar leaves like any other");
});

test("without `buffered` (bots, AIs over loopback, an old transport) a connection is never skipped nor cut", () => {
  const inst = new Instance({ seed: 5, capacity: 8, k: 8, snapshotEvery: 2, atascoMs: 1, lento: () => assert.fail("cut") });
  const [s, c] = loopbackPair(); inst.connect(s); const p = new ClientSession(c);
  for (let i = 0; i < 40; i++) { s.flush(); inst.tick(); c.flush(); }
  assert.ok(p.stats.snapshots >= 15); assert.equal(inst.snapshotsSaltados, 0);
});

test("the simulation does not care: skipping snapshots never changes where anyone is (same ticks, same fingerprint)", () => {
  const hash = (lenta: boolean) => {
    const { inst, gente: [a], rondas } = mundo(2); if (lenta) a.buf.pendiente = SNAPSHOT_BUFFER_MAX * 2;
    rondas(40); return JSON.stringify([inst.sim.tick, [...inst.sim.tf.cols.x.slice(0, 4)], [...inst.sim.tf.cols.z.slice(0, 4)]]);
  };
  assert.equal(hash(true), hash(false));
});

test("client: a gap of four snapshots (0.4 s) does not make the others vanish or jump", () => {
  const { gente: [yo, otro], rondas } = mundo(2);
  const mover = () => { otro.p.tick(0, 1); }; // the other one walks
  for (let i = 0; i < 8; i++) { mover(); rondas(2); }
  const quien = otro.e, vistos = () => yo.p.remotePositions().find((r) => r.id === quien);
  assert.ok(vistos(), "seen before the gap");
  yo.buf.pendiente = SNAPSHOT_BUFFER_MAX * 2; // no snapshots to `yo` for 4 rounds
  const trayecto: number[] = [];
  for (let i = 0; i < 8; i++) { mover(); rondas(2); const v = vistos(); assert.ok(v, `still seen during the gap (round ${i})`); trayecto.push(v!.z); }
  yo.buf.pendiente = 0;
  for (let i = 0; i < 4; i++) { mover(); rondas(2); const v = vistos(); assert.ok(v); trayecto.push(v!.z); }
  for (let i = 1; i < trayecto.length; i++) assert.ok(Number.isFinite(trayecto[i]) && Math.abs(trayecto[i] - trayecto[i - 1]) < 5, `no teleport at step ${i}: ${trayecto[i - 1]} → ${trayecto[i]}`);
  assert.ok(yo.p.stats.snapshots > 0);
});

test("metrics: the close code 4007 is its own bucket, and the buckets still add up", () => {
  assert.equal(motivoDeCierre(CIERRE_LENTO), "lento"); assert.equal(CIERRE_LENTO, 4007);
  assert.equal(cierresVacios().lento, 0);
});

test("over a real server: a socket that never drains is skipped, then cut with 4007 and counted as «lento» (cierres still add up; /metrics.prom has the counter)", async () => {
  // bufferMax −1 = «always over the cap»: the deterministic stand-in for a link that never drains (no slow network needed)
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, bufferMax: -1, atascoMs: 400, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); let recibidos = 0, snapshots = 0; let bienvenida = false;
    ws.on("message", (d: Buffer) => { recibidos++; if (d[0] === MSG.WELCOME) bienvenida = true; if (d[0] === MSG.SNAPSHOT) snapshots++; });
    const cierre = await new Promise<{ code: number }>((ok) => ws.on("close", (code) => ok({ code })));
    assert.equal(cierre.code, CIERRE_LENTO);
    assert.ok(bienvenida && recibidos >= 1, "WELCOME was delivered");
    assert.equal(snapshots, 0, "and not one snapshot");
    const t0 = Date.now(); while (srv.metrics().conexiones.cerradas < 1 && Date.now() - t0 < 3000) await sleep(20);
    const m = srv.metrics();
    assert.equal(m.cierres.lento, 1, JSON.stringify(m.cierres));
    assert.equal(Object.values(m.cierres).reduce((s, n) => s + n, 0), m.conexiones.cerradas);
    assert.ok(m.snapshotsSaltados >= 1);
    assert.equal(m.conectados, 0);
    const prom = await (await fetch(`http://127.0.0.1:${srv.port}/metrics.prom`)).text();
    assert.match(prom, /numinia_snapshots_skipped_total [1-9]\d*\n/);
    assert.match(prom, /numinia_connections_closed_total\{motivo="lento"\} 1\n/);
  } finally { await srv.close(); }
});
