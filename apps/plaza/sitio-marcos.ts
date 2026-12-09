// sitio-marcos: the page half of «a frame stacks behind another» (packages/client/src/densidad.ts, `Caja.tras`). A bar that gains a row
// (the action chips wrap) or a prompt that appears must push what is stacked beyond it instead of being drawn under it, so each frame
// that another one stacks behind is watched, and its room (height + air, 0 while hidden) is written on <html> as `--sitio-<id>`.
// Event driven: a ResizeObserver fires only when a box changes size or appears/disappears; nothing runs per frame.
import { MARCOS_PLAZA, marcosConSitio, nombreSitio, sitioDe } from "../../packages/client/src/densidad.ts";

export function montarSitios(raiz: HTMLElement = document.documentElement, marcos = MARCOS_PLAZA): void {
  const medidos = marcosConSitio(marcos), vistos = new WeakSet<Element>();
  const poner = (id: string, el: HTMLElement): void => {
    // display:none (a hidden frame, an empty bar) has no client rects; a zero-height box takes no room either
    const visible = el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
    raiz.style.setProperty(nombreSitio(id), `${sitioDe(el.offsetHeight, visible)}px`);
  };
  const ro = new ResizeObserver((entradas) => {
    for (const e of entradas) { const el = e.target as HTMLElement; const id = el.dataset.sitio; if (id) poner(id, el); }
  });
  const buscar = (): boolean => {
    let faltan = 0;
    for (const m of medidos) {
      const el = document.querySelector<HTMLElement>(m.selector);
      if (!el) { faltan++; continue; }
      if (vistos.has(el)) continue;
      vistos.add(el); el.dataset.sitio = m.id; ro.observe(el); poner(m.id, el);
    }
    return faltan === 0;
  };
  // a frame the page builds later (it is in the table, not yet in the markup) joins as soon as it is in the body
  if (!buscar()) { const mo = new MutationObserver(() => { if (buscar()) mo.disconnect(); }); mo.observe(document.body, { childList: true }); }
}
