// What the book's sections share: the two-column frame inside the `cuerpo` they are given (a list on the left, a paper page on the right),
// small DOM builders (text always goes in as text: names of things come from the world and are never trusted as HTML) and the icon helper.
import { icono } from "./iconos.ts";
import { ponerFuentesLibro } from "./fuentes.ts";
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css and foto.css)
import "./libro-secciones.css";

export type Id = "saber" | "mapa" | "codice";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", texto?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (texto !== undefined) e.textContent = texto;
  return e;
}
/** A house icon as an element (aria-hidden: the words next to it carry the meaning). */
export function ic(nombre: string, px = 16): HTMLElement {
  const s = el("span", "lb-ic");
  s.innerHTML = icono(nombre, px); // the icon set's own markup, nothing from the world
  return s;
}
/** The small caps line above a block. */
export const etiqueta = (texto: string, cls = ""): HTMLElement => el("span", `lb-etiqueta ${cls}`.trim(), texto);
/** The rule under a page title: two fading lines and the hexagon of three nodes between them (drawn by libro.css; nothing to read). */
export const filete = (): HTMLElement => { const f = el("div", "lb-filete"); f.setAttribute("aria-hidden", "true"); return f; };

/** Build the frame: `cuerpo` is emptied and gets `raiz` > (`izq`, `pag`). Classes are `lb-<id>-cuerpo / -izq / -pag`. */
export function armazon(cuerpo: HTMLElement, id: Id): { raiz: HTMLElement; izq: HTMLElement; pag: HTMLElement } {
  ponerFuentesLibro(cuerpo.ownerDocument);
  cuerpo.replaceChildren();
  const raiz = el("div", `lb-cuerpo lb-${id}-cuerpo`);
  const izq = el("aside", `lb-izq lb-${id}-izq`);
  const pag = el("section", `lb-pag lb-${id}-pag`);
  raiz.append(izq, pag);
  cuerpo.append(raiz);
  return { raiz, izq, pag };
}
/** A row of a left list: icon, name and a small line under it, an optional tag on the right. */
export function fila(o: { icono: string; nombre: string; sub?: string; marca?: HTMLElement | string; actual: boolean; datos?: Record<string, string> }): HTMLButtonElement {
  const b = el("button", "lb-fila");
  b.type = "button";
  b.setAttribute("aria-current", String(o.actual));
  for (const [k, v] of Object.entries(o.datos ?? {})) b.dataset[k] = v;
  const t = el("span", "lb-fila-t");
  t.append(el("span", "lb-fila-n", o.nombre));
  if (o.sub) t.append(el("small", "", o.sub));
  b.append(ic(o.icono, 18), t);
  if (o.marca) b.append(typeof o.marca === "string" ? el("span", "lb-tecla", o.marca) : o.marca);
  return b;
}
