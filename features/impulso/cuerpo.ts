// impulso/cuerpo — what the BODY does in a dash (client only, presentation): the house's roll clip (activos/animaciones/rodar)
// played for the length of the push through `view.movimiento`, held by its owner (`sujeto`) so that the speed of the dash does not
// end it at once the way walking ends a gesture. The server decides the dash and the simulation moves the body; nothing here does.
import type { MovimientoVista } from "../../packages/feature/src/index.ts";

/** The clip of the lunge, and how long (s) it is shown: the push covers most of its distance in this time. */
export const CLIP_IMPULSO = "rodar", IMPULSO_VISTO_S = 0.45;
export const movimientoDeImpulso = (): MovimientoVista => ({ id: "impulso", clips: [CLIP_IMPULSO], modo: "una", hastaS: IMPULSO_VISTO_S, viva: true, sujeto: true });
