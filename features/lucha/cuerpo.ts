// lucha/cuerpo — what the BODY does in a fight (client only, presentation): a fighter who strikes plays an attack move and then
// stands in guard; a person a creature hits flinches and stands in guard. The moves are the house clips (activos/animaciones)
// played through the same `view.movimiento` the movement wheel uses, so everyone within the blow's reach sees them, they end by
// themselves when the person walks or jumps, and a calm guard draws at the idle rate (cold phones). The server decides the
// blow; nothing here touches the simulation. R-1: any feature with a blow may ask `movimientoDeAtaque` / `movimientoDeGolpe`.
import type { MovimientoVista } from "../../packages/feature/src/index.ts";

/** The guard stance, and how long (s) a fighter stays in it after the last blow (then back to standing). */
export const GUARDIA = "espada-guardia", GUARDIA_S = 8;
/** The clips a fight asks for ahead (fetched once the page hears of fighting, so the first blow does not wait for its files). */
export const CLIPS_DE_LUCHA: readonly string[] = ["jab", GUARDIA];
/** A plain blow alternates these two (a one-two), the abilities of the kit each have their own gesture. */
export const GOLPES_BASICOS: readonly string[] = ["jab", "directo"];
export const GESTO_DE_HABILIDAD: Readonly<Record<string, string>> = { "corte-breve": "jab", "incision-semantica": "directo", discontinuidad: "espada-tajo" };
/** The creature's answer to my blow reaches the page in the same tick as the blow: the flinch waits this long (ms) so the swing is seen first. */
export const REACCION_RETRASO_MS = 450;
/** The flinch of a person who is hit. */
export const REACCION = "golpe-pecho";

const mover = (id: string, gesto: string): MovimientoVista => ({ id, clips: [gesto, GUARDIA], modo: "bucle", hastaS: GUARDIA_S, viva: false });
/** The move of a fighter's blow: `nth` = how many plain blows this fighter has thrown (alternates the one-two), `habilidad` = the kit's ability, if it was one. */
export function movimientoDeAtaque(nth: number, habilidad?: string): MovimientoVista {
  const gesto = (habilidad && GESTO_DE_HABILIDAD[habilidad]) || GOLPES_BASICOS[nth % GOLPES_BASICOS.length];
  return mover(`lucha-${gesto}`, gesto);
}
/** The move of a person who is hit. */
export const movimientoDeGolpe = (): MovimientoVista => mover("lucha-encaja", REACCION);
