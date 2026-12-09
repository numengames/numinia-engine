// cadaVisible: a repaint timer that stops waking the page while it is hidden (principle 2). A fake clock and a fake
// visibility drive it: nothing here waits for real time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cadaVisible } from "../packages/client/src/cada-visible.ts";
import type { Temporizadores } from "../packages/client/src/cada-visible.ts";

/** A clock the test moves by hand: intervals fire in time order when `avanzar` passes them. */
function banco() {
  let ahora = 0, sig = 1;
  const vivos = new Map<number, { fn: () => void; ms: number; prox: number }>();
  const temporizadores: Temporizadores = {
    setInterval(fn, ms) { const id = sig++; vivos.set(id, { fn, ms, prox: ahora + ms }); return id; },
    clearInterval(id) { vivos.delete(id as number); },
  };
  const avanzar = (ms: number) => {
    const fin = ahora + ms;
    for (;;) {
      let mejor: { fn: () => void; ms: number; prox: number } | null = null;
      for (const v of vivos.values()) if (v.prox <= fin && (!mejor || v.prox < mejor.prox)) mejor = v;
      if (!mejor) break;
      ahora = mejor.prox; mejor.prox += mejor.ms; mejor.fn();
    }
    ahora = fin;
  };
  let oculto = false, oyente: (() => void) | null = null, quitado = false;
  const visibilidad = {
    visible: () => !oculto,
    alCambiarVisibilidad: (f: () => void) => { oyente = f; return () => { quitado = true; oyente = null; }; },
    poner(h: boolean) { oculto = h; oyente?.(); },
  };
  return { temporizadores, avanzar, vivos, visibilidad, get quitado() { return quitado; } };
}

test("visible: runs every interval, like setInterval", () => {
  const b = banco(); let n = 0;
  const c = cadaVisible(() => { n++; }, 250, { temporizadores: b.temporizadores, ...b.visibilidad });
  b.avanzar(1000);
  assert.equal(n, 4);
  assert.equal(c.programado, true);
});

test("hidden: the timer is cleared (zero wake-ups), not just skipped", () => {
  const b = banco(); let n = 0;
  const c = cadaVisible(() => { n++; }, 250, { temporizadores: b.temporizadores, ...b.visibilidad });
  b.avanzar(500); assert.equal(n, 2);
  b.visibilidad.poner(true);
  assert.equal(b.vivos.size, 0, "no interval left on the clock");
  assert.equal(c.programado, false);
  b.avanzar(60_000); assert.equal(n, 2, "a minute hidden: nothing ran");
});

test("back to visible: ONE immediate run, then the interval again from zero (no catch-up burst, no drift)", () => {
  const b = banco(); const cuando: number[] = []; let t = 0;
  cadaVisible(() => { cuando.push(t); }, 250, { temporizadores: b.temporizadores, ...b.visibilidad });
  b.visibilidad.poner(true);
  t = 10_000; b.avanzar(10_000);
  b.visibilidad.poner(false);
  assert.deepEqual(cuando, [10_000], "exactly one run on return, not 40");
  t = 10_100; b.avanzar(100); assert.deepEqual(cuando, [10_000], "the next tick is a whole interval away");
  t = 10_250; b.avanzar(150); assert.deepEqual(cuando, [10_000, 10_250]);
});

test("starting hidden: nothing is scheduled until the page shows", () => {
  const b = banco(); let n = 0;
  b.visibilidad.poner(true);
  const c = cadaVisible(() => { n++; }, 100, { temporizadores: b.temporizadores, ...b.visibilidad });
  assert.equal(b.vivos.size, 0); b.avanzar(1000); assert.equal(n, 0);
  b.visibilidad.poner(false);
  assert.equal(n, 1); assert.equal(c.programado, true);
});

test("activo(): a tick with nothing to do does nothing; despertar() runs at once when it becomes active", () => {
  const b = banco(); let n = 0, abierto = false;
  const c = cadaVisible(() => { n++; }, 200, { temporizadores: b.temporizadores, activo: () => abierto, ...b.visibilidad });
  b.avanzar(1000); assert.equal(n, 0);
  abierto = true; c.despertar(); assert.equal(n, 1);
  b.avanzar(400); assert.equal(n, 3);
});

test("a tick that finds the page hidden without the event (a missed visibilitychange) stops the timer", () => {
  const b = banco(); let n = 0, oculto = false;
  const c = cadaVisible(() => { n++; }, 100, { temporizadores: b.temporizadores, visible: () => !oculto, alCambiarVisibilidad: () => () => {} });
  b.avanzar(200); assert.equal(n, 2);
  oculto = true; b.avanzar(100);
  assert.equal(n, 2); assert.equal(c.programado, false); assert.equal(b.vivos.size, 0);
});

test("parar(): no more runs, no timer, the listener is removed, and a later visible does not restart it", () => {
  const b = banco(); let n = 0;
  const c = cadaVisible(() => { n++; }, 100, { temporizadores: b.temporizadores, ...b.visibilidad });
  b.avanzar(300); assert.equal(n, 3);
  c.parar();
  assert.equal(b.vivos.size, 0); assert.equal(b.quitado, true);
  c.despertar(); b.avanzar(1000); assert.equal(n, 3);
});

test("without a document (Node) it behaves like setInterval and can be stopped", async () => {
  let n = 0;
  const c = cadaVisible(() => { n++; }, 5);
  await new Promise((r) => setTimeout(r, 40));
  c.parar();
  const visto = n; assert.ok(visto >= 2, `ran ${visto} times`);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(n, visto);
});
