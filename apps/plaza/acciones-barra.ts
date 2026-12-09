// acciones-barra — which of the features' actions get a chip in the desktop action bar (bottom centre).
// An action that opens a PANEL already has its own button in the top bar, next to Gente, Bolsa, Cámara…: a second «Frases» chip in the
// action bar was the same door twice. The action itself stays registered (its key, the help line, the phone's «…» menu and the agents'
// verb are untouched); only the duplicate chip goes. The bar keeps what happens at once: Saludar, Bailar, Soltar, Impulso…

/** Action ids whose button lives in the top bar (apps/plaza/frases.ts builds it). */
export const ACCIONES_CON_BOTON_ARRIBA: ReadonlySet<string> = new Set(["frases"]);

/** The actions that get a chip in the action bar: all but those with a button of their own in the top bar. */
export function accionesDeLaBarra<A extends { id: string }>(acciones: readonly A[]): A[] {
  return acciones.filter((a) => !ACCIONES_CON_BOTON_ARRIBA.has(a.id));
}
