// Y1 on the page: the Inventario panel (key I by default — keymap v1 —, «Reserva», or the «Inventario» button next to «Misiones»): what you carry (one
// weapon, up to three relics) and your Reserva (the rest; tokens with «× n»), each line with a house icon and a real
// button «Llevar» / «Guardar» where it applies. No drag and drop (that is Y2). Plain accessible HTML, like the book:
// headings, lists, buttons. It is drawn only while open and only when the Reserva changes.
// The Bolsa on the page (key I by default, or the «Bolsa» button; the house screen «bolsa», 416 × 560): the equipment row (1 weapon,
// 3 relics, silhouettes when empty), tabs (All · Gear · Seeds · Catch, each with its count), 42 square slots (6 columns) with the
// item's house icon, its rarity in the house palette (data-r, bolsa.css), «× n» for a stack, empty sockets dim, then the slots
// used and your Prestige, and a fixed detail strip. Pick a slot (click, tap, arrows +
// Enter) for its card — name, type line, worth, «Llevar»/«Guardar», «Soltar» — or hover it on a PC for the tooltip. Weapons and relics
// can also be dragged between the bag and the equipment (pointer events: mouse and touch); the buttons stay the accessible
// path. The server decides the 42 (features/inventario/reglas.ts); the layout maths is bolsa-rejilla.ts. It is drawn only
// while open and only when the Inventario changes; the slot of what just arrived flashes.
// Y2 part 3: ANY object can be moved to another slot (a free one takes it, a held one swaps; the server decides): drag with a mouse, hold
// (~0.3 s) and drag with a finger, or with the keyboard — Enter on the chosen slot lifts it, arrows walk, Enter puts it down, Escape leaves
// it — or the card's «Move» button; agents use the intent `mover`. The pure part (where it may go, what is said) is bolsa-mover.ts.
import { crearDialogo, anunciar } from "./paneles.ts";
import { icono } from "./iconos.ts";
import { FILTROS, FORMAS_EQUIPO, ICONO_TIPO, SILUETA, accionDe, cuentaFiltro, cuentaTexto, destinoDeSoltar, etiquetaHueco, filtrar, lineaTipo, lineaValor, mover, nombreConCuenta, novedades, plano, rarezaDe, tituloFiltro } from "./bolsa-rejilla.ts";
import type { Filtro, Objeto, Zona } from "./bolsa-rejilla.ts";
import { crearSoltar, preguntaSoltar } from "./bolsa-soltar.ts";
import { avisoCogido, avisoDejado, avisoHecho, avisoNoCabe, cumplida, etiquetaDestino, ordenDeSoltar } from "./bolsa-mover.ts";
import type { Destino, Orden } from "./bolsa-mover.ts";
import { lineasDetalle } from "../../features/inventario/ficha.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
export { ICONO_TIPO, RAREZA_DE_COLOR, detalleDeCaptura } from "./bolsa-rejilla.ts";

await import("./bolsa-estilo.ts").catch(() => null); // the panel's look (bolsa.css) is in before it is built; under node (the tests) there is no CSS and it does not matter

type Res = { ok: true } | { ok: false; why: string };
type Ctl = { lista(): Objeto[]; resumen(): { objetos: number; portados: number; prestigio: number }; equipar(id: string): Res; desequipar(id: string): Res; soltar(id: string, n?: number): Res; mover(id: string, hueco: number): Res; estado: { ultimoRechazo: string; ultimoRecibido: string; huecos?: number }; alCambiar(fn: () => void): unknown };

import { resumenTexto } from "./inventario-resumen.ts";
export { resumenTexto, avisarRecibido } from "./inventario-resumen.ts"; // t_45ef2f70: they live apart so the façade can leave this panel out of the start bundle

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, texto = "", clase = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (texto) e.textContent = texto; if (clase) e.className = clase; return e;
};
/** The house icon as an element's content (safe: icono() only returns a house SVG from its fixed table, "" for an unknown name, never the object's text). */
const conIcono = (e: HTMLElement, nombre: string, px: number): void => { e.innerHTML = icono(nombre, px); };

/** The seam with a stepped clasp on top of the bag (decoration only; the shape is the approved screen's). */
const COSTURA = '<svg viewBox="0 0 48 12" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true"><path d="M1 11h9V8h6V5h16v3h6v3h9"/><path d="M19 11V8h10v3M24 1v7"/><path d="M22 3l2-2 2 2-2 2z"/></svg>';

