import { test } from "node:test";
import assert from "node:assert/strict";
import { createPower, checkCost, isMobileClass } from "../packages/render/src/power.ts";
import { nivelDe } from "../packages/render/src/calidad.ts";

const phone = { coarsePointer: true, saveData: false, deviceMemoryGB: 4, dpr: 3 };
const desk = { coarsePointer: false, saveData: false, deviceMemoryGB: 16, dpr: 2 };

// count draws over `ms` of a 120 Hz display loop
function drawsIn(p: ReturnType<typeof createPower>, ms: number, f: { hidden: boolean; active: boolean }) {
  let n = 0;
  for (let t = 0; t < ms; t += 1000 / 120) if (p.shouldDraw(t, f)) n++;
  return n;
}

test("mobile class: 30 fps cap, pixel ratio 1.25; desktop on auto up to 120 fps, ratio 2", () => {
  const p = createPower(phone), d = createPower(desk);
  assert.equal(p.mobile, true);
  assert.equal(p.pixelRatio(), 1.25);
  assert.equal(d.pixelRatio(), 2);
  const n = drawsIn(p, 1000, { hidden: false, active: true });
  assert.ok(n >= 28 && n <= 31, `phone drew ${n} in 1 s`);
  const m = drawsIn(d, 1000, { hidden: false, active: true });
  assert.ok(m >= 118 && m <= 121, `desktop drew ${m} in 1 s`);
});

test("idle draws 10-15 fps on mobile, hidden draws nothing, battery mode is cooler", () => {
  const p = createPower(phone);
  const idle = drawsIn(p, 1000, { hidden: false, active: false });
  assert.ok(idle >= 10 && idle <= 15, `idle drew ${idle}`);
  assert.equal(drawsIn(createPower(phone), 1000, { hidden: true, active: true }), 0);
  const b = createPower(phone, { battery: true });
  assert.equal(b.pixelRatio(), 1);
  assert.ok(drawsIn(b, 1000, { hidden: false, active: true }) <= 25);
});

test("dynamic resolution: sustained slowness lowers it, sustained headroom restores it, never below 0.5", () => {
  const p = createPower(phone);
  let changed = 0;
  // B4: the load is GPU-like (scales with the pixels: 100 ms at full resolution), so each drop really helps
  for (let t = 0; t < 5000; t += 33) if (p.reportCost(100 * p.scale ** 2, 33)) changed++; // 2 windows of 2 s
  assert.ok(changed >= 1 && p.scale < 1, `scale ${p.scale}`);
  for (let t = 0; t < 60000; t += 33) p.reportCost(100 * p.scale ** 2, 33);
  assert.equal(p.scale, 0.5);
  for (let t = 0; t < 60000; t += 33) p.reportCost(2, 33);
  assert.equal(p.scale, 1);
  const q = createPower(phone);
  for (let t = 0; t < 30000; t += 33) q.reportCost(15, 33); // in between: stays put
  assert.equal(q.scale, 1);
});

test("cost gate says how to fix a breach", () => {
  assert.deepEqual(checkCost({ calls: 10, triangles: 1000, cpuMs: 1 }, { calls: 80, triangles: 150000 }), []);
  const bad = checkCost({ calls: 200, triangles: 1e6, cpuMs: 1 }, { calls: 80, triangles: 150000 });
  assert.equal(bad.length, 2);
  assert.match(bad[0], /instance/);
});

