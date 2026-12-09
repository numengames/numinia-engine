// Two tiny DOM helpers the traveller book's files share. Text from the world (quest titles, steps, names) always goes in
// through textContent; the only innerHTML is a fixed house icon from iconos.ts.
import { icono } from "./iconos.ts";
import "./libro-iconos.ts"; // the few icons the book adds to the page's set

/** A new element with a class and (optionally) its text. */
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = "", texto = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};
/** A house icon in its own span, hidden from screen readers (the words next to it carry the meaning). */
export const ic = (nombre: string, px = 16, clase = ""): HTMLSpanElement => {
  const s = el("span", `lb-ic ${clase}`.trim());
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = icono(nombre, px);
  return s;
};
