// The traveller's book, assembled: an open book (a dark cover, a stack of leaves, two pages of paper and a spine) with a rail of
// bookmark ribbons (icon + name, ARIA tabs, arrow keys) coming out of the right edge of the pages and, over the pages, the area
// where the chosen section paints itself. Everything that is only drawing (cover, leaves, spine, page numbers) is aria-hidden CSS. Changing section changes only what is inside that area; the box never moves
// or resizes (libro.css gives it its fixed size). A section is a `Seccion` (libro-seccion.ts) and sees only its own area.
// Real HTML all through: the rail is a tablist, every tab a button; Tab reaches the rail once and the arrows walk it.
import { icono } from "./iconos.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { indiceConTecla } from "./libro-logica.ts";
import { el } from "./libro-dom.ts";
import type { Seccion } from "./libro-seccion.ts";

type Id = Seccion["id"];
/** The key that opens the section from anywhere, as the rail shows it (the Map section has none: M opens the big map). */
const TECLA_DE: Partial<Record<Id, string>> = { aventuras: "J" };
/** A section may tell the header what it is showing (the breadcrumb after the title): an event on its own area. */
export const EVENTO_MIGAS = "libro:migas";

export type Montaje = { ir(id: Id, foco?: boolean): void; actual(): Id; refrescar(): void; desmontar(): void };

export function montarSecciones(raiz: HTMLElement, secciones: readonly Seccion[], o: { titulo?: HTMLElement; migas?: HTMLElement; inicial?: Id } = {}): Montaje {
  const riel = el("nav", "lb-riel"), area = el("div", "lb-area"), hojas = el("div", "lb-hojas");
  // the drawing of the book: cover, the edge of the leaves, two sheets, the fold, the two page numbers (nothing to read here)
  const tapa = el("span", "lb-tapa"), papel = el("div", "lb-papel-fondo");
  const folioIzq = el("span", "lb-folio lb-folio-izq"), folioDer = el("span", "lb-folio lb-folio-der");
  papel.append(el("span", "lb-pila"), el("span", "lb-hoja lb-hoja-izq"), el("span", "lb-hoja lb-hoja-der"), el("span", "lb-lomo"), folioIzq, folioDer);
  tapa.setAttribute("aria-hidden", "true"); papel.setAttribute("aria-hidden", "true");
  riel.setAttribute("role", "tablist");
  riel.setAttribute("aria-orientation", "vertical");
  area.setAttribute("role", "tabpanel");
  area.id = "libro-area";
  raiz.classList.add("lb-libro");
  hojas.append(tapa, riel, papel, area); // paint order is also stacking order: cover, ribbons, paper, text (CSS lifts the chosen ribbon over the paper)
  raiz.replaceChildren(hojas);
  let id: Id = secciones.some((s) => s.id === o.inicial) ? o.inicial! : secciones[0].id;
  let viva: ReturnType<Seccion["montar"]> | null = null;
  const botones = new Map<Id, HTMLButtonElement>();

  const rotular = (): void => {
    riel.setAttribute("aria-label", tx("Book sections", "Secciones del libro"));
    for (const s of secciones) {
      const b = botones.get(s.id)!, t = TECLA_DE[s.id];
      b.setAttribute("aria-label", t ? `${s.titulo()} (${t})` : s.titulo());
      b.title = s.titulo();
      b.querySelector(".lb-nombre")!.textContent = s.titulo();
    }
    const actual = secciones.find((s) => s.id === id)!;
    if (o.titulo) o.titulo.textContent = actual.titulo();
  };
  for (const s of secciones) {
    const b = el("button", "lb-sep");
    b.type = "button";
    b.id = `libro-tab-${s.id}`;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", area.id);
    b.dataset.sec = s.id; // the ribbon colour of each section is chosen in libro.css by this attribute
    const marca = el("span", "lb-cinta-ic"); marca.setAttribute("aria-hidden", "true"); marca.innerHTML = icono(s.icono, 20);
    b.append(marca, el("span", "lb-nombre"));
    const t = TECLA_DE[s.id];
    if (t) { const k = el("kbd", "", t); k.setAttribute("aria-hidden", "true"); b.append(k); }
    b.addEventListener("click", () => ir(s.id));
    botones.set(s.id, b);
    riel.append(b);
  }
  riel.addEventListener("keydown", (e) => {
    const i = secciones.findIndex((s) => botones.get(s.id) === document.activeElement);
    const j = indiceConTecla(secciones.length, i, e.key);
    if (j < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    ir(secciones[j].id, true);
  });
  const alMigas = (e: Event): void => { if (o.migas) o.migas.textContent = (e as CustomEvent<string>).detail ? `· ${(e as CustomEvent<string>).detail}` : ""; };
  area.addEventListener(EVENTO_MIGAS, alMigas);

  function ir(nuevo: Id, foco = false): void {
    const s = secciones.find((x) => x.id === nuevo);
    if (!s) return;
    if (viva && nuevo === id) { if (foco) botones.get(id)?.focus(); return; }
    viva?.desmontar?.();
    viva = null;
    id = nuevo;
    area.replaceChildren();
    area.className = `lb-area lb-seccion-${id}`;
    area.setAttribute("aria-labelledby", `libro-tab-${id}`);
    if (o.migas) o.migas.textContent = "";
    for (const [k, b] of botones) { b.setAttribute("aria-selected", String(k === id)); b.tabIndex = k === id ? 0 : -1; }
    const n = secciones.findIndex((x) => x.id === id) * 2 + 1; // the pages are numbered through the whole book: two per section
    folioIzq.textContent = String(n); folioDer.textContent = String(n + 1);
    rotular();
    viva = s.montar(area);
    if (foco) botones.get(id)?.focus();
  }
  ir(id);
  return {
    ir, actual: () => id,
    refrescar: () => { rotular(); viva?.refrescar?.(); },
    desmontar: () => { viva?.desmontar?.(); viva = null; area.removeEventListener(EVENTO_MIGAS, alMigas); },
  };
}

/** A section with nothing to show yet: an honest empty state, never made-up content. The sections of other lanes replace it. */
export function seccionProvisional(id: Id, titulo: () => string, nombreIcono: string): Seccion {
  return {
    id, titulo, icono: nombreIcono,
    montar(cuerpo) {
      const caja = el("div", "lb-vacio");
      const pintar = (): void => {
        const ic = el("span", "lb-vacio-icono"); ic.innerHTML = icono(nombreIcono, 48);
        const p = el("p", "lb-vacio-t", tx("Nothing here yet.", "Aún no hay nada aquí."));
        const q = el("p", "lb-vacio-s", tx("This page of the book is not ready.", "Esta página del libro todavía no está lista."));
        caja.replaceChildren(ic, p, q);
      };
      pintar();
      cuerpo.append(caja);
      return { refrescar: pintar };
    },
  };
}