// ---- B4: a synthetic series of frames (60 Hz desktop, budget 16.7 ms) ----
// A frame's cost: a number (CPU, does not change with resolution) or a function of the scale (GPU-like: ∝ pixels).
type Cuadro = { cost: number | ((escala: number) => number); dt: number; compila?: boolean; cargando?: boolean };
const gpu = (msAPlena: number) => (s: number) => msAPlena * s * s;
/** Feed a series; returns the scale after each frame, the changes (frame time at which each happened) and the end. */
function correr(p: ReturnType<typeof createPower>, serie: Cuadro[]) {
  let t = 0; const cambios: number[] = [];
  for (const c of serie) {
    p.setCargando(!!c.cargando);
    if (c.compila) p.paron();                       // what the view does when three made a program this frame
    t += c.dt;
    if (p.reportCost(typeof c.cost === "number" ? c.cost : c.cost(p.scale), c.dt)) { cambios.push(t); p.paron(2); } // what applyPixelRatio does
  }
  return { cambios, escala: p.scale };
}
const quieto = (ms: number, cost: Cuadro["cost"] = 2.5, dt = 16.7): Cuadro[] => Array.from({ length: Math.round(ms / dt) }, () => ({ cost, dt }));
/** Steady light frames with a compile stall (300-1700 ms of cost, frame interval clamped at 250 ms like main.ts) every `cada` ms. */
function conPicos(ms: number, cada: number, marcados: boolean, dt = 16.7): Cuadro[] {
  const out: Cuadro[] = []; let t = 0, sig = 1000, k = 0;
  const tam = [300, 900, 1700, 450, 1200];
  while (t < ms) {
    if (t >= sig) { out.push({ cost: tam[k++ % tam.length], dt: 250, compila: marcados }); t += 250; sig += cada; continue; }
    out.push({ cost: 2.5, dt }); t += dt;
  }
  return out;
}

test("B4: isolated compile stalls do not move the resolution (flagged or not)", () => {
  // dt 150 ms = the slow frames R6 saw (SwiftShader; a weak phone): there the old EMA policy changed 5 times, down to 0.5
  for (const marcados of [true, false]) for (const dt of [16.7, 150]) {
    const p = createPower(desk);
    const r = correr(p, conPicos(30000, 2500, marcados, dt)); // 12 stalls of 0.3-1.7 s in 30 s
    assert.equal(r.cambios.length, 0, `marcados=${marcados} dt=${dt}: changed at ${r.cambios}`);
    assert.equal(r.escala, 1);
  }
  // even a burst of 4 stalls in 1.2 s (a room of new materials) is one window: the median ignores it
  const p = createPower(desk);
  const rafaga: Cuadro[] = [...quieto(3000), ...Array.from({ length: 4 }, () => ({ cost: 800, dt: 250 })), ...quieto(1000), ...Array.from({ length: 3 }, () => ({ cost: 600, dt: 250 })), ...quieto(20000)];
  assert.equal(correr(p, rafaga).cambios.length, 0);
});

test("B4: nothing is measured while loading, nor in the 3 s after", () => {
  const p = createPower(desk);
  const carga: Cuadro[] = Array.from({ length: 300 }, () => ({ cost: 40, dt: 50, cargando: true })); // 15 s of heavy loading
  const r = correr(p, [...carga, ...quieto(20000)]);
  assert.equal(r.cambios.length, 0);
  assert.equal(p.scale, 1);
  assert.ok(p.stats.ignorados >= 300);
});

test("B4: sustained load lowers it (with stalls mixed in), changes at least 5 s apart; recovery raises it back", () => {
  const p = createPower(desk);
  const carga = conPicos(20000, 3000, false).map((c) => (c.cost === 2.5 ? { ...c, cost: gpu(22) } : c)); // 22 ms at full res > 70 % of 16.7
  const baja = correr(p, carga);
  assert.ok(baja.cambios.length >= 2, `only ${baja.cambios.length} changes`);
  assert.ok(p.scale < 1);
  for (let i = 1; i < baja.cambios.length; i++) assert.ok(baja.cambios[i] - baja.cambios[i - 1] >= 5000, `changes ${baja.cambios}`);
  assert.ok(baja.cambios[0] >= 4000, "never before 4 s of slowness");
  const sube = correr(p, conPicos(60000, 4000, true)); // back to light frames (with stalls): it climbs back
  assert.equal(p.scale, 1, `stuck at ${p.scale}`);
  assert.ok(sube.cambios.length >= 2);
});

test("B4: a middle load (between 35 % and 70 % of the budget) stays put — the hysteresis band", () => {
  const p = createPower(desk);
  assert.equal(correr(p, quieto(30000, 9)).cambios.length, 0);
  const q = createPower(desk);
  correr(q, quieto(12000, gpu(16))); // drop once or twice
  const bajo = q.scale; assert.ok(bajo < 1);
  assert.equal(correr(q, quieto(30000, gpu(16))).cambios.length, 0, "in the band it neither drops nor climbs");
  assert.equal(q.scale, bajo);
});

