// cercanos (V4): the HTML list of what is around you, for screen readers, keyboards and phones. People, characters, AIs, things with a
// card and a world's points, nearest first, at most CERCANOS_MAX: «Ana (Persona), a 5 m, a tu izquierda» with real buttons («Saludar»,
// «Marcar destino»). It is built from the SAME markers the map draws (mapa.marcadores(): cards with `at`, the people this page
// receives, quest objectives), so what a screen reader hears is what an agent reads from `state.card`. The arithmetic is pure and
// tested (packages/client/src/cercanos-lista.ts); this file only draws it.
// Hidden to sight (`.solo-lector`) but in the reading order; its buttons are out of the Tab order until the list is opened, so a
// keyboard user does not tab through 80 invisible stops. The key (Y; T is the dash) and the bar's button «Lo cercano» open it as a panel: focus goes
// to the first row, ↑ ↓ move between rows, ← → between a row's buttons, Escape or the key again closes it and focus goes back where
// it was. Rows are updated in place and only when what they say changed (nothing is written for a still world; nothing is computed
// in a hidden tab or inside a headset), and never move under the focus. Every name goes in with textContent.
import { filasCercanas, firmaFilas, type Fila } from "../../packages/client/src/cercanos-lista.ts";
import type { Marcador, Registro } from "../../packages/client/src/mapa.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import { escribiendo } from "./escribiendo.ts";
import { anunciar } from "./paneles.ts";
import { pintarCerrar } from "./cerrar.ts";
import "./cercanos.css"; // the look of the opened panel (about 1 kB)
import { rotularBoton } from "./menu-secciones-ui.ts"; // the bar's icon, name and tooltip come from the one list of sections

type Res = { ok: boolean; why?: string };
export type OpcionesCercanos = {
  /** The map's markers and its kinds (apps/plaza/mapa-puerta.ts). Before the real map lands there are no markers: the list is empty. */
  mapa: { marcadores(): readonly Marcador[]; tipo: Registro["tipo"]; destino(): { id: string } | null; marcarDestino(id: string): boolean };
  session: { entity: number; selfPosition(alpha: number): { x: number; z: number } };
  view: { cam?: { yaw?(): number }; vr?: { active: boolean } };
  /** Wave at someone (turning towards them first): the same door as «Gente». */
  saludar?: (quien: number) => Res;
  /** The bar's button (default: made and put at the end of #barra-arriba). */
  boton?: HTMLButtonElement;
  /** Where the list goes (default: the end of <body>). */
  padre?: HTMLElement;
  /** How often it looks again (ms). */
  cadaMs?: number;
};

export const CERCANOS_MS = 1000;
const GRACIA_VUELTAS = 2;

