// avatar (H10): choose one of the house avatars or drop your own .vrm. Shown to every visitor (unlike H9's panel,
// builders only): a house panel (the sheet «Tú»'s size and place, one grid of cards). ux2-barra: no loose «Avatar» button in the corner any more — the panel opens
// from the returned `abrirSelector()` / `alternarSelector()` (story B puts it inside «Tú»). Picking a house avatar sends
// avatar.elegir with its index; picking a file is checked right here (packages/server/src/vrm.ts: CC0, <= 10,000
// triangles — the same rule the house catalogue itself follows) BEFORE it is ever uploaded, then goes up the same
// way as H9 (PUT /a/<sha256>.vrm with the guest token) and avatar.elegir tells the server which one it is.
// The choice is saved with your identity (I1) and reaches everyone through shared `state` (features/avatar);
// `eleccion()` below turns it into a model index packages/render/src/avatares.ts can draw — a chosen upload is
// pushed once into the SAME `catalogo.modelos` array the house avatars live in, so avatares.ts needs no new code
// path for it (R-1: one way to wear a VRM, whoever it belongs to).
import { comprobarFichero, sha256Hex } from "../../packages/net/src/ficheros.ts";
import { infoVrm, motivoAvatarPropio, MOTIVO_CC_BY_PROPIO, MOTIVO_CC_BY_PROPIO_EN } from "../../packages/server/src/vrm.ts";
import type { CatalogoAvatares } from "../../packages/render/src/index.ts";
import type { AvatarDelMundo } from "./catalogo-avatares.ts";
import { elegirAvatar } from "../../packages/render/src/avatares-politica.ts";

type Msg = Record<string, unknown>;
type Res = { ok: true } | { ok: false; why: string };
type Eleccion = { tipo: "casa" | "subido" | "modelo"; modelo: number; sha: string; ext: string; escala?: number };

export type OpcionesAvatar = {
  session: {
    entity: number;
    features: { send(feature: string, intent: string, msg: Msg): Res; stateOf(feature: string): ReadonlyMap<string, Msg> };
  };
  catalogo: CatalogoAvatares | undefined;
  /** E3: this world's own avatars (entorno/avatares.json via GET /status), each offered with its credit; none = the picker as always. */
  delMundo?: readonly AvatarDelMundo[];
  origen: string;           // the instance's server, where /a/ lives (http://host:port)
  billete: () => string | null; // the guest token the page keeps (localStorage numinia.invitado)
};

import { tx } from "../../packages/feature/src/idioma.ts";
import { crearDialogo } from "./paneles.ts";
import type { Dialogo } from "./paneles.ts";
import { vestirMarco } from "./marco-casa.ts";
import { icono } from "./iconos.ts";
import { actual as claveActual, autoresDeCasa, pasoEnRejilla, tarjetasDe } from "./avatar-tarjetas.ts";
import type { Tarjeta } from "./avatar-tarjetas.ts";

void import("./avatar-estilo.ts").catch(() => null); // the look (avatar.css) is a side chunk, loaded when the page mounts the chooser; under node there is no CSS and it does not matter

const huella = async (b: Uint8Array): Promise<string> => {
  const sutil = (globalThis.crypto as Crypto | undefined)?.subtle; // only in secure contexts (https, localhost)
  if (!sutil) return sha256Hex(b);
  const d = new Uint8Array(await sutil.digest("SHA-256", b));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
};

