// MET1: inputs thrown away because a player's queue (MAX_QUEUE = 8) was full are counted — a total over every connection
// since start and a per-second rate — in /metrics (`entradas`) and /metrics.prom (numinia_input_dropped_*). No player is named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { encodeInput } from "../packages/net/src/index.ts";
import { MAX_QUEUE } from "../packages/instance/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { buildMetrics, TasaWindow, TickWindow, ByteWindow } from "../packages/server/src/metrics.ts";

test("TasaWindow: events per second between the oldest and newest sample; empty or flat = 0; a reset never goes negative", () => {
  const w = new TasaWindow(3);
  assert.equal(w.perSecond(), 0);
  w.sample(0, 0);
  assert.equal(w.perSecond(), 0, "one sample says nothing");
  w.sample(1000, 10);
  assert.equal(w.perSecond(), 10);
  w.sample(2000, 10); w.sample(3000, 10); // the 10 events leave the window (size 3)
  assert.equal(w.perSecond(), 0);
  w.sample(4000, 4);
  assert.equal(w.perSecond(), 0, "a total that went down is not a negative rate");
});

test("buildMetrics: `entradas` is zero by default and carries what it is given (rate rounded to 2 decimals)", () => {
  const base = {
    version: "t", uptimeMs: 1000, tick: 1, tickHz: 20, people: 0, capacity: 10, ticks: new TickWindow(), bytes: new ByteWindow(), lagMs: 0,
    mem: { rss: 1, heapUsed: 1 }, lags: new TickWindow(), responses: new TickWindow(), runtime: {} as never, entorno: {} as never,
    counts: { aceptadas: 0, cerradas: 0, rechazadasLlenas: 0 }, bytesTotal: 0, tickSumMs: 0,
  };
  assert.deepEqual(buildMetrics(base).entradas, { descartadas: 0, porSegundo: 0 });
  assert.deepEqual(buildMetrics({ ...base, entradasDescartadas: 12, entradasPorSegundo: 1.234 }).entradas, { descartadas: 12, porSegundo: 1.23 });
});

test("server (real WebSocket): a burst that overflows one queue is counted in /metrics and /metrics.prom, and the total outlives the connection", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, sampleMs: 100, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
  const abre = () => new Promise<WebSocket>((ok, ko) => { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); ws.on("open", () => ok(ws)); ws.on("error", ko); });
  const espera = async (f: () => boolean, ms = 6000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 25)); };
  try {
    assert.deepEqual(srv.metrics().entradas, { descartadas: 0, porSegundo: 0 });
    const a = await abre();
    const n = 40; // far more than MAX_QUEUE inside one tick (50 ms): at most one is applied meanwhile
    for (let i = 1; i <= n; i++) a.send(encodeInput(i, 0, 0));
    await espera(() => srv.metrics().entradas.descartadas > 0 && srv.metrics().entradas.porSegundo > 0);
    const m = srv.metrics();
    assert.ok(m.entradas.descartadas >= 20 && m.entradas.descartadas <= n - MAX_QUEUE, `dropped ${m.entradas.descartadas} of ${n} sent`);
    assert.ok(m.entradas.porSegundo > 0, "the rate sees the burst");
    const prom = await (await fetch(`http://127.0.0.1:${srv.port}/metrics.prom`)).text();
    assert.match(prom, /numinia_input_dropped_total \d+\n/);
    assert.ok(!/numinia_input_dropped_total 0\n/.test(prom));
    assert.match(prom, /numinia_input_dropped_per_second [0-9.e+-]+\n/);
    // the connection leaves: the total stays (it is not the per-connection counter)
    const antes = srv.metrics().entradas.descartadas;
    a.close(1000);
    await espera(() => srv.metrics().conectados === 0);
    assert.equal(srv.metrics().entradas.descartadas, antes);
    // a quiet connection sending at the tick's pace loses nothing
    const b = await abre();
    for (let i = 1; i <= MAX_QUEUE; i++) b.send(encodeInput(i, 0, 0));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(srv.metrics().entradas.descartadas, antes, "MAX_QUEUE inputs fit: nothing is dropped");
    b.close(1000);
  } finally { await srv.close(); }
});