export function montarInventario(c: Ctl, boton: HTMLButtonElement) {
  const panel = crearDialogo({ id: "inventario", titulo: () => tx("Bag", "Bolsa"), tecla: "KeyI", accion: "bolsa", noConstruyendo: true, boton, alAbrir: () => { pintar(true); (rejilla.querySelector('[tabindex="0"]') as HTMLElement | null)?.focus({ preventScroll: true }); } });
  const titulo = panel.dialog.querySelector("h2") as HTMLElement;
  ligar(titulo, "textContent", "Bag", "Bolsa");
  const equipoEl = el("div", "", "equipo"), rejilla = el("div", "", "rejilla"), ficha = el("aside", "", "ficha-objeto"), tip = el("div", "", "bolsa-tip");
  const tabs = el("div", "", "bolsa-tabs"), lista = el("div", "", "bolsa-lista"), pie = el("div", "", "bolsa-pie");
  equipoEl.setAttribute("role", "group"); ligar(equipoEl, "aria-label", "You carry: one weapon and up to three relics", "Llevas contigo: un arma y hasta tres reliquias"); equipoEl.dataset.zona = "equipo";
  rejilla.setAttribute("role", "group"); rejilla.dataset.zona = "bolsa";
  tabs.setAttribute("role", "tablist"); ligar(tabs, "aria-label", "What to see in the Bag", "Qué ver en la Bolsa");
  ficha.setAttribute("aria-live", "polite"); tip.setAttribute("role", "tooltip"); tip.hidden = true;
  ficha.setAttribute("role", "region"); ficha.tabIndex = 0; ligar(ficha, "aria-label", "Item card", "Ficha del objeto"); // Y2 part 2: Tab from the grid lands on the card, so a keyboard user can read it (and scroll a long one)
  const costura = el("div", "", "costura"); costura.setAttribute("aria-hidden", "true"); costura.innerHTML = COSTURA; // fixed markup of this file: no text of anyone's
  const llevas = el("div", "", "llevas"); llevas.append(ligar(el("span", "", "etiqueta"), "textContent", "You carry", "Llevas contigo"), equipoEl);
  const cuenta = el("span", "", "cuenta mono"), medidor = el("div", "", "medidor"), prestigio = el("span", "", "prestigio");
  medidor.setAttribute("role", "meter"); medidor.setAttribute("aria-valuemin", "0"); medidor.append(el("i")); medidor.setAttribute("aria-label", tx("Slots used", "Huecos ocupados"));
  prestigio.hidden = true;
  pie.append(ligar(el("span", "", "etiqueta"), "textContent", "Slots", "Huecos"), medidor, cuenta, prestigio);
  lista.append(rejilla);
  const caja = el("div", "", "bolsa"); caja.append(costura, llevas, tabs, lista, pie, ficha);
  panel.cuerpo.append(caja); panel.dialog.appendChild(tip);

  let firma = "", sel: string | null = null, foco: { zona: Zona; i: number } = { zona: "bolsa", i: 0 }, parpadean = new Set<string>(), arrastrado = false, filtro: Filtro = "todo";
  let cogido: string | null = null; // Y2 part 3: the object lifted with the keyboard (or the card's button), waiting for a slot
  let esperando: { o: Objeto; orden: Orden } | null = null; // the order sent; said aloud when the server's new list shows it done
  const antes = new Map<string, number>();
  // «Soltar» a weapon or a relic asks first (bolsa-soltar.ts); the question is an inline choice in the card, so it also reads in VR
  const soltar = crearSoltar((id, n) => c.soltar(id, n), anunciar, () => pintar(true));
  let hueco: { zona: Zona; i: number; o: Objeto | null }[] = [];
  const botonDe = (zona: Zona, i: number): HTMLButtonElement | null => (zona === "equipo" ? equipoEl : rejilla).children[i] as HTMLButtonElement | null ?? null;

  const casilla = (zona: Zona, i: number, o: Objeto | null): HTMLButtonElement => {
    const b = el("button", "", `hueco${o ? "" : " vacio"}${zona === "equipo" ? " eq" : ""}${o && parpadean.has(o.id) ? " nuevo" : ""}${o && o.id === sel ? " sel" : ""}${o && o.id === cogido ? " cogido" : ""}`); // i18n-ok: CSS class names, not text
    b.type = "button"; b.dataset.zona = zona; b.dataset.i = String(i); if (o && o.id === cogido) b.dataset.escPropio = "1"; // the lifted object takes Escape (puts it down) before the panel closes
    b.setAttribute("aria-label", cogido ? etiquetaDestino(o, i, zona) : etiquetaHueco(o, i, zona)); b.tabIndex = foco.zona === zona && foco.i === i ? 0 : -1;
    if (o) {
      b.dataset.id = o.id; b.dataset.r = rarezaDe(o); b.setAttribute("aria-pressed", String(o.id === sel));
      b.dataset.arrastrable = "1"; // Y2 part 3: every object can be moved (weapons and relics also between the bag and the equipment)
      const ic = el("span", "", "ic"); conIcono(ic, o.icono || ICONO_TIPO[o.tipo], 28); b.appendChild(ic);
      if (o.n > 1) { const n = el("span", `× ${o.n}`, "n"); n.setAttribute("aria-hidden", "true"); b.appendChild(n); }
    } else {
      b.setAttribute("aria-disabled", "true");
      if (zona === "equipo") { const s = el("span", "", "ic silueta"); conIcono(s, SILUETA[FORMAS_EQUIPO[i]], 24); b.appendChild(s); b.title = FORMAS_EQUIPO[i] === "arma" ? tx("Weapon", "Arma") : tx("Relic", "Reliquia"); }
    }
    return b;
  };
  const tarjeta = (): void => {
    const o = hueco.find((h) => h.o?.id === sel)?.o ?? null, r = c.resumen();
    if (!o) {
      ficha.replaceChildren(el("h3", tx("Pick an item", "Elige un objeto")), el("p", r.objetos ? tx("Press a slot (or move with the arrows and Enter) to see it. On a computer, hover over it.", "Pulsa un hueco (o muévete con las flechas y Enter) para verlo. En un ordenador, pasa el ratón por encima.") : tx("Your Bag is empty. What you are given in the plaza (a Seed of Knowledge for finishing an adventure, a fish you catch) shows up here.", "Tu Bolsa está vacía. Lo que te den en la plaza (una Semilla del Conocimiento al terminar una aventura, un pez que pesques) aparece aquí."), "vacio"), ...(r.prestigio ? [el("p", resumenTexto(r), "resumen")] : []));
      return;
    }
    const cab = el("div", "", "cab"), gi = el("span", "", "gran"); gi.dataset.r = rarezaDe(o); conIcono(gi, o.icono || ICONO_TIPO[o.tipo], 24);
    const tit = el("div"), tipo = el("p", "", "tipo"); tipo.dataset.r = rarezaDe(o); tipo.append(el("i"), el("span", lineaTipo(o)));
    tit.append(el("h3", nombreConCuenta(o)), tipo); cab.append(gi, tit);
    const partes: HTMLElement[] = [cab]; const v = lineaValor(o); if (v) partes.push(el("p", v, "valor"));
    // Y2 part 2: a relic's (or weapon's) card — description, Competencia, property, Factor de Riesgo — as a real list, read by screen readers with the name
    const filas = lineasDetalle(o, tx);
    if (filas.length) {
      const dl = el("dl", "", "detalle");
      for (const f of filas) dl.append(el("dt", f.etiqueta), el("dd", f.texto));
      partes.push(dl);
    }
    const acc = accionDe(o);
    if (acc) {
      const pide = soltar.pendiente?.id === o.id;
      if (pide) {
        const q = el("p", preguntaSoltar(o), "pregunta"), si = el("button", tx("Yes, drop", "Sí, soltar"), "accion soltar-si"), no = el("button", tx("Cancel", "Cancelar"), "accion soltar-no");
        si.type = "button"; no.type = "button"; si.setAttribute("aria-label", tx(`Yes, drop ${o.nombre}`, `Sí, soltar ${o.nombre}`)); no.setAttribute("aria-label", tx(`Cancel: keep ${o.nombre}`, `Cancelar: conservar ${o.nombre}`));
        si.addEventListener("click", () => { soltar.confirmar(); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true }); });
        no.addEventListener("click", () => { soltar.cancelar(); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true }); });
        const g = el("div", "", "soltar-pregunta"); g.setAttribute("role", "group"); g.setAttribute("aria-label", tx(`Confirm dropping ${o.nombre}`, `Confirmar soltar ${o.nombre}`)); g.append(q, no, si);
        partes.length = 1; partes.push(g); // the question takes the place of the worth and the buttons: the strip keeps its height
      } else {
        const b = el("button", acc, "accion"); b.type = "button"; b.setAttribute("aria-label", `${acc} ${o.nombre}`);
        b.addEventListener("click", () => { const res = o.portado ? c.desequipar(o.id) : c.equipar(o.id); if (!res.ok) anunciar(res.why); });
        const bs = el("button", tx("Drop", "Soltar"), "accion soltar"); bs.type = "button"; bs.setAttribute("aria-label", tx(`Drop ${o.nombre}`, `Soltar ${o.nombre}`));
        bs.addEventListener("click", () => { if (soltar.pedir(o) === "pregunta") ficha.querySelector<HTMLElement>(".soltar-no")?.focus({ preventScroll: true }); }); // the safe answer has the focus
        const fila = el("div", "", "acciones"); fila.append(b, bs); partes.push(fila);
      }
    }
    const bm = el("button", tx("Move", "Mover"), "accion mover"); bm.type = "button"; bm.setAttribute("aria-label", tx(`Move ${o.nombre} to another slot`, `Mover ${o.nombre} a otro hueco`));
    bm.addEventListener("click", () => levantar(o)); // the same as Enter on the slot: lifted, the arrows choose the slot, Enter puts it down
    partes.push(bm);
    ficha.replaceChildren(...partes);
  };
  const pintar = (fuerza = false) => {
    if (!panel.abierto) return;
    const todos = c.lista(), f = JSON.stringify(todos) + String(sel) + filtro + String(cogido);
    if (!fuerza && f === firma) return;
    firma = f;
    const p = plano(todos, c.estado.huecos || undefined);
    const vista = filtrar(p.bolsa, filtro); // the tab only reorders the bag's sockets: the carried ones stay in the equipment row
    if (sel && !todos.some((o) => o.id === sel)) sel = null;
    if (cogido && !todos.some((o) => o.id === cogido)) cogido = null; // it is gone (dropped, or given away elsewhere): nothing left to put down
    if (soltar.pendiente && !todos.some((o) => o.id === soltar.pendiente!.id)) soltar.cancelar(true); // it is gone already: nothing left to ask about
    const tenia = panel.dialog.contains(document.activeElement) && (document.activeElement as HTMLElement).classList.contains("hueco");
    hueco = [...p.equipo.map((o, i) => ({ zona: "equipo" as Zona, i, o })), ...vista.map((o, i) => ({ zona: "bolsa" as Zona, i, o }))];
    equipoEl.replaceChildren(...p.equipo.map((o, i) => casilla("equipo", i, o)));
    rejilla.replaceChildren(...vista.map((o, i) => casilla("bolsa", i, o)));
    rejilla.setAttribute("aria-label", tx(`Bag: ${p.ocupados} of ${p.huecos} slots used`, `Bolsa: ${p.ocupados} de ${p.huecos} huecos ocupados`));
    tabs.replaceChildren(...FILTROS.map((id) => {
      const b = el("button", "", "bolsa-tab"); b.type = "button"; b.dataset.filtro = id; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(id === filtro)); b.tabIndex = id === filtro ? 0 : -1;
      b.append(el("span", tituloFiltro(id)), el("span", String(cuentaFiltro(p.bolsa, id)), "mono"));
      return b;
    }));
    const r = c.resumen();
    cuenta.textContent = cuentaTexto(p); cuenta.classList.toggle("llena", p.llena); cuenta.setAttribute("aria-label", tx(`${p.ocupados} of ${p.huecos} slots`, `${p.ocupados} de ${p.huecos} huecos`));
    (medidor.firstElementChild as HTMLElement).style.width = `${Math.round((100 * p.ocupados) / Math.max(1, p.huecos))}%`; medidor.setAttribute("aria-valuemax", String(p.huecos)); medidor.setAttribute("aria-valuenow", String(p.ocupados)); medidor.classList.toggle("llena", p.llena);
    prestigio.hidden = !r.prestigio;
    if (r.prestigio) { prestigio.innerHTML = icono("medal", 16); prestigio.append(el("span", String(r.prestigio), "mono"), el("span", tx("Prestige", "Prestigio"), "solo-lector")); prestigio.title = tx(`${r.prestigio} Prestige points`, `${r.prestigio} puntos de Prestigio`); }
    tarjeta();
    parpadean = new Set();
    if (tenia) botonDe(foco.zona, foco.i)?.focus({ preventScroll: true });
  };

  // ── choose, move, hover ──
  const elegir = (zona: Zona, i: number) => {
    foco = { zona, i };
    const o = hueco.find((h) => h.zona === zona && h.i === i)?.o ?? null;
    sel = o ? o.id : null;
    if (soltar.pendiente && soltar.pendiente.id !== sel) soltar.cancelar(true); // another object chosen: the question lapses, nothing was sent
    pintar(true);
    botonDe(zona, i)?.focus({ preventScroll: true });
  };
  const columnas = () => Math.max(1, getComputedStyle(rejilla).gridTemplateColumns.split(" ").filter(Boolean).length);
  const objetoEn = (zona: Zona, i: number): Objeto | null => hueco.find((h) => h.zona === zona && h.i === i)?.o ?? null;
  const bolsaVista = (): (Objeto | null)[] => hueco.filter((h) => h.zona === "bolsa").map((h) => h.o);
  /** Send what the person decided; the server has the last word (the page says it aloud when the new list shows it done, or says why not). */
  const ejecutar = (o: Objeto, orden: Orden): boolean => {
    const r = orden.verbo === "equipar" ? c.equipar(o.id) : orden.verbo === "desequipar" ? c.desequipar(o.id) : c.mover(o.id, orden.hueco);
    if (!r.ok) { anunciar(r.why); return false; }
    esperando = { o, orden }; sel = o.id;
    if (orden.verbo === "mover") foco = { zona: "bolsa", i: orden.hueco };
    return true;
  };
  /** Lift an object with the keyboard (Enter on its chosen slot, or the card's «Move»): the arrows now choose where it goes. */
  const levantar = (o: Objeto): void => {
    cogido = o.id; sel = o.id; anunciar(avisoCogido(o));
    const h = hueco.find((x) => x.o?.id === o.id); if (h) foco = { zona: h.zona, i: h.i };
    pintar(true); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true });
  };
  const dejar = (): void => { const o = hueco.find((h) => h.o?.id === cogido)?.o; cogido = null; if (o) anunciar(avisoDejado(o)); pintar(true); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true }); };
  panel.cuerpo.addEventListener("click", (e) => {
    if (arrastrado) return;
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>("button.bolsa-tab");
    if (t) { filtro = t.dataset.filtro as Filtro; pintar(true); tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true }); return; }
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b) return;
    elegir(b.dataset.zona as Zona, Number(b.dataset.i));
  });
  tabs.addEventListener("keydown", (e) => { // the tabs as the WAI-ARIA pattern: arrows move between them, Home and End go to the ends
    const i = FILTROS.indexOf(filtro), d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault(); filtro = FILTROS[e.key === "Home" ? 0 : e.key === "End" ? FILTROS.length - 1 : (i + d + FILTROS.length) % FILTROS.length]; pintar(true);
    tabs.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  });
  // Y2 part 3, the keyboard twin of dragging: Enter on a slot that is already chosen lifts its object; Enter on any slot puts it down there; Escape leaves it
  panel.cuerpo.addEventListener("keydown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const zona = b.dataset.zona as Zona, i = Number(b.dataset.i), o = objetoEn(zona, i);
    if (e.key === "Escape" && cogido) { e.preventDefault(); e.stopPropagation(); dejar(); return; }
    if (e.key !== "Enter" || e.repeat) return;
    if (cogido) {
      e.preventDefault();
      const q = hueco.find((h) => h.o?.id === cogido)?.o; if (!q) { cogido = null; pintar(true); return; }
      if (q.id === o?.id) { dejar(); return; } // put down where it was
      const orden = ordenDeSoltar(q, { zona, i }, bolsaVista());
      if (!orden) { anunciar(avisoNoCabe(q)); return; } // stays lifted: try another slot
      cogido = null; foco = { zona, i }; ejecutar(q, orden); pintar(true); botonDe(zona, i)?.focus({ preventScroll: true });
    } else if (o && o.id === sel && !soltar.pendiente) { e.preventDefault(); levantar(o); }
  });
  panel.cuerpo.addEventListener("keydown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button.hueco"); if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = mover(b.dataset.zona as Zona, Number(b.dataset.i), e.key, columnas(), c.estado.huecos || undefined);
    if (!a) return;
    e.preventDefault();
    const viejo = botonDe(foco.zona, foco.i); if (viejo) viejo.tabIndex = -1;
    foco = a; const nuevo = botonDe(a.zona, a.i); if (nuevo) { nuevo.tabIndex = 0; nuevo.focus({ preventScroll: false }); }
  });
  const mostrarTip = (b: HTMLElement) => {
    const h = hueco.find((x) => x.zona === b.dataset.zona && x.i === Number(b.dataset.i)); if (!h?.o) { tip.hidden = true; return; }
    tip.replaceChildren(el("strong", nombreConCuenta(h.o)), el("span", lineaTipo(h.o))); tip.dataset.r = rarezaDe(h.o); tip.hidden = false;
    const r = b.getBoundingClientRect(), d = panel.dialog.getBoundingClientRect();
    tip.style.left = `${Math.round(Math.max(4, Math.min(d.width - tip.offsetWidth - 4, r.left - d.left + r.width / 2 - tip.offsetWidth / 2)))}px`;
    tip.style.top = `${Math.round(Math.max(4, r.top - d.top - tip.offsetHeight - 6))}px`;
  };
  panel.cuerpo.addEventListener("pointerover", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button.hueco"); if (b && e.pointerType === "mouse" && !arrastrando) mostrarTip(b); else if (!b) tip.hidden = true; });
  panel.cuerpo.addEventListener("pointerleave", () => { tip.hidden = true; });
  panel.dialog.addEventListener("close", () => { tip.hidden = true; soltar.cancelar(true); cogido = null; esperando = null; });
  panel.dialog.addEventListener("cancel", (e) => { if (cogido) { e.preventDefault(); dejar(); return; } if (soltar.pendiente) { e.preventDefault(); soltar.cancelar(); botonDe(foco.zona, foco.i)?.focus({ preventScroll: true }); } }); // Esc answers «Cancelar» first, then closes the panel

  // ── drag and drop: any object to any slot (the server decides); mouse at once, touch after a short hold so the panel still scrolls ──
  const RETENCION_TACTIL_MS = 300, UMBRAL_PX = 8;
  type Arrastre = { o: Objeto; fantasma: HTMLElement; x0: number; y0: number; origen: HTMLElement; vivo: boolean; t0: number; tactil: boolean; temporizador: ReturnType<typeof setTimeout> | null };
  let arrastrando: Arrastre | null = null;
  /** A finger has "held" when its own event times say so (a busy page may run a timer late, never an event out of order). */
  const retenido = (a: Arrastre, t: number): boolean => !a.tactil || t - a.t0 >= RETENCION_TACTIL_MS;
  const destinoEn = (x: number, y: number): Destino | null => {
    const e = document.elementFromPoint(x, y); if (!e) return null;
    const b = e.closest<HTMLElement>("button.hueco");
    if (b) return { zona: b.dataset.zona as Zona, i: Number(b.dataset.i) };
    const z = e.closest<HTMLElement>("[data-zona]")?.dataset.zona; // the gap between slots: the zone, no slot in particular
    return z ? { zona: z as Zona, i: null } : null;
  };
  const limpiarDestinos = (): void => { equipoEl.classList.remove("destino"); rejilla.classList.remove("destino"); for (const x of panel.cuerpo.querySelectorAll(".destino-hueco")) x.classList.remove("destino-hueco"); };
  const terminarArrastre = (a: Arrastre): void => { if (a.temporizador) clearTimeout(a.temporizador); a.fantasma.remove(); a.origen.classList.remove("arrastrando", "levantado"); limpiarDestinos(); };
  panel.cuerpo.addEventListener("pointerdown", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button.hueco[data-arrastrable]"); if (!b || (e.pointerType === "mouse" && e.button !== 0)) return;
    const o = hueco.find((h) => h.o?.id === b.dataset.id)?.o; if (!o) return;
    const tactil = e.pointerType !== "mouse";
    const a: Arrastre = { o, fantasma: el("div", "", "bolsa-fantasma"), x0: e.clientX, y0: e.clientY, origen: b, vivo: false, t0: e.timeStamp, tactil, temporizador: null };
    arrastrando = a;
    a.fantasma.dataset.r = rarezaDe(o); conIcono(a.fantasma, o.icono || ICONO_TIPO[o.tipo], 36);
    if (tactil) a.temporizador = setTimeout(() => { a.temporizador = null; if (arrastrando === a) { a.origen.classList.add("levantado"); try { navigator.vibrate?.(12); } catch { /* not everywhere */ } } }, RETENCION_TACTIL_MS);
    try { b.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  });
  panel.cuerpo.addEventListener("pointermove", (e) => {
    const a = arrastrando; if (!a) return;
    const lejos = Math.hypot(e.clientX - a.x0, e.clientY - a.y0);
    if (!a.vivo) {
      if (lejos < UMBRAL_PX) return;
      if (!retenido(a, e.timeStamp)) { terminarArrastre(a); arrastrando = null; return; } // a finger that moved before the hold is scrolling the panel
      a.vivo = true; tip.hidden = true; a.origen.classList.add("arrastrando"); document.body.appendChild(a.fantasma); }
    a.fantasma.style.left = `${e.clientX}px`; a.fantasma.style.top = `${e.clientY}px`;
    const d = destinoEn(e.clientX, e.clientY), orden = ordenDeSoltar(a.o, d, bolsaVista());
    limpiarDestinos();
    equipoEl.classList.toggle("destino", orden?.verbo === "equipar"); rejilla.classList.toggle("destino", orden?.verbo === "desequipar");
    if (orden && d && d.i !== null) botonDe(d.zona, d.i)?.classList.add("destino-hueco");
  });
  // a finger held on an object is lifting it: the panel must not scroll under it (a touchmove is cancelable until the page starts to scroll)
  panel.cuerpo.addEventListener("touchmove", (e) => { if (arrastrando && retenido(arrastrando, e.timeStamp) && e.cancelable) e.preventDefault(); }, { passive: false });
  panel.cuerpo.addEventListener("contextmenu", (e) => { if (arrastrando && (e.target as HTMLElement).closest("button.hueco")) e.preventDefault(); }); // the long press of a phone
  const soltarDrag = (e: PointerEvent, cancelado: boolean) => {
    const a = arrastrando; arrastrando = null; if (!a) return;
    terminarArrastre(a);
    if (!a.vivo) return;
    arrastrado = true; setTimeout(() => { arrastrado = false; }, 0); // the click that follows a drag is not a choice
    if (cancelado) return;
    const d = destinoEn(e.clientX, e.clientY), orden = ordenDeSoltar(a.o, d, bolsaVista());
    if (orden) { ejecutar(a.o, orden); pintar(true); }
    else if (d && !(d.zona === "bolsa" && d.i !== null && objetoEn("bolsa", d.i)?.id === a.o.id) && !(a.o.portado && d.zona === "equipo")) anunciar(avisoNoCabe(a.o));
  };
  panel.cuerpo.addEventListener("pointerup", (e) => soltarDrag(e, false));
  panel.cuerpo.addEventListener("pointercancel", (e) => soltarDrag(e, true));

  c.alCambiar(() => {
    if (esperando) { // Y2 part 3: the answer to what was sent: done (said aloud) or refused (the refusal is said below)
      const hecho = cumplida(esperando.orden, c.lista().find((x) => x.id === esperando!.o.id));
      if (hecho) anunciar(avisoHecho(esperando.o, esperando.orden));
      if (hecho || c.estado.ultimoRechazo) esperando = null;
    }
    const nuevos = novedades(antes, c.lista());
    if (panel.abierto) parpadean = nuevos; // the slot of what just arrived flashes (not when the panel only opens)
    pintar();
    if (c.estado.ultimoRechazo) { anunciar(c.estado.ultimoRechazo); c.estado.ultimoRechazo = ""; }
  });
  novedades(antes, c.lista());
  return { abrir: () => panel.abrir(), cerrar: () => panel.cerrar(), pintar };
}
