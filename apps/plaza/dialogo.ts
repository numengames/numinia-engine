// J5 on the page: the conversation box. The person's name, what they say, the answers as real buttons (Tab, Enter,
// a tap, E for the first one, or the digits 1-4 while the box is open) and «Adiós» (Esc). Focus moves to the first answer so a keyboard or
// a screen reader lands in it; the line itself reaches screen readers once, through the engine's announcements (the
// polite #avisos region, V1), so the box does not repeat it. It only asks: features/misiones decides on the server.
// 2026-12-07: when the person OFFERS a quest the box becomes the quest's card, beside them at their height: «New quest»
// and its title, what they tell you, what you have to do, what you will get, and the answers (Accept / Not now) at its foot.
// Every conversation has «Listen»: the voice reads the box aloud, a light runs over the word being said, and its bar
// (play/pause, where it is, speed, X) rises into the box itself (lector.ts, its own chunk, loaded on the first «Listen»).
import { teclas } from "./teclas.ts";
import { anclar } from "./anclar.ts";
import { pintarCerrar } from "./cerrar.ts";
import { escribiendo, construyendo } from "./interactuar.ts";
import { perfil } from "./perfil-aparato.ts";
import { icono } from "./iconos.ts";
import { recompensasDe } from "./misiones.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // a phone names no key: answers without a digit
import type { Lector, EstadoLector } from "./lector.ts";

type Res = { ok: true } | { ok: false; why: string };
type Oferta = { mision: string; titulo: string; resumen: string; objetivos: string[]; premios: string };
type Dialogo = { pnj: string; nombre: string; oficio?: string; texto: string; opciones: string[]; oferta?: Oferta };
type Ctl = { dialogo(): Dialogo | null; elegir(n: number): Res; adios(): Res; estado: { ultimoRechazo: string }; alCambiar(fn: (que: "libro" | "dialogo" | "nota") => void): unknown };
type Vista = { renderer: { domElement: HTMLElement }; cam?: { modo?(): string } };
/** 11-11: the box stays beside the person who talks to you. `donde(pnj)` = that person's head on the screen (CSS px), or null
 * (behind the camera, unknown: the box goes back to its place in the stylesheet). */
type Anclaje = { donde(pnj: string): { x: number; y: number } | null };
const ANCLA_HUECO = 56, ANCLA_MARGEN = 16;
const RESUMEN_SI_MENOS_DE = 120; // characters: a shorter line than this gets the quest's summary under it // px between the person and the box; px kept from the window's edges

/** Where the box goes beside a person at `p` (screen px): on the side away from the centre (where your own character is), unless
 * it does not fit there; its top a little over their head, kept inside the window. Pure, for tests. */
export function sitioJunto(p: { x: number; y: number }, caja: { w: number; h: number }, ventana: { w: number; h: number }): { x: number; y: number } {
  const derecha = p.x >= ventana.w / 2;
  let x = derecha ? p.x + ANCLA_HUECO : p.x - ANCLA_HUECO - caja.w;
  if (x + caja.w > ventana.w - ANCLA_MARGEN) x = p.x - ANCLA_HUECO - caja.w;
  if (x < ANCLA_MARGEN) x = Math.min(p.x + ANCLA_HUECO, ventana.w - ANCLA_MARGEN - caja.w);
  const y = Math.min(Math.max(p.y - 40, ANCLA_MARGEN), ventana.h - ANCLA_MARGEN - caja.h);
  return { x: Math.round(Math.max(ANCLA_MARGEN, x)), y: Math.round(y) };
}

/** The browser can speak (the «Listen» button shows only then). */
const hayVoz = (): boolean => typeof globalThis.speechSynthesis !== "undefined" && typeof globalThis.SpeechSynthesisUtterance !== "undefined";
/** «· <1 min» / «· ~2 min»: what listening to `texto` takes at 1× (180 words a minute). */
export const minutosDe = (texto: string): string => {
  const m = (texto.trim() ? texto.trim().split(/\s+/).length : 0) / 180;
  return m < 1 ? "· <1 min" : `· ~${Math.round(m)} min`;
};

