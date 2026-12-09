// The house frame of every panel of the plaza (the approved screens pack): glass, a still holographic veil, a brass edge,
// stepped art-deco corners, a fan at the top centre carrying the EMBLEM of its piece, and a header with the title and,
// on the same line, the «Esc» key cap and the X (the one close control of cerrar.ts).
//
//   vestirMarco(panel, { pieza })   dresses ONE panel: class `marco-casa`, `data-pieza`, the corners and the fan (one
//                                    `.mc-adornos` child), the header (`.mc-cab`: piece icon + title + close). Idempotent.
//   vestirPaneles()                 dresses the panels that are not built by crearDialogo (#libro, dialog#ajustes) and
//                                    declares the book's faces. crearDialogo (paneles.ts) dresses its own dialogs.
//
// Content stays with each panel's own file: this one paints no content, only what surrounds it. Sizes are fixed per piece
// (marco-casa.css reads the same numbers: test/marco-casa.test.ts compares them); the box never changes with a tab.
// Everything is CSS and attributes — nothing runs per frame; the glass switches off with html[data-sin-cristal] and in
// high contrast (marco-casa.css, tema.css).
import { icono } from "./iconos.ts";
import { pintarCerrar } from "./cerrar.ts";
import { ponerFuentesLibro } from "./fuentes.ts";

void import("./marco-casa-estilo.ts").catch(() => null); // the look (marco-casa.css) is a side chunk; under node there is no CSS

export type Pieza = "libro" | "bolsa" | "ficha" | "gente" | "ajustes" | "otro";

/** Fixed box of each piece, in px (CONTRATO §1). «otro» keeps the size the panel already had. */
export const TAMANOS: Readonly<Record<Exclude<Pieza, "otro">, { ancho: number; alto: number }>> = {
  libro: { ancho: 1024, alto: 608 }, bolsa: { ancho: 416, alto: 560 }, ficha: { ancho: 448, alto: 592 },
  gente: { ancho: 384, alto: 560 }, ajustes: { ancho: 704, alto: 560 },
};

/** The strokes of each emblem, in the fan's 64×24 box (copied from the approved pack). Pieces without one get none. */
export const EMBLEMA: Readonly<Partial<Record<Pieza, string>>> = {
  libro: '<path d="M25 21.5q3.5-1.8 7 0q3.5-1.8 7 0V13.5q-3.5-1.8-7 0q-3.5-1.8-7 0Z"/><path d="M32 13.5v8"/>',
  ficha: '<circle cx="32" cy="14" r="2.4"/><path d="M27.2 23q0-5.6 4.8-5.6t4.8 5.6"/>',
  bolsa: '<path d="M27 16.5h10l-1.2 6.5h-7.6Z"/><path d="M29.5 16.5V15a2.5 2.5 0 0 1 5 0v1.5"/>',
  gente: '<circle cx="29" cy="14.8" r="1.9"/><circle cx="35" cy="14.8" r="1.9"/><path d="M25.4 23q0-4.6 3.6-4.6t3.6 4.6M31.4 23q0-4.6 3.6-4.6t3.6 4.6"/>',
  ajustes: '<circle cx="32" cy="18.5" r="1.8"/><circle cx="32" cy="18.5" r="3.6"/><path d="M32 13.2v1.7M32 22.1v1.4M26.7 18.5h1.7M35.6 18.5h1.7M28.3 14.8l1.2 1.2M34.5 21l1.1 1.1M35.7 14.8l-1.2 1.2M29.5 21l-1.1 1.1"/>',
};

/** A neutral mark for the panels that have no emblem of their own (a lozenge, the book's hex rule in miniature). */
const EMBLEMA_NEUTRO = '<path d="M32 12.5l4 5l-4 5l-4-5Z"/>';

/** Which piece a panel id is: the ids of the plaza's panels (CONTRATO §1). Anything else is «otro». */
export const PIEZA_DE_ID: Readonly<Record<string, Pieza>> = {
  libro: "libro", inventario: "bolsa", ficha: "ficha", gente: "gente", ajustes: "ajustes",
};
export const piezaDeId = (id: string): Pieza => PIEZA_DE_ID[id] ?? "otro";

