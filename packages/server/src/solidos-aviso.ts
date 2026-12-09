// solidos-aviso (SOL1): the simulation honours at most SOLIDS_MAX solid things (the first ones in key order); a world with more has
// walls people walk through, and nothing said so. This is the server's voice about it: ONE log line when the number of lost solids
// changes (rate-limited, so a builder dragging things does not fill the log), and the same text for any other caller. Pure bookkeeping.
import { SOLIDS_MAX } from "../../sim/src/index.ts";

/** The sentence every surface says (log, notices): how many, what it means, how to fix it. */
export function textoSolidosPerdidos(perdidos: number, tope: number = SOLIDS_MAX): string {
  return `${perdidos} solid things are beyond the ${tope} the simulation honours; people walk through them. Remove solids or mark decorations \`colision: ninguna\`.`;
}

/** A callback to feed with the current number of lost solids (every tick is fine: it costs one compare). It logs when the number
 * changed since the last line and at least `cadaMs` passed since that line (a change inside the window is told when it ends).
 * Going back to 0 after a warning says so once. Starting at 0 says nothing. */
export function crearAvisoSolidos(log: (linea: string) => void, o: { ahora?: () => number; cadaMs?: number; tope?: number } = {}): (perdidos: number) => void {
  const ahora = o.ahora ?? (() => performance.now()), cadaMs = o.cadaMs ?? 10_000, tope = o.tope ?? SOLIDS_MAX;
  let dicho = 0, cuando = -Infinity;
  return (perdidos) => {
    if (perdidos === dicho) return;
    const t = ahora();
    if (t - cuando < cadaMs) return;
    log(perdidos > 0 ? `[solidos] ${textoSolidosPerdidos(perdidos, tope)}` : `[solidos] every solid thing is inside the ${tope} the simulation honours again.`);
    dicho = perdidos; cuando = t;
  };
}
