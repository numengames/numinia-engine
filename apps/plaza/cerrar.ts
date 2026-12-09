// ONE close control for every panel, card and dialog of the page, the same everywhere: an X (since 2026-12-05; it was
// X + «Close» + an «Esc» key cap). The word «Close» stays as its accessible name and its tooltip, so screen readers and
// agents still read «Close». Escape is taken for granted, and a panel's own letter still works (it stays in aria-keyshortcuts).
// On a keyboard device the markup also carries a small «Esc» key cap, hidden everywhere (cerrar.css) except in the header
// of a house panel (marco-casa.ts, `.mc-cab`), which reads «Esc [X]» on the right (marco-casa.css). One markup, one pattern.
//
//   pintarCerrar(boton, { tecla? })   paints an existing <button> (its classes and listeners stay) as THE close control
//   botonCerrar(doc?, tecla?)         a new <button type=button class="cerrar cierre"> already painted
//   hayAlgoAbierto(fuera?)            some closable thing is on screen (an open <dialog>, a visible close control, the
//                                     conversation's «Goodbye», an open menu): Escape belongs to it, not to build mode
import { icono } from "./iconos.ts";
import { perfil } from "./perfil-aparato.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // a phone names no key
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

void import("./cerrar-estilo.ts").catch(() => null); // the look (cerrar.css) is a side chunk; under node there is no CSS and it does not matter

export const rotuloCerrar = (): string => tx("Close", "Cerrar");

/** Paints `b` as the house close control. Safe on the tests' fake elements (they keep a plain text label). */
export function pintarCerrar<B extends HTMLElement>(b: B, o: { tecla?: string | (() => string) } = {}): B {
  const pintar = (): void => {
    const t = rotuloCerrar(), k = typeof o.tecla === "function" ? o.tecla() : o.tecla, teclas = k ? `${k} Escape` : "Escape";
    try {
      b.classList.add("cierre");
      let movil = false;
      try { movil = esMovil(perfil().clase); } catch { /* no device profile (tests) */ }
      // our own fixed SVG, no outside text; the Esc cap shows only in a house panel's header (cerrar.css, marco-casa.css)
      b.innerHTML = `${icono("x", 18)}${movil ? "" : "<kbd class=\"cierre-tecla\" aria-hidden=\"true\">Esc</kbd>"}`;
      b.setAttribute("aria-label", t);
      b.setAttribute("aria-keyshortcuts", teclas);
      b.title = t;
    } catch { b.textContent = t; }
  };
  alCambiarIdioma(pintar); // runs now too
  return b;
}

export function botonCerrar(doc: Document = document, tecla?: string): HTMLButtonElement {
  const b = doc.createElement("button"); b.type = "button"; b.className = "cerrar";
  return pintarCerrar(b, { tecla });
}

/** Something closable is on screen outside `fuera` (e.g. the builder's own panel): an open dialog, a visible close
 * control, the conversation's «Goodbye», an open menu. Escape closes that first; only with nothing open does it reach
 * the mode below (build mode leaves). */
export function hayAlgoAbierto(fuera?: Element | null, doc: Document = document): boolean {
  let lista: Element[] = [];
  try { lista = [...doc.querySelectorAll("dialog[open], .cierre, .adios, [role=menu]")]; } catch { return false; }
  return lista.some((x) => {
    if (fuera && fuera.contains(x)) return false;
    const h = x as HTMLElement;
    // `.solo-lector` content is clipped to 1 px: for screen readers only, never «on screen» (the closed nearby list keeps its X there)
    if (typeof h.closest === "function" && h.closest(".solo-lector")) return false;
    if (x.tagName === "DIALOG") return true;
    if (typeof h.checkVisibility === "function") return h.checkVisibility();
    return h.getClientRects().length > 0;
  });
}
