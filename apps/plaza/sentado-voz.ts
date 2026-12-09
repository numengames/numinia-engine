// V7b: what the page SAYS when the person changes seated mode or its height trim (screen readers, the notices stack).
// i18n-ok-file: each sentence is written in both languages here and the `idioma` argument picks one (pure, so it can be tested in Node).
// Pure: no DOM, no clock. menu-ajustes.ts hands the text to `anunciar` only when the value really changed after the first apply.
import type { Idioma } from "../../packages/feature/src/idioma.ts";

const dos = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** The sentence for seated mode turning on or off. */
export function fraseModoSentado(encendido: boolean, idioma: Idioma): string {
  if (idioma === "es") return encendido ? "Modo sentado encendido. Tu vista subirá a la altura de un avatar de pie." : "Modo sentado apagado.";
  return encendido ? "Seated mode on. Your view will rise to a standing avatar's eye height." : "Seated mode off.";
}

/** The sentence for the ± trim (whole centimetres): says the new value and that only the view moves. */
export function fraseAjusteSentado(cm: number, idioma: Idioma): string {
  const n = Math.round(cm);
  if (idioma === "es") return n === 0 ? "Altura sentado: como se mide." : `Altura sentado: ${dos(n)} centímetros.`;
  return n === 0 ? "Seated height: as measured." : `Seated height: ${dos(n)} centimetres.`;
}
