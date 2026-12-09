// cadaVisible (principle 2, phones stay cool): `setInterval` for a page's repaint timers that stops waking the phone while
// nobody can see the page. Every timer tick on a hidden tab costs a wake-up (battery, heat) and repaints a DOM nobody looks at.
//  - hidden (`document.hidden`): the interval is CLEARED, not just skipped: no wake-ups at all;
//  - back to visible: ONE immediate run (the page may be seconds stale), then the interval starts again from zero: no drift,
//    no burst to catch up the ticks it missed;
//  - `activo()` (e.g. «my panel is open»): while it says no, a tick does nothing (the tick itself still happens: use it for
//    cheap «is it my turn» questions; a timer that is only needed while a panel is open should be started when it opens).
// NOT for timers that keep a network session alive (ping, heartbeat), nor for voice or XR session timers: those must run hidden.
// Pure (no DOM needed): the clock and the visibility are injectable, so the tests drive both (test/cada-visible.test.ts).

export type Temporizadores = { setInterval(fn: () => void, ms: number): unknown; clearInterval(id: unknown): void };
export type OpcionesCadaVisible = {
  /** Is the page visible? Default: `!document.hidden` (true where there is no document). */
  visible?: () => boolean;
  /** Is there anything to do now? Default: always. Asked on every tick and on every return to visible. */
  activo?: () => boolean;
  /** Default: the global `setInterval` / `clearInterval`. */
  temporizadores?: Temporizadores;
  /** Subscribe to visibility changes; returns the unsubscribe. Default: the document's `visibilitychange`. */
  alCambiarVisibilidad?: (fn: () => void) => () => void;
};
export type CadaVisible = {
  /** Stop for good: no more runs, the timer and the listener are gone. */
  parar(): void;
  /** Ask again now (e.g. a panel just opened): if visible and active it runs once and the interval is running. */
  despertar(): void;
  /** Is the interval currently scheduled? (false while hidden or stopped) */
  readonly programado: boolean;
};

const porDefecto: Temporizadores = { setInterval: (fn, ms) => setInterval(fn, ms), clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>) };

export function cadaVisible(fn: () => void, ms: number, o: OpcionesCadaVisible = {}): CadaVisible {
  const visible = o.visible ?? (() => typeof document === "undefined" || !document.hidden);
  const activo = o.activo ?? (() => true);
  const t = o.temporizadores ?? porDefecto;
  const suscribir = o.alCambiarVisibilidad ?? ((f: () => void) => {
    if (typeof document === "undefined" || typeof document.addEventListener !== "function") return () => {}; // Node, or a test's stub of document
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  });
  let id: unknown = null, parado = false;

  const programar = (): void => {
    if (id !== null || parado) return;
    id = t.setInterval(tic, ms);
    const u = id as { unref?: () => void } | null; // Node (tests): a repaint timer never keeps the process alive
    if (u && typeof u === "object" && typeof u.unref === "function") u.unref();
  };
  const pausar = (): void => { if (id !== null) { t.clearInterval(id); id = null; } };
  function tic(): void {
    if (parado) return;
    if (!visible()) { pausar(); return; } // the event may have been missed: never keep ticking hidden
    if (activo()) fn();
  }
  const revisar = (): void => {
    if (parado) return;
    if (!visible()) { pausar(); return; }
    if (id === null) { pausar(); programar(); } // fresh interval: the next tick is a full `ms` away
    if (activo()) fn();
  };
  const quitar = suscribir(() => { if (visible()) { if (id === null) revisar(); } else pausar(); });
  if (visible()) programar();
  return {
    parar() { parado = true; pausar(); quitar(); },
    despertar() { if (id === null) revisar(); else if (visible() && activo()) fn(); },
    get programado() { return id !== null; },
  };
}