export function montarAvatar(o: OpcionesAvatar) {
  const casas = o.catalogo?.modelos ?? [];
  const nCasa = casas.length; // ux2-gente: the house models only (uploads are pushed after them); avatares.ts's default counts these
  const subidos = new Map<string, number>(); // "sha.ext" -> index pushed into casas (shared with avatares.ts)
  const delMundo = new Map((o.delMundo ?? []).map((a) => [`${a.sha256}.vrm`, a] as const)); // E3: by file, so a chosen one is named as it is listed
  function indiceDe(sha: string, ext: string): number {
    const k = `${sha}.${ext}`;
    let i = subidos.get(k);
    if (i === undefined) { i = casas.length; subidos.set(k, i); // casas already holds every earlier upload: adding subidos.size counted them twice (2nd pick = out of range)
      casas.push({ nombre: delMundo.get(k)?.nombre ?? tx("Uploaded avatar", "Avatar subido"), url: `${o.origen}/a/${sha}.${ext}` }); }
    return i;
  }

  // ---------- the chooser: a house panel the size and place of «Tú», built the first time it opens ----------
  type Tipo = "info" | "ok" | "error";
  let dlg: Dialogo | null = null;
  let estado: HTMLElement | null = null;
  let ultima: string | null = null; // what you picked in this opening, shown at once (the server's answer reaches state a moment later)
  const botones = new Map<string, HTMLButtonElement>();
  let subirBtn: HTMLButtonElement | null = null, subirLinea: HTMLElement | null = null, entrada: HTMLInputElement | null = null;
  const AYUDA_SUBIR = (): string => tx("CC0 · at most 10,000 triangles", "CC0 · como mucho 10.000 triángulos");
  const MENSAJE_VACIO = (): string => tx("Pick one, or upload your own .vrm.", "Elige uno o sube tu propio .vrm.");
  /** One line (up to three when it is long) under the grid, always in sight: reading, uploading, «not valid»… */
  const decir = (t: string, tipo: Tipo = "info"): void => { if (!estado) return; estado.textContent = t; estado.title = t; estado.dataset.tipo = tipo; };
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", texto = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto) e.textContent = texto; return e; };
  // innerHTML below only ever receives icono()'s output (a fixed table of house SVGs)
  const conIcono = (e: HTMLElement, nombre: string, px: number): void => { e.innerHTML = icono(nombre, px); };

  /** Which card is worn now: what you just picked, else your recorded choice (or the per-entity default). */
  function claveActualDeMi(): string | null {
    if (ultima) return ultima;
    const v = o.session.features.stateOf("avatar").get(String(o.session.entity)) as Eleccion | undefined;
    return claveActual(v, nCasa, (n) => elegirAvatar(Math.max(0, o.session.entity), n));
  }
  function refrescar(): void {
    const k = claveActualDeMi();
    for (const [clave, b] of botones) b.setAttribute("aria-pressed", String(clave === k));
    if (subirBtn) {
      const propio = !!k && k.startsWith("subido:") && !botones.has(k); // an upload of yours that is on no card
      subirBtn.setAttribute("aria-pressed", String(propio));
      if (subirLinea) subirLinea.textContent = propio ? tx("You wear your own .vrm", "Llevas tu propio .vrm") : AYUDA_SUBIR();
    }
  }
  function elegir(t: Tarjeta): void {
    if (t.elegir.tipo === "subido") indiceDe(t.elegir.sha, "vrm");
    const msg = t.elegir.tipo === "casa" ? { tipo: "casa", modelo: t.elegir.modelo, sha: "", ext: "" } : { tipo: "subido", modelo: 0, sha: t.elegir.sha, ext: "vrm" };
    const r = o.session.features.send("avatar", "elegir", msg);
    if (r.ok) { ultima = t.clave; refrescar(); decir(tx(`Avatar: ${t.nombre}.`, `Avatar: ${t.nombre}.`), "ok"); } else decir(tx(`Could not: ${r.why}`, `No se pudo: ${r.why}`), "error");
  }

  function tarjeta(t: Tarjeta): HTMLElement {
    const li = el("li"), b = el("button", "av-tarjeta"); b.type = "button"; b.dataset.clave = t.clave; b.setAttribute("aria-pressed", "false");
    const foto = el("span", "av-foto"); foto.setAttribute("aria-hidden", "true");
    const silueta = (): void => { foto.classList.add("sin-foto"); conIcono(foto, "user", 40); };
    // not lazy: the panel is built the first time it opens, and a lazy image inside a dialog that has just opened waits to be «seen»
    if (t.miniatura) { const im = el("img"); im.alt = ""; im.decoding = "async"; im.addEventListener("error", () => { im.remove(); silueta(); }, { once: true }); im.src = t.miniatura; foto.appendChild(im); } else silueta();
    const marca = el("span", "av-marca"); marca.setAttribute("aria-hidden", "true"); conIcono(marca, "check", 14);
    b.append(foto, marca, el("span", "av-nombre", t.nombre), el("span", "av-lic", t.licencia));
    b.setAttribute("aria-label", `${t.nombre}, ${t.licencia}`);
    b.title = [t.nombre, t.licencia, t.credito].filter(Boolean).join(" · ");
    b.addEventListener("click", () => elegir(t));
    botones.set(t.clave, b); li.appendChild(b);
    return li;
  }
  function seccion(titulo: string, ...hijos: HTMLElement[]): HTMLElement { const s = el("section", "av-seccion"); s.append(el("h3", "av-titulo", titulo), ...hijos); return s; }
  const rejilla = (...lis: HTMLElement[]): HTMLElement => { const ul = el("ul", "av-rejilla"); ul.append(...lis); return ul; };

  async function subirVrm(file: File): Promise<void> {
    const billete = o.billete();
    if (!billete) return decir(tx("I don't know who you are yet: wait a second and try again.", "Aún no sé quién eres: espera un segundo y vuelve a probar."), "error");
    decir(tx(`Reading "${file.name}"…`, `Leyendo «${file.name}»…`));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const valido = comprobarFichero("vrm", bytes);
    if (!valido.ok) return decir(tx(`Not valid: ${valido.issues[0]?.message ?? "broken file"}.`, `No vale: ${valido.issues[0]?.message ?? "fichero roto"}.`), "error");
    const info = infoVrm(bytes);
    if (!info.ok) return decir(tx(`Not a VRM: ${info.issues[0]?.message ?? "broken file"}.`, `No es un VRM: ${info.issues[0]?.message ?? "fichero roto"}.`), "error");
    const sha = await huella(bytes), url = `${o.origen}/a/${sha}.vrm`;
    // AVL3: the very judgement the server makes when you pick it (motivoAvatarPropio), said now, before anything is uploaded:
    // a CC BY file passes only if this world lists it (entorno/avatares.json); a loose one has to be CC0.
    const motivo = motivoAvatarPropio(info, delMundo.has(`${sha}.vrm`));
    if (motivo) return decir(motivo === MOTIVO_CC_BY_PROPIO ? tx(MOTIVO_CC_BY_PROPIO_EN, MOTIVO_CC_BY_PROPIO) : motivo, "error");
    decir(tx("Checking whether it is already on the server…", "Comprobando si ya está en el servidor…"));
    const ya = await fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.status === 200, () => false);
    if (!ya) {
      decir(tx(`Uploading "${file.name}"…`, `Subiendo «${file.name}»…`));
      const r = await fetch(url, { method: "PUT", headers: { authorization: `Bearer ${billete}`, "content-type": "model/gltf-binary" }, body: bytes });
      if (r.status !== 200 && r.status !== 201) {
        let m = ""; try { m = String((await r.json()).error ?? ""); } catch { /* not JSON */ }
        return decir(tx(`Could not upload: ${m || `the server said ${r.status}`}.`, `No se pudo subir: ${m || `el servidor dijo ${r.status}`}.`), "error");
      }
    }
    indiceDe(sha, "vrm"); // avatares.ts draws it from the same catalogue the house avatars are in
    const r = o.session.features.send("avatar", "elegir", { tipo: "subido", modelo: 0, sha, ext: "vrm" });
    if (r.ok) { ultima = `subido:${sha}`; refrescar(); decir(tx(`Avatar: your .vrm (${info.value.triangulos} triangles).`, `Avatar: tu .vrm (${info.value.triangulos} triángulos).`), "ok"); }
    else decir(tx(`Could not: ${r.why}`, `No se pudo: ${r.why}`), "error");
  }

  /** The arrows (and Home/End) move across the cards; Enter or Space picks, as on any button. Past the end of a grid they go to the next one. */
  function teclado(e: KeyboardEvent, cuerpo: HTMLElement): void {
    const b = (e.target as HTMLElement | null)?.closest?.("button.av-tarjeta") as HTMLButtonElement | null;
    if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
    const grids = [...cuerpo.querySelectorAll("ul.av-rejilla")] as HTMLElement[], g = b.closest("ul") as HTMLElement, gi = grids.indexOf(g);
    const lista = [...g.querySelectorAll("button.av-tarjeta")] as HTMLButtonElement[], i = lista.indexOf(b);
    const fila0 = lista[0].offsetTop, columnas = Math.max(1, lista.filter((x) => x.offsetTop === fila0).length);
    const j = pasoEnRejilla(e.key, i, lista.length, columnas);
    if (j === null) return;
    e.preventDefault();
    let destino: HTMLButtonElement | undefined = lista[j];
    if (j === i) { // already at the edge: the next (or previous) grid
      const abajo = e.key === "ArrowDown" || e.key === "ArrowRight", otra = grids[gi + (abajo ? 1 : -1)];
      if (otra) { const l = [...otra.querySelectorAll("button.av-tarjeta")] as HTMLButtonElement[]; destino = abajo ? l[0] : l[l.length - 1]; }
    }
    destino?.focus();
  }

  function construir(): Dialogo {
    if (dlg) return dlg;
    const abridor = document.createElement("button"); abridor.type = "button"; // crearDialogo wants the button that opens it: here it is whoever calls abrir()
    // No key of its own (you reach it from «Cambiar avatar», not from a letter), so there is no keymap action to name: `tecla` is a code no key sends.
    const opciones = { id: "avatar-panel", titulo: () => tx("Choose your avatar", "Elige tu avatar"), tecla: "SinTecla", boton: abridor, alAbrir: () => { ultima = null; refrescar(); (botones.get(claveActualDeMi() ?? "") ?? d.dialog.querySelector("button.av-tarjeta") as HTMLElement | null)?.focus(); } };
    const d: Dialogo = crearDialogo(opciones);
    d.dialog.classList.add("avatar-selector");
    vestirMarco(d.dialog, { pieza: "ficha" }); // the sheet's box: 448 × 592, the same place, so choosing feels like turning a page of «Tú»
    const volver = el("button", "av-volver"); volver.type = "button"; conIcono(volver, "arrow-u-up-left", 18); volver.append(el("span", "", tx("Back to You", "Volver a Tú")));
    volver.addEventListener("click", () => {
      const ficha = (globalThis as { __numinia?: { ficha?: { abrir(pestana?: string): void } } }).__numinia?.ficha;
      if (ficha) d.dialog.addEventListener("close", () => ficha.abrir("personaje"), { once: true }); // after the close has handed focus back
      d.cerrar();
    });
    const barra = el("div", "av-barra"); barra.append(volver);

    const tarjetas = tarjetasDe(casas, nCasa, [...delMundo.values()]);
    const deCasa = tarjetas.filter((t) => t.seccion === "casa"), deMundo = tarjetas.filter((t) => t.seccion === "mundo");
    const scroll = el("div", "av-scroll");
    if (deCasa.length) {
      const autores = autoresDeCasa(deCasa);
      scroll.appendChild(seccion(tx("From the house", "De la casa"), rejilla(...deCasa.map(tarjeta)), el("p", "av-credito", tx(`All CC0${autores.length ? `, by ${autores.join(" and ")}` : ""}.`, `Todos CC0${autores.length ? `, de ${autores.join(" y ")}` : ""}.`))));
    }
    // E3: the avatars this world brings, with the credit its licence asks for (CC BY: author and what was changed) right under the grid.
    // Choosing one is the same choice as an upload (avatar.elegir tipo «subido», the file is already on this server): no new intent,
    // nothing new in the shared state, and another world's picker never lists them (only this server's /status does).
    if (deMundo.length) {
      const creditos = el("ul", "av-creditos");
      for (const t of deMundo) {
        const li = el("li"); li.append(el("strong", "", `${t.nombre}: `), t.credito ? `${t.credito} · ` : "");
        if (t.creditoUrl) { const l = el("a", "", t.licencia); l.href = t.creditoUrl; l.target = "_blank"; l.rel = "noopener noreferrer"; li.appendChild(l); } else li.append(t.licencia);
        creditos.appendChild(li);
      }
      scroll.appendChild(seccion(tx("From this world", "De este mundo"), rejilla(...deMundo.map(tarjeta)), creditos));
    }
    // your own file: ONE card pinned under the grid (always in sight, never scrolled away), with the rule it has to follow written on it
    entrada = el("input"); entrada.type = "file"; entrada.accept = ".vrm"; entrada.hidden = true;
    subirBtn = el("button", "av-subir"); subirBtn.type = "button"; subirBtn.setAttribute("aria-pressed", "false");
    const ic = el("span", "av-subir-ic"); ic.setAttribute("aria-hidden", "true"); conIcono(ic, "upload-simple", 24);
    const marca = el("span", "av-marca"); marca.setAttribute("aria-hidden", "true"); conIcono(marca, "check", 14);
    subirLinea = el("span", "av-subir-ayuda", AYUDA_SUBIR());
    const texto = el("span", "av-subir-texto"); texto.append(el("span", "av-nombre", tx("Upload your .vrm", "Subir tu .vrm")), subirLinea);
    subirBtn.append(ic, texto, marca);
    subirBtn.title = tx("CC0 (yours or royalty-free) and at most 10,000 triangles. It is checked here before it goes up.", "CC0 (tuyo o libre de derechos) y como mucho 10.000 triángulos. Se comprueba aquí antes de subirlo.");
    // AVL3: said before the file picker opens (the button is described by it): your own avatar is CC0; CC BY only if the world lists it.
    const aviso = el("p", "av-credito"); aviso.id = "avatar-aviso-licencia";
    aviso.textContent = tx("Your own avatar has to be CC0. A CC BY one only works if this world lists it.", "Tu avatar propio tiene que ser CC0. Uno CC BY solo vale si este mundo lo lista.");
    subirBtn.setAttribute("aria-describedby", aviso.id);
    subirBtn.addEventListener("click", () => entrada!.click());
    entrada.addEventListener("change", () => { const file = entrada!.files?.[0]; entrada!.value = ""; if (file) void subirVrm(file); });
    scroll.addEventListener("keydown", (e) => teclado(e, scroll));

    estado = el("p", "av-estado"); estado.id = "avatar-estado"; estado.setAttribute("role", "status"); estado.setAttribute("aria-live", "polite");
    decir(MENSAJE_VACIO());
    d.cuerpo.replaceChildren(barra, scroll, subirBtn, aviso, entrada, estado);
    refrescar();
    dlg = d;
    return d;
  }

  return {
    /** ux2-barra: the avatar chooser opens from whoever calls this (story B: inside «Tú»); no loose corner button. */
    abrirSelector(): void { construir().abrir(); },
    cerrarSelector(): void { dlg?.cerrar(); },
    alternarSelector(): boolean { const d = construir(); d.alternar(); return d.abierto; },
    selectorAbierto: (): boolean => !!dlg?.abierto,
    /** The chooser's <dialog> (built on first use). */
    get panel(): HTMLDialogElement { return construir().dialog; },
    /** Opens the chooser (the «Cambiar avatar» button of «Tú», ficha.ts): the same panel as abrirSelector, focus on the card you wear. */
    abrir(): void { construir().abrir(); },
    /** packages/render/src/avatares.ts `eleccion`: turn this entity's avatar.state into a model index in
     * `o.catalogo.modelos` (the same array avatares.ts reads), or undefined to keep the old per-entity default. */
    eleccion(clave: number | "yo"): number | undefined {
      const entidad = clave === "yo" ? o.session.entity : clave;
      if (entidad < 0) return undefined;
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      if (!v) return undefined;
      if (v.tipo === "casa") return casas.length ? (((v.modelo % casas.length) + casas.length) % casas.length) : undefined;
      if (v.tipo === "subido" && v.sha) return indiceDe(v.sha, v.ext || "vrm");
      return undefined;
    },
    /** habitante@1 `apariencia`: the .glb of the world this entity wears instead of an avatar (its sha256 and size), or undefined. */
    cuerpoPropio(entidad: number): { sha: string; escala: number } | undefined {
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      return v && v.tipo === "modelo" && v.sha ? { sha: v.sha, escala: Number(v.escala) || 1 } : undefined;
    },
    /** ux2-gente: the house avatar someone wears (catalogue id and name) — their choice, or the per-entity default
     * avatares.ts draws when they chose none; null for an uploaded one (it has no portrait) or no catalogue. */
    deQuien(entidad: number): { id: string; nombre: string } | null {
      if (!nCasa || entidad < 0) return null;
      const v = o.session.features.stateOf("avatar").get(String(entidad)) as Eleccion | undefined;
      if (v && v.tipo !== "casa") return null;
      const i = v ? (((v.modelo % nCasa) + nCasa) % nCasa) : elegirAvatar(entidad, nCasa);
      const m = casas[i];
      return m?.id ? { id: m.id, nombre: m.nombre } : null;
    },
  };
}
