// dardos on your real wall, thrown with your arm (a headset in AR): the board (packages/render/src/dardos.ts crearDianaAR)
// hands over the hand's samples at the release, this file reads them with the SAME function as the VR throw
// (features/dardos/suelta.ts leerSuelta) and answers the throw to send — (x, y) in board radii, fuerza 0-1, and how
// long the drawn flight lasts — or null: too slow, backwards, behind the board; the dart then falls from the hand.
// The server still bends and scatters what it gets and decides where the dart lands; nothing is decided here.
import { tx } from "../../packages/feature/src/idioma.ts";
import { duracionVuelo, TOPE_PARED } from "../../features/dardos/lanzamiento.ts";
import type { Tiro } from "../../features/dardos/lanzamiento.ts";
import { leerSuelta } from "../../features/dardos/suelta.ts";
import type { GestoAR, TiroAR } from "../../packages/render/src/dardos.ts";

/** Why a release was not a throw, in words for the person (null = it was a throw, or nothing to say). */
export function avisoSuelta(t: Tiro): string | null {
  if (t.tipo === "tiro") return null;
  if (t.motivo === "lento") return tx("Harder: throw with a quick motion towards the board", "Más fuerte: lanza con un movimiento rápido hacia la diana");
  if (t.motivo === "atras") return tx("Throw it towards the board", "Lánzalo hacia la diana");
  if (t.motivo === "detras") return tx("Step back from the board to throw", "Apártate de la diana para lanzar");
  return null;
}

/** One release on the wall: the throw (or why not, through `avisar`). Pure apart from `avisar`. */
export function tiroDeGesto(g: GestoAR, avisar?: (t: string) => void): TiroAR {
  const t = leerSuelta(g.cara, g.p, g.muestras, g.fin, g.mano, TOPE_PARED).tiro; // off the board up to the wall's own reach
  if (t.tipo !== "tiro") { const a = avisoSuelta(t); if (a) avisar?.(a); return null; }
  return { x: t.x, y: t.y, fuerza: t.fuerza, ms: duracionVuelo(t.distancia, t.velocidad) };
}