export function montarCercanos(o: OpcionesCercanos) {
  const raiz = document.createElement("section");
  raiz.id = "cercanos"; raiz.className = "solo-lector"; raiz.setAttribute("aria-labelledby", "cercanos-h");
  const cabeza = document.createElement("header");
  const h = document.createElement("h2"); h.id = "cercanos-h"; h.tabIndex = -1; ligar(h, "textContent", "Nearby", "Lo cercano");
  const cerrarB = document.createElement("button"); cerrarB.type = "button"; cerrarB.className = "cerrar"; cerrarB.tabIndex = -1;
  cabeza.append(h, cerrarB);
  const vacio = document.createElement("p"); vacio.id = "cercanos-vacio"; ligar(vacio, "textContent", "Nothing nearby.", "No hay nada cerca.");
  const ul = document.createElement("ul"); ligar(ul, "aria-label", "People and things nearby, nearest first", "Personas y cosas cerca, de la más cercana a la más lejana");
  raiz.append(cabeza, vacio, ul);
  (o.padre ?? document.body).append(raiz);

  const boton = o.boton ?? ((): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.id = "cercanos-abrir"; b.className = "solo-icono";
    rotularBoton(b, "cercanos");
    (document.getElementById("barra-arriba") ?? document.body).appendChild(b);
    return b;
  })();
  boton.setAttribute("aria-controls", "cercanos"); boton.setAttribute("aria-expanded", "false");

  let filas: Fila[] = [], firma = "\u0000", abierto = false, volver: Element | null = null;
  const nodos = new Map<string, HTMLLIElement>();
  const botones = (li: ParentNode): HTMLButtonElement[] => [...li.querySelectorAll("button")];
  /** Buttons are reachable by a screen reader's own keys always; by Tab only while the list is open. */
  const sintonizarTab = (): void => { for (const b of ul.querySelectorAll("button")) (b as HTMLButtonElement).tabIndex = abierto ? 0 : -1; cerrarB.tabIndex = abierto ? 0 : -1; };

  // A row that vanishes (someone at the edge of what the page receives, a late snapshot) stays GRACIA_VUELTAS more rounds before it goes,
  // so the list does not jump nor drop the focus on a flicker; someone who really left goes after about two seconds.
  const memoria = new Map<string, { f: Fila; falta: number }>();
  function calcular(): Fila[] {
    if (o.session.entity < 0) return [];
    const g = actuales(), vistos = new Set(g.map((x) => x.id));
    for (const f of g) memoria.set(f.id, { f, falta: 0 });
    for (const [id, m] of memoria) if (!vistos.has(id)) { if (++m.falta > GRACIA_VUELTAS) memoria.delete(id); else g.push(m.f); }
    return g;
  }
  function actuales(): Fila[] {
    const yaw = o.view.cam?.yaw?.();
    return filasCercanas(o.mapa.marcadores(), o.session.selfPosition(1), typeof yaw === "number" && Number.isFinite(yaw) ? yaw : 0, o.mapa);
  }
  function rotular(li: HTMLLIElement, f: Fila, destinoId: string | null): void {
    (li.firstChild as HTMLElement).textContent = f.texto;
    const det = li.querySelector(".detalle") as HTMLElement; det.textContent = f.detalle; det.hidden = f.detalle === ""; // the marker's own words (an AI's card), read right after the row
    for (const b of botones(li)) {
      if (b.dataset.accion === "saludar") { const t = tx(`Wave at ${f.nombre}`, `Saludar a ${f.nombre}`); b.textContent = tx("Wave", "Saludar"); b.setAttribute("aria-label", t); b.title = t; }
      else {
        const es = destinoId === f.id, t = es ? tx(`Clear the destination: ${f.nombre}`, `Quitar el destino: ${f.nombre}`) : tx(`Mark ${f.nombre} as destination`, `Marcar destino: ${f.nombre}`);
        b.textContent = es ? tx("Clear destination", "Quitar destino") : tx("Mark destination", "Marcar destino"); b.setAttribute("aria-label", t); b.title = t; b.setAttribute("aria-pressed", String(es));
      }
    }
  }
  function fila(f: Fila): HTMLLIElement {
    const li = document.createElement("li"); li.dataset.id = f.id;
    const det = document.createElement("span"); det.className = "detalle"; det.hidden = true;
    li.append(document.createElement("span"), det);
    for (const a of f.acciones) {
      const b = document.createElement("button"); b.type = "button"; b.dataset.accion = a; b.tabIndex = abierto ? 0 : -1;
      b.addEventListener("click", () => { void pulsar(a, li.dataset.id!); });
      li.append(b);
    }
    return li;
  }
  function pulsar(a: string, id: string): void {
    const f = filas.find((x) => x.id === id);
    if (!f) return;
    if (a === "saludar") {
      if (f.quien === null || !o.saludar) return;
      const r = o.saludar(f.quien);
      if (!r.ok && r.why) anunciar(r.why);
    } else {
      const antes = o.mapa.destino()?.id === id;
      if (o.mapa.marcarDestino(id)) anunciar(antes ? tx("Destination cleared.", "Destino quitado.") : tx(`Destination: ${f.nombre}.`, `Destino: ${f.nombre}.`));
      else anunciar(tx(`${f.nombre} is no longer on the map.`, `${f.nombre} ya no está en el mapa.`));
      pintar(true);
    }
  }

  /** Looks at the world again; rewrites only what changed (`forzar`: the language or the destination changed). */
  function pintar(forzar = false): void {
    const g = calcular(), destino = o.mapa.destino()?.id ?? null, f = firmaFilas(g, destino);
    filas = g;
    if (f === firma && !forzar) return;
    firma = f;
    const enFoco = document.activeElement instanceof HTMLElement && ul.contains(document.activeElement) ? document.activeElement : null;
    const vivos = new Set(g.map((x) => x.id));
    for (const [id, li] of nodos) if (!vivos.has(id)) { if (enFoco && li.contains(enFoco)) h.focus({ preventScroll: true }); li.remove(); nodos.delete(id); }
    for (const x of g) {
      let li = nodos.get(x.id);
      if (li && botones(li).map((b) => b.dataset.accion).join() !== x.acciones.join()) { if (enFoco && li.contains(enFoco)) h.focus({ preventScroll: true }); li.remove(); li = undefined; } // its actions changed (a person became a character)
      if (!li) { li = fila(x); nodos.set(x.id, li); ul.append(li); }
      rotular(li, x, destino);
    }
    // nearest first: touch the DOM only when the order really changed, and give the focus back to the very same button if a move took it
    const orden = g.map((x) => nodos.get(x.id)!), igual = orden.length === ul.children.length && orden.every((li, i) => ul.children[i] === li);
    if (!igual) {
      ul.append(...orden);
      if (enFoco && enFoco.isConnected && document.activeElement !== enFoco) enFoco.focus({ preventScroll: true });
    }
    vacio.hidden = g.length > 0;
    sintonizarTab();
  }

  function abrirLista(): void {
    if (abierto) return;
    abierto = true;
    volver = document.activeElement === boton ? null : document.activeElement;
    raiz.classList.remove("solo-lector"); raiz.classList.add("panel-cercanos");
    boton.setAttribute("aria-expanded", "true");
    pintar(true);
    const primero = ul.querySelector("button") as HTMLButtonElement | null;
    (primero ?? h).focus({ preventScroll: true });
  }
  function cerrarLista(): void {
    if (!abierto) return;
    abierto = false;
    raiz.classList.remove("panel-cercanos"); raiz.classList.add("solo-lector");
    boton.setAttribute("aria-expanded", "false");
    sintonizarTab();
    if (volver instanceof HTMLElement && volver.isConnected && volver !== document.body) volver.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.(); // nowhere to go back to: leave the list, never keep the focus on a row that is now only for screen readers
    volver = null;
  }
  const alternar = (): void => { if (abierto) cerrarLista(); else abrirLista(); };

  // the words of the key on the button and on the close control; they follow a rebinding and a change of language
  const rotularTecla = (): void => { const k = teclas.etiqueta("cercanos"); boton.setAttribute("aria-keyshortcuts", k); };
  pintarCerrar(cerrarB, { tecla: () => teclas.etiqueta("cercanos") });
  teclas.alCambiar(rotularTecla); rotularTecla();
  alCambiarIdioma(() => { pintar(true); rotularTecla(); });

  boton.addEventListener("click", alternar);
  cerrarB.addEventListener("click", cerrarLista);
  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || !teclas.es(e, "cercanos") || !teclaLibre(e) || document.body.classList.contains("construyendo")) return;
    e.preventDefault(); alternar();
  });
  // inside the open list: Escape closes it; ↑ ↓ move between rows, ← → between the buttons of a row; nothing here reaches the world
  raiz.addEventListener("keydown", (e) => {
    if (!abierto) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrarLista(); return; }
    const k = e.key;
    if (k !== "ArrowDown" && k !== "ArrowUp" && k !== "ArrowLeft" && k !== "ArrowRight") return;
    const act = document.activeElement as HTMLButtonElement | null;
    const li = act?.closest("li");
    if (!act || !li) return;
    e.preventDefault(); e.stopPropagation();
    if (k === "ArrowLeft" || k === "ArrowRight") { const bs = botones(li), i = bs.indexOf(act) + (k === "ArrowRight" ? 1 : -1); bs[Math.max(0, Math.min(bs.length - 1, i))]?.focus(); return; }
    const filasDom = [...ul.children] as HTMLLIElement[], j = filasDom.indexOf(li) + (k === "ArrowDown" ? 1 : -1);
    const otra = filasDom[Math.max(0, Math.min(filasDom.length - 1, j))], bs = botones(otra), col = Math.max(0, botones(li).indexOf(act));
    (bs[Math.min(col, bs.length - 1)] ?? bs[0])?.focus();
  });
  // typing, touches and wheels inside the open list belong to it: never the walking joystick nor the camera
  for (const t of ["pointerdown", "wheel"]) raiz.addEventListener(t, (e) => { if (abierto) e.stopPropagation(); });

  const cada = o.cadaMs ?? CERCANOS_MS;
  const t = setInterval(() => { if (!document.hidden && !o.view.vr?.active) pintar(); }, cada);
  if (typeof t === "object" && "unref" in t) (t as { unref(): void }).unref();
  pintar();
  return {
    raiz, boton, pintar: (): void => pintar(true), lista: (): Fila[] => filas,
    abrir: abrirLista, cerrar: cerrarLista, alternar, abierto: (): boolean => abierto,
    parar: (): void => clearInterval(t),
  };
}