export function montarDialogo(c: Ctl, caja: HTMLElement, view: Vista, ancla?: Anclaje): void {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (clase) e.className = clase; return e; };
  const nombre = el("h2"), texto = el("p", "texto"), opciones = el("div", "opciones");
  const estado = el("p", "estado"), adios = el("button", "adios");
  // the quest's head: «New quest» and its title (only when the person offers one)
  const cabMision = el("div", "dlg-mision"), etiqueta = el("p", "dlg-etq"), titulo = el("h3", "dlg-titulo");
  cabMision.append(etiqueta, titulo); cabMision.hidden = true;
  // «Listen» and the place its bar rises into
  const escuchar = el("div", "dlg-escuchar"), leer = el("button", "dlg-leer"), barra = el("div");
  leer.type = "button"; barra.hidden = true;
  escuchar.append(leer, barra); escuchar.hidden = !hayVoz();
  // what is read: the person's words and, for a quest, what to do and what you get
  const lectura = el("div", "dlg-lectura"), detalle = el("div", "dlg-detalle");
  const resumen = el("p", "dlg-resumen"), hHacer = el("h4"), objetivos = el("ul", "dlg-objetivos"), hPremios = el("h4"), premios = el("ul", "dlg-premios");
  detalle.append(resumen, hHacer, objetivos, hPremios, premios); detalle.hidden = true;
  lectura.append(texto, detalle);
  nombre.id = "dialogo-nombre";
  adios.type = "button"; pintarCerrar(adios); // 11-11: the same X + Close + Esc as every panel
  caja.setAttribute("role", "dialog"); caja.setAttribute("aria-labelledby", "dialogo-nombre");
  caja.append(nombre, cabMision, escuchar, lectura, opciones, estado, adios);
  caja.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // a tap here is not a joystick touch
  adios.addEventListener("click", () => c.adios());

  // ---- the reader (lazy: its code and look come on the first «Listen») ----
  let lector: Lector | null = null, cargando = false;
  const pintarLeer = (e: EstadoLector = "parado"): void => {
    escuchar.hidden = !hayVoz();
    leer.hidden = e !== "parado"; // while it reads, its bar stands where the button was
    const t = tx("Listen", "Escuchar"), a = c.dialogo()?.oferta ? tx("Listen to the adventure", "Escuchar la aventura") : tx("Listen to what they say", "Escuchar lo que dice");
    // a house glyph and our own words only: nothing from the wire goes through innerHTML
    leer.innerHTML = `${icono("play-fill", 14)}<span>${t}</span><span class="dlg-min">${minutosDe(lectura.textContent ?? "")}</span>`;
    leer.setAttribute("aria-label", a); leer.title = a;
  };
  leer.addEventListener("click", () => {
    if (lector) { lector.alternar(); return; }
    if (cargando) return;
    cargando = true;
    import("./lector.ts").then((m) => {
      cargando = false;
      lector = m.crearLector({ zona: lectura, barra, titulo: () => { const d = c.dialogo(); return d?.oferta?.titulo || d?.nombre || ""; }, alCambiar: (e) => pintarLeer(e) });
      lector?.alternar();
    }).catch(() => { cargando = false; });
  });
  const callarLector = (): void => { if (lector && lector.estado() !== "parado") lector.parar(); };

  let mostrado = "", rechazoVisto = "";
  // 11-11: while a person talks to you the box stays beside them and never covers another panel (anclar.ts).
  const anclaje = ancla ? anclar(caja, () => { const d = c.dialogo(); return d ? ancla.donde(d.pnj) : null; }, () => !!c.dialogo()) : null;
  const seguir = (): void => anclaje?.seguir();
  const pintar = () => {
    const d = c.dialogo();
    if (!d) {
      callarLector();
      if (!caja.hidden) { caja.hidden = true; if (caja.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); }
      mostrado = "";
      return;
    }
    if (c.estado.ultimoRechazo !== rechazoVisto) { rechazoVisto = c.estado.ultimoRechazo; estado.textContent = rechazoVisto; }
    const firma = JSON.stringify(d);
    if (firma === mostrado) return;
    mostrado = firma;
    callarLector(); // a new line: the voice of the old one stops
    estado.textContent = "";
    nombre.textContent = d.nombre;
    if (d.oficio) { // U14 (4): the person's trade next to the name, smaller (a screen reader hears «Cosimo, Carpintero»)
      const coma = document.createElement("span"), oficio = document.createElement("span");
      coma.className = "solo-lector"; coma.textContent = ", ";
      oficio.className = "oficio"; oficio.textContent = d.oficio;
      oficio.style.cssText = "font-size:.72em;font-weight:500;opacity:.8;margin-left:.6em;text-transform:none;letter-spacing:normal";
      nombre.append(coma, oficio);
    }
    texto.textContent = d.texto;
    const o = d.oferta;
    if (o) caja.dataset.ficha = "mision"; else delete caja.dataset.ficha;
    cabMision.hidden = !o; detalle.hidden = !o;
    if (!o) { resumen.textContent = ""; objetivos.replaceChildren(); premios.replaceChildren(); } // the length shown on «Listen» counts only this line
    else {
      etiqueta.textContent = tx("New adventure", "Aventura nueva");
      titulo.textContent = o.titulo;
      // the quest's own summary only when the person said little (a long line already tells it: the card stays short)
      resumen.textContent = o.resumen && o.resumen !== d.texto && d.texto.length < RESUMEN_SI_MENOS_DE ? o.resumen : "";
      resumen.hidden = !resumen.textContent;
      hHacer.textContent = tx("What you have to do", "Lo que tienes que hacer");
      objetivos.replaceChildren(...o.objetivos.map((t) => { const li = el("li"); li.textContent = t; return li; }));
      hHacer.hidden = objetivos.hidden = !o.objetivos.length;
      const rs = recompensasDe(o.premios);
      hPremios.textContent = tx("What you will get", "Lo que recibirás");
      premios.replaceChildren(...rs.map((r) => {
        const li = el("li", r.tipo), ic = el("span", "ic"), nom = el("span"), tipo = el("small");
        ic.innerHTML = icono(r.tipo === "objeto" ? "package" : "medal", 18); // a fixed house glyph, never text from the wire
        nom.textContent = r.nombre; tipo.textContent = r.tipo === "objeto" ? tx("Item", "Objeto") : tx("Badge", "Insignia");
        nom.append(tipo); li.append(ic, nom);
        return li;
      }));
      hPremios.hidden = premios.hidden = !rs.length;
    }
    pintarLeer();
    opciones.replaceChildren(...d.opciones.map((t, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.n = String(i + 1);
      // The first option is E (the key you talk with), the last one (with two or more) is Q, the ones between keep their number; the key is
      // drawn in a box like the bottom bar's badges, and a phone shows no keys.
      const tecla = esMovil(perfil().clase) ? "" : teclaDeOpcion(i, d.opciones.length);
      if (tecla) { const k = document.createElement("kbd"); k.textContent = tecla; k.style.cssText = KBD; b.append(k); }
      b.append(t);
      b.style.display = "flex"; b.style.alignItems = "center";
      b.addEventListener("click", () => c.elegir(i + 1));
      return b;
    }));
    caja.hidden = false;
    seguir();
    ((opciones.firstElementChild as HTMLElement | null) ?? adios).focus({ preventScroll: true });
  };
  rechazoVisto = c.estado.ultimoRechazo;
  c.alCambiar((que) => { if (que === "dialogo") pintar(); });
  addEventListener("keydown", (e) => {
    if (caja.hidden || e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || construyendo(view)) return;
    if (e.code === "Escape") { e.preventDefault(); c.adios(); return; }
    if (teclas.es(e, "usar")) { e.preventDefault(); c.elegir(1); return; } // the key you talked with goes on (Continuar / Aceptar)
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (n) { e.preventDefault(); c.elegir(Number(n[1])); }
  });
  montarTeclaQ(c, caja, view);
}
// Q = the last option (reject / no). Caught first (capture) and stopped while a conversation is open: Q also opens the microphone
// (voz.ts) and drops what you hold, and neither may fire while you answer.
export function montarTeclaQ(c: Pick<Ctl, "dialogo" | "elegir">, caja: HTMLElement, view: Vista): void {
  addEventListener("keydown", (e) => {
    if (!teclas.es(e, "soltar") || caja.hidden || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || construyendo(view)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const n = c.dialogo()?.opciones.length ?? 0;
    if (!e.repeat && n >= 2) c.elegir(n);
  }, true);
}

/** The key drawn on option i of n: E the first, Q the last (n >= 2), the number for the ones between. */
export const teclaDeOpcion = (i: number, n: number): string => (i === 0 ? "E" : n >= 2 && i === n - 1 ? "Q" : String(i + 1));
const KBD = "display:inline-flex;align-items:center;justify-content:center;min-width:1.6em;height:1.6em;margin-right:.6em;padding:0 .35em;border:1px solid currentColor;border-radius:5px;font:600 12px/1 'Geist Mono',ui-monospace,monospace;opacity:.9;flex:none";
