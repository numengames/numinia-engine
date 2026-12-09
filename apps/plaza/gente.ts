// gente (N16 → rediseño v2, ux2-gente): «Gente» (L) — your friends and who is here now, and the sheet of the person
// you pick: their portrait, where they are and what they do, «Ir a su lado» (features/teletransporte: the server checks
// the world allows it, finds a free spot and moves you; the light is packages/render/src/teletransporte.ts),
// «Mensaje», «Saludar», and apart from those, «Silenciar», «Bloquear», «Denunciar», «Quitar de amigos».
// 17-10, camino A: presence of now, no account — so the friends list lives IN THIS BROWSER (apps/plaza/amigos.ts,
// localStorage numinia.amigos, keyed by the tag of each person's identity the server sends with the list) and the panel
// says so in small print. The chat has no private messages: «Mensaje» opens the chat with «@Nombre » written. Silencing
// is this page's (apps/plaza/voz.ts drops their frames); blocking is the server's /bloquear (by identity: you stop
// reading and hearing them; it survives a reload); a report is /denunciar (packages/server/src/roles-mundo.ts: whoever
// moderates hears it, and it is kept for them). There are no invitations in the engine, so there is no such tab.
// Also: «Dejarme encontrar» and, for owners and whoever directs, «Permitir en este mundo». A click on someone in the
// world opens their small card (gente-tarjeta.ts), whose «Ver ficha» opens this panel on them. In VR the HTML panel is
// not drawn: the chat's /ir <nombre> does the same from a headset.
// Every name and text a person typed goes in with textContent; innerHTML only ever receives the house icons (constants).
import type { Cambio, Persona } from "../../features/teletransporte/client.ts";
import { crearDialogo, anunciar } from "./paneles.ts";
import { icono } from "./iconos.ts";
import {
  CLAVE_AMIGOS, CLAVE_SILENCIADOS, CLAVE_BLOQUEADOS, leerAmigos, escribirAmigos, leerMarcas, escribirMarcas, anadir, quitar,
  buscar, claveDe, normal, fusionar, filtrar, haceTexto, fechaTexto, distanciaTexto, type Amigo, type Conectado,
} from "./amigos.ts";
import { montarTarjeta } from "./gente-tarjeta.ts";
import { el, botonCon, crearBotonGente, luzEl, ojosEl, retrato, insigniaBaculo, insigniaBurbuja, type Res, type Mirada, type Elegido, type Acciones } from "./gente-comun.ts";
import type { IAPublica } from "../../features/ia/feature.ts";
import { cuentaGente, fichaIA, luzEscucha, sinMarca, subIA, textos } from "./gente-ia.ts";
import { tx, ligar, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";
export type { Res, Mirada, Elegido, Acciones };

type Orden = (texto: string) => Res;
type Viajar = {
  estado: { gente: Persona[]; todos: number; puede: boolean; encontrable: boolean; viaje: { ok: boolean; texto: string } | null };
  activo(): boolean; foto(): boolean;
  pedirGente(): Res;
  ir(quien: number): Res;
  encontrable(si: boolean): Res;
  permitir(si: boolean): Res;
  alCambiar(f: (q: Cambio) => void): () => void;
};
export type OpcionesGente = {
  viajar: Viajar; barra: HTMLElement | null; orden?: Orden;
  /** The bar's button when the façade already made it (gente-puerta.ts); else this makes it. */
  boton?: HTMLButtonElement;
  /** The world's name, for «En <mundo>». */
  mundo?: () => string;
  mirada?: Mirada;
  /** ia-visible: the public card of each AI (features/ia/client.ts iaPagina). Without it every player is a person. */
  ia?: { de(quien: number): IAPublica | null; alCambiar(f: () => void): () => void };
  /** ia-llamar S11: «Hablar con ella» (llamar-ia.ts): whether this AI takes calls by button, and the box that makes the call. */
  llamar?: { puede(quien: number): boolean; hablar(quien: number): { ok: boolean; why?: string } };
  /** A beacon where this person is now (the map's marker, the column of light): what «Ir hacia ella» does when trips are off in this world. */
  baliza?: (quien: number, texto: string) => Res;
  /** The page's language for the AI texts (default es). */
  idioma?: () => string;
  voz?: { silenciar(quien: number, si: boolean): void; silenciado(quien: number): boolean };
  /** Opens the chat box with this text written. */
  chat?: (texto: string) => void;
  /** Wave at them (turning towards them first). */
  saludar?: (quien: number) => Res;
  /** Where a person is on the screen (for the card beside them). */
  vista?: { personaEnPantalla(id: number): { x: number; y: number; m: number } | null };
  /** Where the portraits live (default "/retratos/": apps/plaza/public/retratos/<id>-busto.webp, -cuerpo.webp). */
  retratos?: string;
  ahora?: () => number;
};

/** While open, the list is asked again this often (people come and go). */
export const REFRESCO_MS = 5000;
/** The longest report reason the page sends (the chat line, with «/denunciar Nombre », stays under 200 bytes). */
export const MOTIVO_MAX = 120;

export function montarGente(o: OpcionesGente) {
  const { viajar } = o;
  const ahora = o.ahora ?? (() => Date.now());
  const base = o.retratos ?? "/retratos/";
  const mundo = () => o.mundo?.() || tx("this world", "este mundo");
  // ---- what this browser keeps: friends, and whom you silenced or blocked (by the same key as a friend) ----
  const leer = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
  const escribir = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: only for this visit */ } };
  let amigos: Amigo[] = leerAmigos(leer(CLAVE_AMIGOS));
  const silenciados = leerMarcas(leer(CLAVE_SILENCIADOS)), bloqueados = leerMarcas(leer(CLAVE_BLOQUEADOS));
  const guardarAmigos = () => escribir(CLAVE_AMIGOS, escribirAmigos(amigos));
  const guardarMarcas = () => { escribir(CLAVE_SILENCIADOS, escribirMarcas(silenciados)); escribir(CLAVE_BLOQUEADOS, escribirMarcas(bloqueados)); };

  const boton = o.boton ?? crearBotonGente(o.barra); // t_45ef2f70: the façade (gente-puerta.ts) makes the button at once and hands it over

  let reloj = 0;
  const panel = crearDialogo({ id: "gente", titulo: () => tx("People", "Gente"), tecla: "Tab", accion: "gente", boton,
    alAbrir: () => { pintar(); pedir(); reloj = window.setInterval(pedir, REFRESCO_MS); },
    alCerrar: () => { clearInterval(reloj); } });
  // «Añadir amigo» lives in the panel's own foot (the frame owns the header: title, Esc and close)
  const anadirB = botonCon("user-plus", "", "silencioso gente-anadir");
  ligar(anadirB.querySelector("span")!, "textContent", "Add friend", "Añadir amigo");
  alCambiarIdioma(() => { const h2 = document.getElementById("gente-titulo"); if (h2) h2.textContent = tx("People", "Gente"); }); // the panel title follows the language
  anadirB.id = "gente-anadir";

  // tabs: a slim switch between the two lists
  type Pestana = "amigos" | "aqui";
  let pestana: Pestana = amigos.length ? "amigos" : "aqui";
  const tabs = el("div", { className: "gente-pestanas" });
  tabs.setAttribute("role", "tablist"); ligar(tabs, "aria-label", "People lists", "Listas de gente");
  const tab = (id: Pestana) => { const b = el("button", { type: "button", id: `gente-tab-${id}` }); b.setAttribute("role", "tab"); b.addEventListener("click", () => { pestana = id; pintar(); }); return b; };
  const tabAmigos = tab("amigos"), tabAqui = tab("aqui");
  tabs.append(tabAmigos, tabAqui);

  // one column (384×560): search, tabs, the list (the row you pick opens its actions in place), options, small print, foot
  const buscarI = el("input", { type: "search", id: "gente-buscar", autocomplete: "off" });
  ligar(buscarI, "placeholder", "Search by name", "Buscar por nombre"); ligar(buscarI, "aria-label", "Search by name", "Buscar por nombre");
  buscarI.maxLength = 40;
  const buscarC = el("label", { className: "gente-buscar" }); buscarC.innerHTML = icono("magnifying-glass", 18); buscarC.append(buscarI); // constants only
  const lista = el("div", { className: "gente-lista" });
  lista.setAttribute("role", "list");
  const encontrable = el("input", { type: "checkbox", id: "gente-encontrable" });
  const permitir = el("input", { type: "checkbox", id: "gente-permitir" });
  const filaPermitir = el("label", { className: "opcion" }, permitir, ligar(el("span"), "textContent", " Allow going next to others in this world", " Permitir ir junto a otros en este mundo"));
  filaPermitir.htmlFor = "gente-permitir";
  const filaEncontrable = el("label", { className: "opcion" }, encontrable, ligar(el("span"), "textContent", " Let people find me", " Dejarme encontrar"));
  filaEncontrable.htmlFor = "gente-encontrable";
  ligar(filaEncontrable, "title", "Appear in everyone else's «Here now» list", "Salir en la lista «Aquí ahora» de los demás");
  const letra = el("p", { className: "gente-letra" });
  ligar(letra, "textContent", "Your friends are kept in this browser.", "Tus amigos se guardan en este navegador.");
  ligar(letra, "title", "In another browser, or a private window, the list starts empty.", "En otro navegador, o en una ventana privada, la lista empieza vacía.");
  const opciones = el("div", { className: "gente-opciones" }, filaEncontrable, filaPermitir, letra);
  const estadoP = el("p", { className: "estado" });
  estadoP.setAttribute("role", "status"); estadoP.setAttribute("aria-live", "polite");
  const cuenta = el("span", { className: "gente-cuenta" });
  const pie = el("div", { className: "gente-pie" }, anadirB, cuenta);
  const cuerpoG = el("div", { className: "gente-cuerpo" }, buscarC, tabs, lista, opciones, estadoP, pie);
  panel.cuerpo.append(cuerpoG);
  panel.dialog.classList.add("gente-panel");
  // the look (gente.css) is a side chunk; under node there is no CSS and it does not matter. A panel asked for before the look has landed waits for it.
  let estiloListo = false, pideAbrir = false;
  void import("./gente-estilo.ts").catch(() => null).then(() => { estiloListo = true; if (pideAbrir) { pideAbrir = false; panel.abrir(); } });
  const abrirPanel = (): void => { if (estiloListo) panel.abrir(); else pideAbrir = true; };

  const decir = (t: string) => { estadoP.textContent = t; if (!panel.abierto) anunciar(t); };
  const pedir = () => { const r = viajar.pedirGente(); if (!r.ok && r.why) estadoP.textContent = r.why; };

  // ---- people ----
  const txIA = () => textos(o.idioma?.());
  const iaDe = (quien: number): IAPublica | null => o.ia?.de(quien) ?? null;
  const conectados = (): Conectado[] => viajar.estado.gente.map((p) => ({ quien: p.quien, nombre: p.nombre, huella: p.huella || undefined, avatar: o.mirada?.avatar(p.quien)?.id ?? null }));
  const deConectado = (p: Conectado): Elegido => ({ quien: p.quien, nombre: p.nombre, huella: p.huella, avatar: o.mirada?.avatar(p.quien) ?? (p.avatar ? { id: p.avatar, nombre: "" } : null), ia: iaDe(p.quien) });
  /** Someone by entity: from the «Gente» list (with their tag) or, if they are not listed, by the name over their head. */
  const porQuien = (quien: number): Elegido | null => {
    const p = viajar.estado.gente.find((g) => g.quien === quien);
    if (p) return deConectado({ quien, nombre: p.nombre, huella: p.huella || undefined });
    const n = o.mirada?.nombre(quien);
    return n ? { quien, nombre: n, avatar: o.mirada?.avatar(quien) ?? null, ia: iaDe(quien) } : null;
  };
  let elegido: { quien: number | null; clave: string } | null = null;
  /** The one picked, as it is now (a friend who just came in has an entity; one who left has none). */
  function actual(): Elegido | null {
    if (!elegido) return null;
    const e = elegido;
    const f = fusionar(amigos, conectados(), ahora());
    const amigo = f.conectados.find((x) => x.amigo.clave === e.clave);
    if (amigo) return deConectado(amigo.persona);
    if (e.quien !== null) { const p = porQuien(e.quien); if (p) return p; }
    const off = amigos.find((a) => a.clave === e.clave);
    return off ? { quien: null, nombre: off.nombre, avatar: off.avatar ? { id: off.avatar, nombre: "" } : null } : null;
  }
  const claveDeElegido = (p: Elegido): string => { const a = buscar(amigos, p); return a ? a.clave : claveDe(p); };
  const noEsta = (p: Elegido): Res => ({ ok: false, why: tx(`${p.nombre} is not online right now.`, `${p.nombre} no está conectado ahora.`) });

  // ---- the actions (the panel's buttons and the card's) ----
  const acciones: Acciones = {
    esAmigo: (p) => buscar(amigos, p),
    silenciado: (p) => silenciados.has(claveDeElegido(p)) || (p.quien !== null && !!o.voz?.silenciado(p.quien)),
    bloqueado: (p) => bloqueados.has(claveDeElegido(p)),
    ir(p) {
      if (p.quien === null) return noEsta(p);
      if (p.ia && !viajar.activo()) { // an AI where trips are off: a beacon at its place, to walk there
        const b = o.baliza?.(p.quien, sinMarca(p.nombre)) ?? { ok: false, why: txIA().sinPosicion };
        decir(b.ok ? `${txIA().vasConBaliza}: ${sinMarca(p.nombre)}.` : (b.why ?? txIA().sinPosicion));
        if (b.ok) { panel.cerrar(); tarjeta.cerrar(); }
        return b;
      }
      const r = viajar.ir(p.quien);
      if (!r.ok) { decir(r.why ?? tx("Could not do it.", "No se pudo.")); return r; }
      decir(tx(`Going to ${p.nombre}…`, `Vas con ${p.nombre}…`)); panel.cerrar(); tarjeta.cerrar();
      return r;
    },
    puedeHablar: (p) => p.quien !== null && !!p.ia && !!o.llamar?.puede(p.quien),
    hablar(p) {
      if (p.quien === null || !p.ia || !o.llamar) return { ok: false, why: txIA().noSePuede };
      panel.cerrar(); tarjeta.cerrar();
      return o.llamar.hablar(p.quien);
    },
    mensaje(p) {
      if (!o.chat) return { ok: false, why: tx("There is no chat on this page.", "No hay chat en esta página.") };
      panel.cerrar(); tarjeta.cerrar();
      o.chat(`@${p.nombre} `);
      return { ok: true };
    },
    saludar(p) {
      if (p.quien === null || !o.saludar) return noEsta(p);
      const r = o.saludar(p.quien);
      decir(r.ok ? tx(`You wave at ${p.nombre}.`, `Saludas a ${p.nombre}.`) : (r.why ?? tx("Could not do it.", "No se pudo.")));
      return r;
    },
    anadir(p) {
      if (buscar(amigos, p)) return { ok: true };
      if (p.quien === null) return { ok: false, why: tx("You can only add someone who is online.", "Solo puedes añadir a alguien conectado.") };
      if (p.ia) return { ok: false, why: tx("An AI cannot be saved as a friend.", "Una IA no se guarda en los amigos.") };
      amigos = anadir(amigos, { quien: p.quien, nombre: p.nombre, huella: p.huella, avatar: p.avatar?.id ?? null }, ahora());
      guardarAmigos();
      decir(tx(`${p.nombre} is now in your friends (in this browser).`, `${p.nombre} está en tus amigos (en este navegador).`));
      if (elegido && elegido.quien === p.quien) elegido.clave = claveDe(p);
      pintar(); tarjeta.repintar();
      return { ok: true };
    },
    quitar(p) {
      const a = buscar(amigos, p); if (!a) return { ok: true };
      amigos = quitar(amigos, a.clave); guardarAmigos();
      decir(tx(`${p.nombre} is no longer in your friends.`, `${p.nombre} ya no está en tus amigos.`));
      if (p.quien === null) elegido = null; else if (elegido) elegido.clave = claveDe(p);
      pintar(); tarjeta.repintar();
      return { ok: true };
    },
    silenciar(p) {
      if (p.quien === null) return noEsta(p);
      const k = claveDeElegido(p), esta = acciones.silenciado(p);
      o.voz?.silenciar(p.quien, !esta);
      if (esta) silenciados.delete(k); else silenciados.set(k, p.nombre);
      guardarMarcas();
      decir(esta ? tx(`You hear ${p.nombre}'s voice again.`, `Vuelves a oír la voz de ${p.nombre}.`) : tx(`You no longer hear ${p.nombre}'s voice (only you; they are not told).`, `Ya no oyes la voz de ${p.nombre} (solo tú; no se le avisa).`));
      pintar(); tarjeta.repintar();
      return { ok: true };
    },
    bloquear(p) {
      if (p.quien === null || !o.orden) return noEsta(p);
      const k = claveDeElegido(p), esta = bloqueados.has(k);
      const r = o.orden(`/${esta ? "desbloquear" : "bloquear"} ${p.nombre}`); // i18n-ok: chat command, not text
      if (!r.ok) { decir(r.why ?? tx("Could not do it.", "No se pudo.")); return r; }
      if (esta) bloqueados.delete(k); else bloqueados.set(k, p.nombre);
      guardarMarcas();
      decir(esta ? tx(`You read and hear ${p.nombre} again.`, `Vuelves a leer y oír a ${p.nombre}.`) : tx(`You no longer read or hear ${p.nombre}; others still do. They are not told.`, `Ya no lees ni oyes a ${p.nombre}; los demás sí. No se le avisa.`));
      pintar(); tarjeta.repintar();
      return { ok: true };
    },
    denunciar(p) { if (p.quien !== null && o.orden) abrirDenuncia(p); },
    verFicha(p) {
      tarjeta.cerrar();
      const a = buscar(amigos, p);
      elegido = { quien: p.quien, clave: a ? a.clave : claveDe(p) };
      pestana = a ? "amigos" : "aqui";
      if (panel.abierto) pintar(); else abrirPanel();
    },
  };

  // ---- the report form: a small dialog over everything ----
  const den = el("dialog", { id: "gente-denuncia", className: "panel-j5" });
  den.setAttribute("aria-labelledby", "gente-denuncia-titulo");
  const denT = el("h2", { id: "gente-denuncia-titulo" });
  const denTexto = el("textarea", { id: "gente-denuncia-motivo", rows: 3, maxLength: MOTIVO_MAX });
  ligar(denTexto, "placeholder", "What happened", "Qué ha pasado"); ligar(denTexto, "aria-label", "What happened", "Qué ha pasado");
  const denEnviar = botonCon("flag", "", "peligro"); ligar(denEnviar.querySelector("span")!, "textContent", "Send report", "Enviar aviso"); denEnviar.id = "gente-denuncia-enviar";
  const denCancelar = ligar(el("button", { type: "button" }), "textContent", "Cancel", "Cancelar");
  const denNota = ligar(el("p", { className: "gente-letra" }), "textContent", "Whoever moderates this world reads it: now if they are online, otherwise when they next join. The other person is not told.", "Lo lee quien modera este mundo: ahora si está conectado y, si no, al entrar. A la otra persona no se le avisa.");
  const denEstado = el("p", { className: "estado" }); denEstado.setAttribute("role", "status");
  den.append(el("header", {}, denT), el("div", { className: "cuerpo" }, denTexto, denNota, el("div", { className: "gente-botones" }, denEnviar, denCancelar), denEstado));
  document.body.appendChild(den);
  let denuncia: Elegido | null = null;
  function abrirDenuncia(p: Elegido): void {
    denuncia = p; denT.textContent = tx(`Report ${p.nombre}`, `Denunciar a ${p.nombre}`); denTexto.value = ""; denEstado.textContent = "";
    tarjeta.cerrar();
    den.showModal(); denTexto.focus();
  }
  denCancelar.addEventListener("click", () => den.close());
  denEnviar.addEventListener("click", () => {
    const motivo = denTexto.value.replace(/\s+/g, " ").trim();
    if (!denuncia || !o.orden) return;
    if (!motivo) { denEstado.textContent = tx("Write what happened.", "Escribe qué ha pasado."); denTexto.focus(); return; }
    const r = o.orden(`/denunciar ${denuncia.nombre} ${motivo}`);
    if (!r.ok) { denEstado.textContent = r.why ?? tx("Could not send it.", "No se pudo enviar."); return; }
    den.close(); decir(tx(`Report sent about ${denuncia.nombre}. Thank you.`, `Aviso enviado sobre ${denuncia.nombre}. Gracias.`));
  });
  den.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch

  // ---- drawing ----
  /** Put `hijos` in `caja` only when they differ from what is there: the list refreshes every few seconds and on every
   * change of anybody, and a row swapped under the pointer loses the click (and the focus) for nothing. */
  const pintado = new WeakMap<HTMLElement, string>();
  function poner(caja: HTMLElement, ...hijos: HTMLElement[]): void {
    const firma = hijos.map((h) => h.outerHTML).join("");
    if (pintado.get(caja) === firma && caja.childElementCount === hijos.length) return;
    pintado.set(caja, firma);
    caja.replaceChildren(...hijos);
  }
  /** Within this many metres someone is «near» (the list's first group). */
  const CERCA_M = 40;
  const distancia = (quien: number | null): number | null => (quien === null ? null : o.mirada?.distancia(quien) ?? null);
  /** One row: a marker (near / in the world / not here), the name, where they are, small tags and the distance; the picked one opens its actions right under it. */
  function fila(p: Elegido, sub: string, conectado: boolean, clave: string, amigoTag = false): HTMLElement {
    const sel = !!elegido && (elegido.clave === clave || (p.quien !== null && elegido.quien === p.quien));
    const d = conectado ? distancia(p.quien) : null, cerca = d !== null && d <= CERCA_M;
    const b = el("button", { type: "button", className: `gente-fila${conectado ? "" : " fuera"}` });
    b.setAttribute("aria-current", sel ? "true" : "false"); b.setAttribute("aria-expanded", String(sel));
    b.setAttribute("aria-label", `${p.ia ? `${sinMarca(p.nombre)}, ${txIA().marca}` : p.nombre}, ${conectado ? tx("online", "conectado") : tx("offline", "desconectado")}, ${sub}`);
    // an AI: its name without the server's « · IA» and a tag that says it; asleep, its row goes dim
    const nombreL = el("b", { textContent: p.ia ? sinMarca(p.nombre) : p.nombre });
    const conBaculo = conectado && p.quien !== null && !!o.mirada?.baculo?.(p.quien);
    const enBurbuja = conectado && p.quien !== null ? o.mirada?.burbuja?.(p.quien) ?? null : null;
    const marca = el("span", { className: `ge-marca ${conectado ? (cerca ? "ge-m-cerca" : "ge-m-mundo") : "ge-m-fuera"}` }); marca.setAttribute("aria-hidden", "true");
    const etiqueta = (ic: string, t: string, clase = ""): HTMLElement => { const e = el("span", { className: `ge-tag${clase ? ` ${clase}` : ""}` }); e.innerHTML = icono(ic, 14); e.append(t); return e; }; // the icon is a constant
    const tags: HTMLElement[] = [];
    if (p.ia) tags.push(etiqueta("robot", txIA().marca, "agente"));
    if (amigoTag) tags.push(etiqueta("user", tx("Friend", "Amigo")));
    if (conectado && acciones.silenciado(p)) tags.push(etiqueta("prohibit", tx("Muted", "Silenciado")));
    if (conectado && acciones.bloqueado(p)) tags.push(etiqueta("prohibit", tx("Blocked", "Bloqueado")));
    const nom = el("span", { className: "ge-nom" }, nombreL, ...(conBaculo ? [insigniaBaculo()] : []), ...(enBurbuja ? [insigniaBurbuja(enBurbuja)] : []));
    const txt = el("span", { className: "textos" }, nom, el("span", { className: "sub" }, el("span", { textContent: sub }), ...tags));
    const dist = el("span", { className: "ge-dist", textContent: d === null ? "—" : `${Math.max(1, Math.round(d))} m` });
    b.append(marca, txt, dist);
    if (p.ia) b.dataset.ia = p.ia.estado;
    b.addEventListener("click", () => { elegido = sel ? null : { quien: p.quien, clave }; pintar(); lista.querySelector(".gente-fila[aria-expanded=\"true\"]")?.parentElement?.scrollIntoView({ block: "nearest" }); });
    const li = el("div", { className: "gente-item" }, b, ...(sel ? [ficha(p)] : []));
    li.setAttribute("role", "listitem");
    if (p.quien !== null) li.dataset.quien = String(p.quien);
    li.dataset.clave = clave;
    return li;
  }
  /** A group heading: the stepped rule (CSS), the name, a hairline and the count (CSS `data-n`). */
  const seccion = (t: string, n: number) => { const s = el("div", { className: "gente-seccion" }, el("span", { textContent: t }), el("i")); s.dataset.n = String(n); return s; };
  const donde = (quien: number): string => { const d = o.mirada?.distancia(quien); return d !== null && d !== undefined && d <= CERCA_M ? tx("nearby", "aquí cerca") : tx("in the world", "en el mundo"); };
  const porDistancia = <T extends Conectado>(xs: T[]): T[] => xs.map((x, i) => ({ x, i, d: distancia(x.quien) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9) || a.i - b.i).map((v) => v.x);

  function pintarLista(): void {
    const q = buscarI.value, t = ahora();
    const f = fusionar(amigos, conectados(), t);
    if (f.cambio) { amigos = f.lista; guardarAmigos(); }
    const g = viajar.estado.gente;
    tabAmigos.textContent = tx(`Friends · ${amigos.length}`, `Amigos · ${amigos.length}`);
    // «Aquí ahora · 5 personas · 2 IAs»: the AIs are counted apart (and left out when there are none)
    const nIAs = g.filter((p) => iaDe(p.quien)).length;
    const nPers = Math.max(viajar.estado.todos, g.length) - nIAs;
    tabAqui.textContent = tx(`Here now · ${nPers} ${nPers === 1 ? "person" : "people"}${nIAs ? ` · ${nIAs} ${nIAs === 1 ? "AI" : "AIs"}` : ""}`, `Aquí ahora · ${cuentaGente(nPers, nIAs, "es")}`);
    const cercanos = g.filter((p) => { const d = distancia(p.quien); return d !== null && d <= CERCA_M; }).length;
    cuenta.textContent = tx(`${cercanos} nearby · ${Math.max(viajar.estado.todos, g.length)} in total`, `${cercanos} cerca · ${Math.max(viajar.estado.todos, g.length)} en total`);
    for (const [b, id] of [[tabAmigos, "amigos"], [tabAqui, "aqui"]] as const) { b.setAttribute("aria-selected", String(pestana === id)); b.tabIndex = pestana === id ? 0 : -1; }
    const filas: HTMLElement[] = [];
    if (pestana === "amigos") {
      const on = filtrar(f.conectados.map((x) => ({ ...x, nombre: x.persona.nombre })), q), off = filtrar(f.desconectados, q);
      if (!amigos.length) filas.push(el("p", { className: "vacio", textContent: tx("You have no saved friends yet. Pick someone in «Here now» and press «Add friend».", "Aún no tienes amigos guardados. Elige a alguien en «Aquí ahora» y pulsa «Añadir amigo».") }));
      if (on.length) { filas.push(seccion(tx("Online", "Conectados"), on.length)); for (const x of on) filas.push(fila(deConectado(x.persona), donde(x.persona.quien), true, x.amigo.clave)); }
      if (off.length) { filas.push(seccion(tx("Offline", "Desconectados"), off.length)); for (const a of off) filas.push(fila({ quien: null, nombre: a.nombre, avatar: a.avatar ? { id: a.avatar, nombre: "" } : null }, haceTexto(a.visto, t), false, a.clave)); }
      if (amigos.length && !on.length && !off.length) filas.push(el("p", { className: "vacio", textContent: tx("Nobody has that name.", "Nadie se llama así.") }));
    } else {
      const lst = porDistancia(filtrar(conectados(), q));
      if (!g.length) filas.push(el("p", { className: "vacio", textContent: tx("There is nobody else online in this world right now.", "No hay nadie más conectado ahora en este mundo.") }));
      else if (!lst.length) filas.push(el("p", { className: "vacio", textContent: tx("Nobody has that name.", "Nadie se llama así.") }));
      // two groups, nearest first; the AIs sit in them with their tag
      const grupo = (titulo: string, xs: Conectado[]) => {
        if (!xs.length) return;
        filas.push(seccion(titulo, xs.length));
        for (const p of xs) {
          const a = buscar(amigos, p), d = distancia(p.quien), ia = iaDe(p.quien);
          const sub = ia ? subIA(ia, d === null ? "" : distanciaTexto(d), o.idioma?.()) : donde(p.quien);
          filas.push(fila(deConectado(p), sub, true, a ? a.clave : claveDe(p), !!a));
        }
      };
      grupo(tx("Near you", "Cerca de ti"), lst.filter((p) => { const d = distancia(p.quien); return d !== null && d <= CERCA_M; }));
      grupo(tx("In this world", "En este mundo"), lst.filter((p) => { const d = distancia(p.quien); return !(d !== null && d <= CERCA_M); }));
      if (viajar.estado.todos > g.length) filas.push(el("p", { className: "vacio", textContent: tx(`And ${viajar.estado.todos - g.length} more.`, `Y ${viajar.estado.todos - g.length} más.`) }));
    }
    // a refresh must not drop the focus of whoever is on a row or an action
    const foco = document.activeElement instanceof HTMLElement && lista.contains(document.activeElement) ? document.activeElement : null;
    const marcaFoco = foco ? (foco.id ? `#${foco.id}` : foco.classList.contains("gente-fila") ? `[data-clave="${foco.parentElement?.dataset.clave ?? ""}"] > .gente-fila` : "") : "";
    poner(lista, ...filas);
    if (marcaFoco) { try { lista.querySelector<HTMLElement>(marcaFoco)?.focus({ preventScroll: true }); } catch { /* an odd key: the focus simply stays where it falls */ } }
  }

  /** What opens under the picked row: the portrait, how far and what they do, the main actions; the delicate ones apart. */
  function ficha(p: Elegido): HTMLElement {
    const amigo = buscar(amigos, p), con = p.quien !== null, t = txIA(), ia = p.ia ? fichaIA(p.nombre, p.ia, o.idioma?.()) : null;
    const linea = [amigo ? tx(`Your friend since ${fechaTexto(amigo.desde, ahora())}`, `En tus amigos desde el ${fechaTexto(amigo.desde, ahora())}`) : "", p.avatar?.nombre ?? ""].filter(Boolean).join(" · ");
    // an AI: its state chip; who answers for it and what it may do under the name
    const chipIA = ia ? el("span", { className: "marca-ia", textContent: ia.marca }) : null;
    const chipEstado = ia ? el("span", { className: `chip${ia.estado === "activa" ? " ok" : ""}` }, ...(ia.estado === "activa" ? [el("span", { className: "punto" })] : []), ia.estadoTexto) : null;
    const datos = el("div", { className: "gente-datos" }, ...(chipIA && chipEstado ? [el("div", { className: "gente-titulo" }, chipIA, chipEstado)] : []), el("p", { className: "sub", textContent: ia ? "" : linea }));
    if (ia && p.ia) {
      const luz = luzEscucha(p.ia, o.idioma?.());
      datos.append(el("p", { className: "ia-dato" }, el("span", { className: "k", textContent: ia.respondeEtiqueta }), el("b", { textContent: ia.respondeValor })), el("p", { className: `ia-dato${ia.construye ? "" : " no"}`, textContent: ia.construyeTexto }), ojosEl(ia.ojos, true), luzEl(luz));
    }
    // «Ahora»: what they do (when the page knows) and how far
    const ahoraS = el("section", { className: "gente-ahora" });
    if (con) {
      const que = o.mirada?.actividad(p.quien!), d = o.mirada?.distancia(p.quien!);
      const dist = d === null || d === undefined ? "" : d < 2 ? tx("right next to you", "a tu lado") : tx(`${Math.round(d)} m from you`, `a ${Math.round(d)} m de ti`);
      ahoraS.append(el("p", { textContent: [que, dist].filter(Boolean).join(" · ") || tx(`In ${mundo()}`, `En ${mundo()}`) }));
    } else ahoraS.append(el("p", { textContent: amigo ? tx(`Offline · seen ${haceTexto(amigo.visto, ahora())}`, `Desconectado · visto ${haceTexto(amigo.visto, ahora())}`) : tx("Offline", "Desconectado") }));
    // the main actions
    const ir = botonCon("navigation-arrow", ia ? t.ir : tx("Go to them", "Ir a su lado"), "principal"); ir.id = "gente-ir";
    ir.disabled = !con || (!viajar.activo() && !ia); // an AI always has the beacon to fall back on
    ir.title = !con ? tx("Not online right now", "No está conectado ahora") : ia ? (viajar.activo() ? t.irTitulo : t.irBaliza) : viajar.activo() ? tx(`Go next to ${p.nombre}`, `Ir junto a ${p.nombre}`) : tx("Going next to others is turned off in this world", "En este mundo no se puede ir junto a otros: lo han apagado");
    ir.setAttribute("aria-label", ia ? `${t.irAria} ${ia.nombre}` : tx(`Go next to ${p.nombre}`, `Ir junto a ${p.nombre}`));
    ir.addEventListener("click", () => acciones.ir(p));
    const msg = botonCon("chat-text", tx("Message", "Mensaje")); msg.id = "gente-mensaje"; msg.disabled = !o.chat || !con;
    msg.title = tx("Opens the chat with their name written in (people nearby read the chat)", "Abre el chat con su nombre escrito (el chat lo leen quienes están cerca)");
    msg.addEventListener("click", () => acciones.mensaje(p));
    const sal = botonCon("hand-waving", tx("Wave", "Saludar")); sal.id = "gente-saludar"; sal.disabled = !o.saludar || !con;
    sal.title = tx("You turn towards them and wave", "Te giras hacia esa persona y saludas con la mano");
    sal.addEventListener("click", () => acciones.saludar(p));
    const hab = ia && acciones.puedeHablar?.(p) ? botonCon("chat-circle-dots", t.hablar, "principal") : null;
    if (hab) { hab.id = "gente-hablar"; hab.title = t.hablarTitulo; hab.setAttribute("aria-label", `${t.hablarAria} ${ia!.nombre}`); hab.addEventListener("click", () => acciones.hablar?.(p)); ir.classList.remove("principal"); }
    const principales = el("div", { className: "gente-botones" }, ...(ia ? [...(hab ? [hab] : []), ir, sal] : [ir, msg, sal])); // nothing reads a private note to an AI yet: no «Mensaje»
    // apart: the delicate ones
    const s = acciones.silenciado(p), b = acciones.bloqueado(p);
    const sil = botonCon("speaker-simple-slash", s ? tx("Hear their voice", "Oír su voz") : tx("Mute", "Silenciar"), "fantasma"); sil.id = "gente-silenciar";
    sil.setAttribute("aria-pressed", String(s)); sil.disabled = !con || !o.voz;
    sil.title = tx("Their voice stops being heard, only for you (they are not told)", "Su voz deja de oírse solo para ti (no se le avisa)");
    sil.addEventListener("click", () => acciones.silenciar(p));
    const blo = botonCon("prohibit", b ? tx("Unblock", "Desbloquear") : tx("Block", "Bloquear"), "fantasma"); blo.id = "gente-bloquear";
    blo.setAttribute("aria-pressed", String(b)); blo.disabled = !con || !o.orden;
    blo.title = tx("You stop reading their chat and hearing their voice (only you; they are not told)", "Dejas de leer su chat y de oír su voz (solo tú; no se le avisa)");
    blo.addEventListener("click", () => acciones.bloquear(p));
    const deN = botonCon("flag", tx("Report", "Denunciar"), "peligro-texto"); deN.id = "gente-denunciar"; deN.disabled = !con || !o.orden;
    deN.title = tx("Tells whoever moderates this world", "Avisa a quien modera este mundo");
    deN.addEventListener("click", () => acciones.denunciar(p));
    const delicados = el("div", { className: "gente-delicados" }, sil, blo, deN);
    if (amigo) {
      const q = botonCon("x", tx("Remove from friends", "Quitar de amigos"), "fantasma empuja"); q.id = "gente-quitar";
      q.addEventListener("click", () => acciones.quitar(p));
      delicados.append(q);
    }
    const cab = el("div", { className: "gente-acc-cab" }, retrato(base, p.avatar, "busto", 44, !con || ia?.estado === "dormida"), datos);
    const caja = el("div", { className: "gente-acc" }, cab, ahoraS, principales, delicados);
    caja.setAttribute("role", "group"); caja.setAttribute("aria-label", tx(`Actions with ${ia ? ia.nombre : p.nombre}`, `Acciones con ${ia ? ia.nombre : p.nombre}`));
    return caja;
  }

  function pintar(): void {
    pintarLista();
    const p = actual();
    anadirB.title = p && p.quien !== null && !p.ia && !buscar(amigos, p) ? tx(`Add ${p.nombre} to your friends`, `Añadir a ${p.nombre} a tus amigos`) : tx("Pick someone from «Here now» to add them", "Elige a alguien de «Aquí ahora» para añadirle");
    encontrable.checked = viajar.estado.encontrable;
    filaPermitir.hidden = !viajar.estado.puede;
    permitir.checked = viajar.activo();
  }
  anadirB.addEventListener("click", () => {
    const p = actual();
    if (p && p.quien !== null && !p.ia && !buscar(amigos, p)) { acciones.anadir(p); return; }
    pestana = "aqui"; elegido = null; pintar(); buscarI.focus();
    decir(tx("Pick someone from the list and press «Add friend».", "Elige a alguien de la lista y pulsa «Añadir amigo»."));
  });
  lista.addEventListener("keydown", (e) => { // arrows walk the rows
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const fs = [...lista.querySelectorAll<HTMLElement>(".gente-fila")], i = fs.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault(); (fs[i + (e.key === "ArrowDown" ? 1 : -1)] ?? fs[i]).focus();
  });
  buscarI.addEventListener("keydown", (e) => { if (e.key === "Escape" && buscarI.value) { e.stopPropagation(); buscarI.value = ""; pintarLista(); } }); // the first Escape clears the search, the next closes the panel
  buscarI.addEventListener("input", () => pintarLista());
  tabs.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { pestana = pestana === "amigos" ? "aqui" : "amigos"; pintar(); (pestana === "amigos" ? tabAmigos : tabAqui).focus(); } });
  encontrable.addEventListener("change", () => { viajar.encontrable(encontrable.checked); });
  permitir.addEventListener("change", () => { viajar.permitir(permitir.checked); });

  // the small card when you click someone in the world
  const tarjeta = montarTarjeta({ acciones, porQuien, vista: o.vista, base, mirada: o.mirada, idioma: o.idioma, pedir: () => viajar.pedirGente() });

  // silenced voices come back silenced: whenever the list says who is who, the marks find their entity again
  const reaplicar = () => { if (!o.voz || !silenciados.size) return; for (const p of conectados()) if (silenciados.has(claveDe(p)) || silenciados.has(`n:${normal(p.nombre)}`)) o.voz.silenciar(p.quien, true); };
  reaplicar(); // t_45ef2f70: the panel now mounts after the first frame, so the list may have arrived already: put the silenced voices back at once
  alCambiarIdioma(() => { if (panel.abierto) pintar(); tarjeta.repintar(); }); // a language change redraws what is open
  o.ia?.alCambiar(() => { if (panel.abierto) pintar(); tarjeta.repintar(); }); // an AI came, went, fell asleep or woke up
  viajar.alCambiar((q) => {
    if (q === "viaje" && viajar.estado.viaje) { estadoP.textContent = viajar.estado.viaje.texto; if (!panel.abierto && !viajar.estado.viaje.ok) anunciar(viajar.estado.viaje.texto); }
    if (q === "gente") reaplicar();
    if (panel.abierto) pintar();
    tarjeta.repintar();
  });

  return {
    abrir: () => abrirPanel(), cerrar: () => { pideAbrir = false; panel.cerrar(); }, get abierto() { return panel.abierto; },
    /** Open the panel on this person (the card's «Ver ficha»). */
    elegir: (quien: number) => { const p = porQuien(quien); if (p) acciones.verFicha(p); },
    /** A click landed on this person in the world: their small card (gente-tarjeta.ts). */
    tarjeta: (quien: number) => tarjeta.abrir(quien),
    tarjetaAbierta: () => tarjeta.abierta(),
    cerrarTarjeta: () => tarjeta.cerrar(),
    /** For checks: the friends kept in this browser. */
    amigos: () => amigos.map((a) => ({ ...a })),
    /** Ask the server once who is here (so silenced voices are known before the panel ever opens). */
    pedir,
  };
}
