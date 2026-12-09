// One release of a dart thrown with the hand, read the SAME way in VR (apps/plaza/dardos-vr.ts, the plaza's board) and in AR
// (apps/plaza/dardos-ar-tiro.ts, the board on your real wall): the hand's samples → its speed at the release → how close the
// gesture is to a professional's (gesto.ts) → the throw (lanzamiento.ts). Pure; the server still decides where the dart lands.
//
// A pinch opening is seen late, when the hand is already slowing down (Quest 3S, 28-11: 12 of 19 hand releases fell): with a
// tracked hand the speed is read at a few moments before the opening and the fastest is kept. A controller's trigger is
// instant: it is read at the release itself.
import { lanzamiento, velocidadDe, FIN_PELLIZCO_MS, TOPE_RADIOS } from "./lanzamiento.ts";
import type { Cara, Muestra, Tiro, V3 } from "./lanzamiento.ts";
import { valorarGesto, ayudaDe } from "./gesto.ts";
import type { Gesto } from "./gesto.ts";

/** How many moments before a pinch opens are read (FIN_PELLIZCO_MS apart): the fastest one is the release. */
export const LECTURAS_PELLIZCO = 4;

/** What one release was: the throw (or why not), the gesture's score, the hand's speed and the moment it was read at. */
export type Suelta = { tiro: Tiro; gesto: Gesto; v: V3 | null; fin: number };

/**
 * Read one release. `muestras` and `p` in the board's frame (the world's orientation: only differences of the samples are
 * read); `fin` = when the hand let go (ms, the samples' clock); `mano` = a tracked hand (else a controller); `tope` = how far
 * off the board a throw may go, in board radii (TOPE_RADIOS on a plaza board, TOPE_PARED on a wall).
 */
export function leerSuelta(cara: Cara, p: V3, muestras: readonly Muestra[], fin: number, mano: boolean, tope = TOPE_RADIOS): Suelta {
  const fins = mano ? Array.from({ length: LECTURAS_PELLIZCO }, (_, i) => fin - FIN_PELLIZCO_MS * (i + 1)) : [fin];
  let v: V3 | null = null, cuando = fins[0];
  for (const f of fins) { const w = velocidadDe(muestras, f); if (w && (!v || Math.hypot(...w) > Math.hypot(...v))) { v = w; cuando = f; } }
  const gesto = valorarGesto(cara, muestras, cuando);
  return { tiro: lanzamiento(cara, p, v, ayudaDe(gesto.puntos), tope), gesto, v, fin: cuando };
}