test("B4: a load that comes and goes does not make it swing (failed climbs wait longer, a failing level is dropped)", () => {
  const p = createPower(desk);
  let total = 0;
  for (let i = 0; i < 6; i++) { // heavy 10 s / light 20 s, six times (3 min)
    total += correr(p, quieto(10000, gpu(20))).cambios.length;
    total += correr(p, quieto(20000, 2.5)).cambios.length;
  }
  assert.ok(p.stats.techo < 1, `ceiling ${p.stats.techo}`);
  assert.ok(total <= 6, `${total} changes in 3 min (before B4: 7 in 30 s)`);
});

test("B4: when the cost does not fall with the resolution (CPU-bound), it stops lowering after one useless step", () => {
  const p = createPower(desk);
  const r = correr(p, quieto(60000, 14)); // 14 ms of JS whatever the pixels
  assert.equal(r.cambios.length, 1, `changes ${r.cambios}`);
  assert.equal(p.scale, 0.85);
});

test("B4: quality or battery change restarts the measure; ceiling resets with quality", () => {
  const p = createPower(desk);
  correr(p, quieto(3000, 14)); // half-way to a drop
  p.setBattery(false);
  assert.equal(correr(p, quieto(3000, 14)).cambios.length, 0, "the window restarted");
  p.setCalidad("alta");
  assert.equal(p.stats.techo, 1);
});

// QA Simposio 2026-11-11: browsers cap navigator.deviceMemory at 2-4 GB, so memory alone must not make a desktop phone-class
test("a fine pointer is a desktop whatever deviceMemory says; only a coarse pointer is phone-class", () => {
  const base = { saveData: false, dpr: 1 };
  assert.equal(isMobileClass({ ...base, coarsePointer: false, deviceMemoryGB: 2 }), false);
  assert.equal(isMobileClass({ ...base, coarsePointer: false, deviceMemoryGB: 4 }), false);
  assert.equal(isMobileClass({ ...base, coarsePointer: true, deviceMemoryGB: 8 }), true);
  assert.equal(createPower({ ...base, coarsePointer: false, deviceMemoryGB: 2 }).mobile, false);
});

test("quality tier: a desktop reporting 2 GB is still tier A; a phone with 2 GB is D; save-data is D anywhere", () => {
  assert.equal(nivelDe({ mobile: false, deviceMemoryGB: 2 }), "A");
  assert.equal(nivelDe({ mobile: true, deviceMemoryGB: 2 }), "D");
  assert.equal(nivelDe({ mobile: true, deviceMemoryGB: 6 }), "C");
  assert.equal(nivelDe({ mobile: false, saveData: true }), "D");
  assert.equal(nivelDe({ mobile: false, deviceMemoryGB: 2, xr: true }), "B");
});

test("E1: inside an XR session the flat-screen resolution governor does not act (the headset owns the image size)", () => {
  const p = createPower(desk);
  // 20 s of 18 ms draws at 72 Hz, as measured in a Quest 3S stall: on a flat screen this lowers the scale twice
  let cambios = 0;
  for (let t = 0; t < 20000; t += 1000 / 72) if (p.reportCost(18, 1000 / 72, true)) cambios++;
  assert.equal(cambios, 0, "it asked for a resize while presenting");
  assert.equal(p.scale, 1);
  assert.equal(p.stats.cambios, 0);
  assert.ok(p.stats.emaCostMs > 17, "the cost is still reported for the pulse");
});

test("E1: leaving XR starts a clean measure: nothing counted inside carries over, and it settles 3 s first", () => {
  const p = createPower(desk);
  for (let t = 0; t < 20000; t += 1000 / 72) p.reportCost(18, 1000 / 72, true);
  // back on the flat screen with the same heavy cost: no change in the first 3 s + 4 s (settle, then two slow windows)
  let primero = -1;
  for (let t = 0; t < 20000 && primero < 0; t += 1000 / 60) if (p.reportCost(18, 1000 / 60)) primero = t;
  assert.ok(primero >= 7000, `changed ${primero} ms after leaving XR`);
  assert.ok(p.scale < 1, "the flat governor works again outside XR");
});

// ---- QA round 3 (lane B): a cap is an average rate, whatever the display's refresh rate ----
/** Draws per second over `ms` of a display that refreshes at `hz` (callbacks on clean multiples of the period, like a vsync). */
function fpsEn(p: ReturnType<typeof createPower>, hz: number, f: { hidden: boolean; active: boolean }, ms = 10000) {
  let n = 0;
  for (let k = 0; k * (1000 / hz) < ms; k++) if (p.shouldDraw(k * (1000 / hz), f)) n++;
  return (n * 1000) / ms;
}

