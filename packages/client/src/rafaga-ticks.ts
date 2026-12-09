// rafaga-ticks (E2E3): how many 20 Hz client ticks the page may run in one display frame, counted on the WALL clock.
//
// Why: the page runs its ticks from the display loop, `acc += min(250, now - last)`, where `now` is the frame's own timestamp. After
// the page's main thread stalls for ~0.5 s (software drawing under load, a phone's garbage collection, a background tab coming back)
// the browser delivers two frame callbacks a few ms apart whose timestamps are 250+ ms apart: each is clamped to 250 ms on its own,
// so 10 inputs (0.5 s of walking) went out in 4 ms. The server keeps at most `MAX_QUEUE` (8) inputs per player and applies ONE per
// tick: the two oldest were dropped, the avatar really walked 0.2 m less than the page had predicted, and the next snapshot showed
// it as a «correction» (measured: 6 of 13 Chromium e2e runs on a loaded PC, each correction = 0.1 m x the inputs lost).
//
// This is a token bucket on the wall clock: it refills 1 tick per `tickMs`, holds at most `RAFAGA_MAX_TICKS`, and a tick is only run
// when a token is there. A tick without a token is skipped like time beyond the 250 ms clamp already was (the sim time that passed
// during a stall is lost, not replayed in a burst). In steady state the bucket is full and costs nothing.

/** The most ticks the page ever sends back to back. Always at least 2 below the server's input queue (`MAX_QUEUE`, instance): test/rafaga-ticks.test.ts. */
export const RAFAGA_MAX_TICKS = 5;

export interface RafagaTicks {
  /** Add the tokens that the wall clock earned since the last call (`ahora` in ms, any monotonic clock). */
  rellenar(ahora: number): void;
  /** Take one token: true = run the tick, false = skip it. */
  tomar(): boolean;
  /** Tokens now (tests, diagnostics). */
  readonly fichas: number;
}

export function crearRafagaTicks(tickMs: number, ahora: number, max = RAFAGA_MAX_TICKS): RafagaTicks {
  let fichas = max, ultimo = ahora;
  return {
    rellenar(t: number): void { if (t > ultimo) { fichas = Math.min(max, fichas + (t - ultimo) / tickMs); ultimo = t; } },
    tomar(): boolean { if (fichas < 1) return false; fichas -= 1; return true; },
    get fichas(): number { return fichas; },
  };
}