/** The header icon of each panel (names of iconos.ts), by piece or, for «otro», by id. */
const ICONO_DE_PIEZA: Readonly<Record<Exclude<Pieza, "otro">, string>> = { libro: "scroll", bolsa: "package", ficha: "user", gente: "users", ajustes: "gear" };
const ICONO_DE_ID: Readonly<Record<string, string>> = { "mapa-grande": "map-trifold", "avisos-centro": "bell", frases: "chat-text", teclas: "keyboard" };

const ESQUINA = '<svg class="mc-esquina {c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true" focusable="false"><path d="M1 23V1h22"/><path d="M5 23V9h4V5h14"/></svg>';
const abanico = (pieza: Pieza): string => '<svg class="mc-abanico" viewBox="0 0 64 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
  + '<path d="M10 24a22 22 0 0 1 44 0"/><path class="mc-abanico-fondo" d="M18 24a14 14 0 0 1 28 0"/>'
  + '<path d="M32 10V2M39 11.9l4-6.9M25 11.9l-4-6.9M44.1 17l6.9-4M19.9 17 13 13"/>'
  + `<g stroke-width="1.2" class="mc-emblema">${EMBLEMA[pieza] ?? EMBLEMA_NEUTRO}</g></svg>`;

/** The four corners and the fan, as ONE decorative element (so one query tells whether a panel is already dressed). */
// innerHTML is safe here: every string is a constant of this file; `pieza` is one of the six names of the type, never text from a person.
export function adornosHtml(pieza: Pieza): string {
  return `<span class="mc-adornos" data-emblema="${pieza}" aria-hidden="true">${["a", "b", "c", "d"].map((c) => ESQUINA.replace("{c}", c)).join("")}${abanico(pieza)}</span>`;
}

const hijos = (el: HTMLElement): HTMLElement[] => Array.from(el.children) as HTMLElement[];
const esCabecera = (e: HTMLElement): boolean => e.tagName === "HEADER" || e.classList.contains("cabeza") || e.classList.contains("cabecera");
const esCierre = (b: HTMLElement): boolean => b.tagName === "BUTTON" && (b.classList.contains("cerrar") || b.classList.contains("cierre") || /-cerrar$/.test(b.id));

/** Dresses `panel` with the house frame. Safe to call twice (nothing is duplicated); a second call with another piece
 * changes the emblem. The panel keeps its own id, content, listeners and key. */
export function vestirMarco(panel: HTMLElement, o: { pieza: Pieza }): void {
  panel.classList.add("marco-casa");
  panel.dataset.pieza = o.pieza;
  const kids = hijos(panel);
  const adornos = kids.find((k) => k.classList.contains("mc-adornos"));
  if (!adornos || adornos.dataset.emblema !== o.pieza) {
    adornos?.remove();
    panel.insertAdjacentHTML("beforeend", adornosHtml(o.pieza));
  }
  const cab = kids.find(esCabecera);
  if (!cab) return; // a panel without a header (none today) keeps just the frame
  cab.classList.add("mc-cab");
  if (!hijos(cab).some((k) => k.classList.contains("mc-icono"))) {
    const nombre = o.pieza === "otro" ? ICONO_DE_ID[panel.id] : ICONO_DE_PIEZA[o.pieza];
    if (nombre) cab.insertAdjacentHTML("afterbegin", `<span class="mc-icono" aria-hidden="true">${icono(nombre, 20)}</span>`);
  }
  for (const b of hijos(cab).filter(esCierre)) {
    if (b.classList.contains("cierre")) continue;
    // the language system would rewrite the label from data-en/data-es and wipe the icon: the close control owns its words
    for (const a of ["data-en", "data-es", "data-en-aria-label", "data-es-aria-label", "data-en-title", "data-es-title"]) b.removeAttribute(a);
    b.classList.add("cerrar");
    pintarCerrar(b);
  }
}

/** The panels that no crearDialogo builds: the adventure book (#libro) and the settings dialog (dialog#ajustes); and the
 * book's faces (lazy: no visible text uses them until the book opens). Call once, after the page has mounted everything. */
export function vestirPaneles(doc: Document = document): void {
  for (const id of ["libro", "ajustes"] as const) {
    const p = doc.getElementById(id);
    if (p) vestirMarco(p, { pieza: piezaDeId(id) });
  }
  ponerFuentesLibro(doc);
}