test("a 60 fps cap draws ~60 fps on 75, 90, 144, 165 and 240 Hz displays (it used to draw 37, 45, 48, 55)", () => {
  for (const hz of [60, 75, 90, 100, 120, 144, 165, 240]) {
    const p = createPower(desk); p.setMaxFps(60);
    const fps = fpsEn(p, hz, { hidden: false, active: true });
    assert.ok(fps >= 59 && fps <= 61, `${hz} Hz display: ${fps} fps under a 60 fps cap`);
  }
});

test("a cap above the display rate gives the display rate; the other caps hold at any refresh rate", () => {
  for (const hz of [50, 59.94]) assert.ok(Math.abs(fpsEn(createPower(desk), hz, { hidden: false, active: true }) - hz) < 1, `${hz} Hz`);
  for (const hz of [60, 75, 144]) {
    const f30 = fpsEn(createPower(phone), hz, { hidden: false, active: true });
    assert.ok(f30 >= 29 && f30 <= 31, `phone on ${hz} Hz: ${f30} fps under a 30 fps cap`);
    const f12 = fpsEn(createPower(phone), hz, { hidden: false, active: false });
    assert.ok(f12 >= 11.5 && f12 <= 12.5, `phone idle on ${hz} Hz: ${f12}`);
    const f30d = fpsEn(createPower(desk), hz, { hidden: false, active: false });
    assert.ok(f30d >= 29 && f30d <= 31, `desktop idle on ${hz} Hz: ${f30d}`);
  }
  for (const hz of [144, 165]) { const p = createPower(desk); p.setMaxFps(120); const f = fpsEn(p, hz, { hidden: false, active: true }); assert.ok(f >= 119 && f <= 121, `120 cap on ${hz} Hz: ${f}`); }
});

test("after a stall the cap does not burst to catch up, and going from idle to active takes the shorter interval at once", () => {
  const p = createPower(desk), f = { hidden: false, active: true }; p.setMaxFps(60);
  for (let t = 0; t < 1000; t += 1000 / 120) p.shouldDraw(t, f);
  // 2 s stall, then 120 Hz callbacks again: at most one draw in the first 20 ms (no catch-up burst)
  let n = 0; for (let t = 3000; t < 3020; t += 1000 / 120) if (p.shouldDraw(t, f)) n++;
  assert.ok(n <= 2, `${n} draws in 20 ms after a stall`);
  const q = createPower(desk); q.setMaxFps(60);
  for (let t = 0; t < 1000; t += 1000 / 120) q.shouldDraw(t, { hidden: false, active: false }); // idle: 30 fps
  let m = 0; for (let t = 1000; t < 1100; t += 1000 / 120) if (q.shouldDraw(t, { hidden: false, active: true })) m++;
  assert.ok(m >= 5, `${m} draws in 100 ms right after becoming active (60 fps = 6)`);
});

test("a desktop on auto draws at the display's rate up to 120 (144 Hz → ~120, 75 Hz → 75); a phone stays at 30", () => {
  for (const [hz, lo, hi] of [[60, 59, 61], [75, 74, 76], [90, 89, 91], [144, 119, 121], [165, 119, 121], [240, 119, 121]]) {
    const f = fpsEn(createPower(desk), hz, { hidden: false, active: true });
    assert.ok(f >= lo && f <= hi, `${hz} Hz on auto: ${f} fps`);
  }
  assert.ok(fpsEn(createPower(phone), 144, { hidden: false, active: true }) <= 31);
});

test("above 60 fps no pixels are given up: dynamic resolution still judges cost against 60 fps on the auto desktop", () => {
  const p = createPower(desk);
  for (let t = 0; t < 60000; t += 1000 / 120) p.reportCost(10, 1000 / 120); // 10 ms: slow for 120 fps, fine for 60
  assert.equal(p.scale, 1, "10 ms a draw keeps full resolution");
  for (let t = 0; t < 60000; t += 1000 / 60) p.reportCost(16, 1000 / 60); // 16 ms: slow for 60 too
  assert.ok(p.scale < 1, "a draw that misses 60 fps still lowers resolution");
});
