// densidad (U20): the density dial — Mínimo · Normal · Completo — as data. Which panel of the page shows at which level,
// and when (`siempre` · `al_cambiar` · `bajo_demanda`), is ONE table here (the keys `densidad` and `cuando` that `marco@1`
// will carry, REDISENO-INTERFAZ-PC-MOVIL-VR.md §6). The page (apps/plaza/densidad.ts) stamps each panel with
// data-densidad / data-cuando and puts the chosen level on <html>; tema.css hides by those attributes. A frame built
// later (U3) declares the same two keys and needs no new CSS. Pure: no DOM, tested in Node (test/densidad.test.ts).

import { tx } from "./idioma.ts";

export type Densidad = "minimo" | "normal" | "completo";
/** From the quietest to the fullest: the order of the dial and of the key that cycles it. */
export const DENSIDADES: readonly Densidad[] = ["minimo", "normal", "completo"];
export const DENSIDAD_DEFECTO: Densidad = "normal";
/** The name of each level in the active language (getters: read when asked, not at import). */
export const NOMBRES_DENSIDAD: Record<Densidad, string> = {
  get minimo() { return tx("Minimal", "Mínimo"); },
  get normal() { return tx("Normal", "Normal"); },
  get completo() { return tx("Full", "Completo"); },
};
/** siempre: always there · al_cambiar: appears with a change and fades after `segundos` («menos movimiento»: stays fixed) · bajo_demanda: a key or a button held. */
export type Cuando = "siempre" | "al_cambiar" | "bajo_demanda";
export const CUANDOS: readonly Cuando[] = ["siempre", "al_cambiar", "bajo_demanda"];
export const SEGUNDOS_AL_CAMBIAR = 6;   // the notices' time (REDISENO §6 regla 2: ≤ 3 visible, 6 s)

/** Where a frame is anchored (U3): a corner or the middle of the top / bottom edge. */
export type Ancla = "arriba-izquierda" | "arriba-centro" | "arriba-derecha" | "abajo-izquierda" | "abajo-centro" | "abajo-derecha";
export const ANCLAS: readonly Ancla[] = ["arriba-izquierda", "arriba-centro", "arriba-derecha", "abajo-izquierda", "abajo-centro", "abajo-derecha"];
/** The box of a frame: `dx` is the distance from the left/right edge (from the middle, for `-centro`), `dy` from the top/bottom edge; px at 100 % UI size.
 *  `ancho` is required for `-centro` (the CSS centres with it); `alto` and `ancho` may be left to the content. */
export type Caja = {
  ancla: Ancla; dx: number; dy: number; ancho?: number; alto?: number;
  /** a floor, not a height: the box grows with its content (the action bar wraps to a second row and grows UP) */
  altoMin?: number;
  /** Frames this one stacks behind, in the direction of its anchor (a bottom frame sits above them, a top frame below them): the ids of the table.
   *  Their real height is read in the page (apps/plaza/sitio-marcos.ts → `--sitio-<id>`), so a bar that grows a row pushes the ones beyond it
   *  instead of being drawn under them, and a hidden one leaves no gap. */
  tras?: readonly string[];
};
/** Below this width the page keeps its old, flowing layout (the frames are the desktop/tablet layout; phone and VR have their own stories). */
export const ANCHO_MIN_MARCOS = 900;
/** Below this width (and from ANCHO_MIN_MARCOS up) a frame may use its `cajaCompacta` instead (the notices drop under the «now» line). */
export const ANCHO_COMPACTO = 1600;
/** Below this width (from ANCHO_MIN_MARCOS up) the bottom-centre column no longer fits between the chat (440 px at the left) and the other edge:
 *  a frame may use its `cajaEstrecha` (the action column moves to the bottom right, where it clears the chat). */
export const ANCHO_ESTRECHO = 1300;
/** Air kept between two stacked frames (px), and the unit a frame's «room» is counted in (see `sitioDe`). */
export const SEPARACION_PILA = 12;

export type MarcoDensidad = {
  id: string;
  /** CSS selector of the page element (an element that does not exist yet is simply skipped). */
  selector: string;
  /** The lowest level at which it shows. */
  densidad: Densidad;
  cuando: Cuando;
  /** Shown only at these levels (for a frame that must NOT show above a level). */
  solo?: readonly Densidad[];
  /** `al_cambiar` only: seconds visible after a change (default 6). */
  segundos?: number;
  /** `al_cambiar` only: at these levels it stays fixed, as `siempre` (the full chat does not fade). */
  fijoEn?: readonly Densidad[];
  /** `bajo_demanda` only: the key that shows it (a KeyboardEvent.code). */
  tecla?: string;
  /** U3: where it sits (the wireframe's box). Without it the frame keeps the place the page gives it. */
  caja?: Caja;
  /** U3: a level may move or resize the box (the chat grows in Completo). */
  cajaEn?: Partial<Record<Densidad, Partial<Caja>>>;
  /** U3: the changes to the box on a screen narrower than ANCHO_COMPACTO (900–1599 px): two frames that fit side by side at 1600 would touch. */
  cajaCompacta?: Partial<Caja>;
  /** The changes to the box on a screen narrower than ANCHO_ESTRECHO (900–1299 px), applied after `cajaCompacta`. */
  cajaEstrecha?: Partial<Caja>;
  /** U3: «glass» — 55 % surface + this blur in px (8 chips, 12 big panels) + a little dimming of what is behind (brightness .75: white text must read over a bright sky) + a 1 px hairline. Off at the lowest quality (`sin cristal`). */
  cristal?: number;
  nombre: string;
};

/** The panels the page has today. Mínimo = the «now» line, the folded chat, the contextual action and nothing else. */
export const MARCOS_PLAZA: readonly MarcoDensidad[] = [
  { id: "hud.ahora", selector: "#mision-seguida", densidad: "minimo", cuando: "siempre", caja: { ancla: "arriba-izquierda", dx: 16, dy: 16, ancho: 480, alto: 38 }, cristal: 8, get nombre() { return tx("«Now» line (the followed adventure)", "Línea de «ahora» (la aventura seguida)"); } },
  { id: "hud.avisos", selector: "#avisos-pila", densidad: "minimo", cuando: "al_cambiar", segundos: SEGUNDOS_AL_CAMBIAR, caja: { ancla: "arriba-centro", dx: 0, dy: 16, ancho: 440 }, cajaCompacta: { dy: 60 }, cajaEstrecha: { ancho: 340, dx: 40 }, cristal: 8, get nombre() { return tx("Notice stack (≤ 3, 6 s)", "Pila de avisos (≤ 3, 6 s)"); } },
  // P15: no `cristal`: this one is not a dim glass chip like the rest, it is the house amber (tema.css) so it is not lost among them; set 24 px clear of the action bar
  { id: "hud.accion", selector: "#interactuar", densidad: "minimo", cuando: "siempre", caja: { ancla: "abajo-centro", dx: 0, dy: 16, ancho: 360, alto: 52, tras: ["hud.acciones", "hud.habilidades"] }, cajaEstrecha: { ancla: "abajo-derecha", dx: 16 }, get nombre() { return tx("Contextual action", "Acción contextual"); } },
  { id: "hud.chat", selector: "#chat", densidad: "minimo", cuando: "siempre", caja: { ancla: "abajo-izquierda", dx: 16, dy: 16, ancho: 440 }, get nombre() { return tx("Chat (the container: list, typing line and pill)", "Chat (el contenedor: lista, línea de escribir y pastilla)"); } },
  { id: "hud.chat.pastilla", selector: "#chat-boton", densidad: "minimo", cuando: "siempre", get nombre() { return tx("Folded chat (pill)", "Chat plegado (pastilla)"); } },
  { id: "hud.chat.lineas", selector: "#chat-lista", densidad: "normal", cuando: "al_cambiar", segundos: SEGUNDOS_AL_CAMBIAR, fijoEn: ["completo"], cristal: 12, get nombre() { return tx("Chat: latest lines", "Chat: últimas líneas"); } },
  { id: "hud.barra", selector: "#barra-arriba", densidad: "normal", cuando: "siempre", caja: { ancla: "arriba-derecha", dx: 16, dy: 16 }, get nombre() { return tx("Button bar", "Barra de botones"); } },
  { id: "hud.reloj", selector: "#reloj", densidad: "normal", cuando: "siempre", caja: { ancla: "arriba-derecha", dx: 16, dy: 64, alto: 28 }, cristal: 8, get nombre() { return tx("Clock", "Reloj"); } },
  { id: "hud.minimapa", selector: "#minimapa", densidad: "normal", cuando: "siempre", caja: { ancla: "arriba-derecha", dx: 16, dy: 96 }, get nombre() { return tx("Minimap", "Minimapa"); } },
  { id: "hud.personaje", selector: "#hud-personaje", densidad: "normal", cuando: "siempre", caja: { ancla: "arriba-izquierda", dx: 16, dy: 64, ancho: 290 }, cristal: 12, get nombre() { return tx("Character: Status, Load and Breath", "Personaje: Estado, Carga y Aliento"); } },
  { id: "hud.misiones", selector: "#misiones", densidad: "normal", cuando: "bajo_demanda", tecla: "KeyJ", caja: { ancla: "arriba-derecha", dx: 16, dy: 296, ancho: 292, alto: 40 }, cristal: 12, get nombre() { return tx("Adventures (button; J opens the journal)", "Aventuras (botón; J abre el libro)"); } },
  { id: "hud.objetivo", selector: "#objetivo", densidad: "normal", cuando: "siempre", caja: { ancla: "arriba-centro", dx: 0, dy: 16, ancho: 340, tras: ["hud.avisos"] }, cajaCompacta: { dy: 60 }, cajaEstrecha: { dx: 40 }, cristal: 12, get nombre() { return tx("Target (the creature aimed at)", "Objetivo (criatura apuntada)"); } },
  { id: "hud.habilidades", selector: "#habilidades", densidad: "normal", cuando: "siempre", caja: { ancla: "abajo-centro", dx: 0, dy: 16, ancho: 360, alto: 66, tras: ["hud.acciones"] }, cajaEstrecha: { ancla: "abajo-derecha", dx: 16 }, cristal: 12, get nombre() { return tx("Skills (3 slots)", "Habilidades (3 huecos)"); } },
  { id: "hud.acciones", selector: "#acciones", densidad: "normal", cuando: "siempre", // no `alto`: the bar grows UP with its chips (one row of up to four, then a second), and what is stacked over it follows (`tras`)
  caja: { ancla: "abajo-centro", dx: 0, dy: 16, ancho: 360, altoMin: 66 }, cajaEstrecha: { ancla: "abajo-derecha", dx: 16 }, cristal: 12, get nombre() { return tx("Action bar", "Barra de acciones"); } },
  { id: "hud.ayuda", selector: "#help", densidad: "completo", cuando: "siempre", caja: { ancla: "abajo-derecha", dx: 16, dy: 16, ancho: 410 }, cajaEstrecha: { ancla: "abajo-izquierda", tras: ["hud.chat"] }, cristal: 12, get nombre() { return tx("Key help", "Ayuda de teclas"); } },
];
/** Not governed by the dial, on purpose: events and what you asked for (mission banner, narrator, dice, summons, the open
 *  book, the settings), the statistics (their own setting, `graficos.estadisticas`) and the screen-reader notices. */
export const FUERA_DEL_DIAL: readonly string[] = ["#mision-completada", "#narrador", "#mision-nota", "#convocatorias", "#dados-carta", "#dialogo", "#libro", "#evaluacion", "#hud", "#avisos", "#avisos-urgentes"];

export const esDensidad = (v: unknown): v is Densidad => typeof v === "string" && (DENSIDADES as readonly string[]).includes(v);
/** Any stored or typed value → a level (anything unknown is the default). */
export const nivelDensidad = (v: unknown): Densidad => (esDensidad(v) ? v : DENSIDAD_DEFECTO);
/** The key that cycles the dial: Mínimo → Normal → Completo → Mínimo. */
export const siguienteDensidad = (d: Densidad): Densidad => DENSIDADES[(DENSIDADES.indexOf(d) + 1) % DENSIDADES.length];

/** Does this frame show at this level? */
export function visibleEn(m: Pick<MarcoDensidad, "densidad" | "solo">, nivel: Densidad): boolean {
  if (m.solo) return m.solo.includes(nivel);
  return DENSIDADES.indexOf(nivel) >= DENSIDADES.indexOf(m.densidad);
}
/** Is it fading (`al_cambiar`) at this level, with «menos movimiento» on or off? Never when reduced motion is on: it stays fixed. */
export function seFunde(m: Pick<MarcoDensidad, "cuando" | "fijoEn">, nivel: Densidad, menosMovimiento: boolean): boolean {
  return m.cuando === "al_cambiar" && !menosMovimiento && !(m.fijoEn ?? []).includes(nivel);
}
/** The ids that show at a level (the table of the wireframe's «Qué se ve en cada nivel»). */
export const marcosVisibles = (nivel: Densidad, marcos: readonly MarcoDensidad[] = MARCOS_PLAZA): string[] => marcos.filter((m) => visibleEn(m, nivel)).map((m) => m.id);

/** Is the table well formed? (Used by the tests and by whoever adds a frame.) */
export function validarMarcos(marcos: readonly MarcoDensidad[]): string[] {
  const out: string[] = [], vistos = new Set<string>();
  for (const m of marcos) {
    if (!/^[a-z][a-z0-9.]*$/.test(m.id) || vistos.has(m.id)) out.push(`${m.id}: id repeated or malformed`);
    vistos.add(m.id);
    if (!m.selector) out.push(`${m.id}: needs a selector`);
    if (!esDensidad(m.densidad)) out.push(`${m.id}: densidad is minimo, normal or completo`);
    if (!CUANDOS.includes(m.cuando)) out.push(`${m.id}: cuando is siempre, al_cambiar or bajo_demanda`); // i18n-ok: developer validation message naming internal keys
    if (m.cuando !== "al_cambiar" && (m.segundos !== undefined || m.fijoEn !== undefined)) out.push(`${m.id}: segundos and fijoEn belong to al_cambiar`);
    if (m.cuando === "bajo_demanda" && !m.tecla) out.push(`${m.id}: bajo_demanda needs its key (tecla)`);
    if (m.segundos !== undefined && !(m.segundos >= 1 && m.segundos <= 30)) out.push(`${m.id}: segundos from 1 to 30`);
    if (m.caja) {
      if (!ANCLAS.includes(m.caja.ancla)) out.push(`${m.id}: ancla is one of ${ANCLAS.join(", ")}`);
      if (m.caja.ancla.endsWith("centro") && !m.caja.ancho) out.push(`${m.id}: a centred box needs ancho`);
      if (!Number.isFinite(m.caja.dx) || !Number.isFinite(m.caja.dy) || m.caja.dy < 0 || (!m.caja.ancla.endsWith("centro") && m.caja.dx < 0)) out.push(`${m.id}: dx and dy are distances (≥ 0)`);
    }
    for (const c of [m.caja, m.cajaEstrecha, m.cajaCompacta, ...Object.values(m.cajaEn ?? {})]) for (const id of c?.tras ?? []) {
      if (id === m.id || !marcos.some((x) => x.id === id && x.caja)) out.push(`${m.id}: tras names ${id}, which is not another frame with a box`);
    }
    if (m.cristal !== undefined && !(m.cristal >= 8 && m.cristal <= 14)) out.push(`${m.id}: cristal is a blur from 8 to 14 px`);
    if (!m.nombre || m.nombre.length > 60) out.push(`${m.id}: a name, up to 60 characters`);
  }
  return out;
}

// ---------- U3: frames as data (anchor + density + when) → the CSS that places them, and the notices' stack ----------

/** Tope of the visible notices per level (REDISENO §6 regla 2: ≤ 3 visible; the wireframe shows one in Mínimo and Normal, the stack of three in Completo). */
export const TOPE_AVISOS: Record<Densidad, number> = { minimo: 1, normal: 1, completo: 3 };
export const AVISOS_MAX = 3;
export type Aviso = { texto: string; hasta: number };
/** A new notice joins the stack: the expired go, a repeat of the newest only renews it, and only the last AVISOS_MAX stay. Pure; `ahora` in ms. */
export function apilarAviso(pila: readonly Aviso[], texto: string, ahora: number, segundos = SEGUNDOS_AL_CAMBIAR): Aviso[] {
  const vivos = pila.filter((a) => a.hasta > ahora), t = texto.trim();
  if (!t) return vivos;
  if (vivos.length && vivos[vivos.length - 1].texto === t) { vivos[vivos.length - 1] = { texto: t, hasta: ahora + segundos * 1000 }; return vivos; }
  return [...vivos, { texto: t, hasta: ahora + segundos * 1000 }].slice(-AVISOS_MAX);
}
/** What shows at a level: the live notices, the newest `TOPE_AVISOS[nivel]` (the page hides the older ones by CSS). */
export const avisosVisibles = (pila: readonly Aviso[], ahora: number, nivel: Densidad): Aviso[] => pila.filter((a) => a.hasta > ahora).slice(-TOPE_AVISOS[nivel]);

/** The box of a frame at a level (the base, with the level's changes on top; a compact screen, then a narrow one, change it further). */
export const cajaDe = (m: Pick<MarcoDensidad, "caja" | "cajaEn" | "cajaCompacta"> & { cajaEstrecha?: Partial<Caja> }, nivel: Densidad, compacta = false, estrecha = false): Caja | undefined => (m.caja ? { ...m.caja, ...(m.cajaEn?.[nivel] ?? {}), ...(compacta ? m.cajaCompacta ?? {} : {}), ...(estrecha ? m.cajaEstrecha ?? {} : {}) } : undefined);
/** The rectangle a box takes in a viewport (needs `alto` for the bottom anchors; the tests use it to check nothing overlaps).
 *  `sitios` = the room (see `sitioDe`) each frame of `c.tras` takes now: the box is pushed past them, as the page does with its `--sitio-*` variables. */
export function rectDe(c: Caja, ancho: number, alto: number, sitios: Readonly<Record<string, number>> = {}): { x: number; y: number; w: number; h: number } {
  const w = c.ancho ?? 0, h = c.alto ?? 0, dy = c.dy + (c.tras ?? []).reduce((s, id) => s + (sitios[id] ?? 0), 0);
  const x = c.ancla.endsWith("izquierda") ? c.dx : c.ancla.endsWith("derecha") ? ancho - c.dx - w : ancho / 2 - w / 2 + c.dx;
  const y = c.ancla.startsWith("arriba") ? dy : alto - dy - h;
  return { x, y, w, h };
}
/** The room a stacked frame takes from the ones beyond it: its height plus the air, or nothing while it is not drawn. Whole pixels, rounded up. */
export const sitioDe = (altura: number, visible: boolean): number => (visible && altura > 0 ? Math.ceil(altura) + SEPARACION_PILA : 0);
/** The CSS custom property that carries a frame's room (`hud.acciones` → `--sitio-hud-acciones`). */
export const nombreSitio = (id: string): string => `--sitio-${id.replace(/\./g, "-")}`;
/** Ids of the frames some other frame stacks behind (the page measures only these). */
export function marcosConSitio(marcos: readonly MarcoDensidad[] = MARCOS_PLAZA): MarcoDensidad[] {
  const ids = new Set<string>();
  for (const m of marcos) for (const c of [m.caja, m.cajaEstrecha, m.cajaCompacta, ...Object.values(m.cajaEn ?? {})]) for (const id of c?.tras ?? []) ids.add(id);
  return marcos.filter((m) => ids.has(m.id));
}
const px = (n: number) => `${n}px`;
function reglasCaja(c: Caja): string {
  const h = c.ancla.endsWith("izquierda") ? `left:${px(c.dx)} !important;right:auto !important;` : c.ancla.endsWith("derecha") ? `right:${px(c.dx)} !important;left:auto !important;` : `left:calc(50% - ${px((c.ancho ?? 0) / 2)} + ${px(c.dx)}) !important;right:auto !important;`;
  const d = c.tras?.length ? `calc(${px(c.dy)} + ${c.tras.map((id) => `var(${nombreSitio(id)}, 0px)`).join(" + ")})` : px(c.dy); // pushed past the frames it stacks behind
  const v = c.ancla.startsWith("arriba") ? `top:${d} !important;bottom:auto !important;` : `bottom:${d} !important;top:auto !important;`;
  return `position:fixed !important;${h}${v}margin:0 !important;transform:none !important;box-sizing:border-box !important;`
    + (c.ancho ? `width:${px(c.ancho)} !important;max-width:calc(100vw - 32px) !important;` : "") + (c.alto ? `height:${px(c.alto)} !important;` : "") + (c.altoMin ? `min-height:${px(c.altoMin)} !important;` : "");
}
/** The one stylesheet that places and dresses the frames, made from the table (so the table is the only place a position lives).
 *  `html[data-densidad-nivel]` in front makes each rule beat the older id rules of the page without reordering anything. */
export function cssMarcos(marcos: readonly MarcoDensidad[] = MARCOS_PLAZA): string {
  const base = "html[data-densidad-nivel] body ", out: string[] = [];
  for (const m of marcos) {
    const c = cajaDe(m, "normal");
    if (c) out.push(`${base}${m.selector}{${reglasCaja(c)}}`);
    for (const n of DENSIDADES) { // a level that changes the box
      const e = m.cajaEn?.[n]; if (e && c) out.push(`html[data-densidad-nivel="${n}"] body ${m.selector}{${reglasCaja(cajaDe(m, n)!)}}`);
    }
  }
  const caja = out.join("\n");
  const compacta = marcos.filter((m) => m.caja && m.cajaCompacta).map((m) => `${base}${m.selector}{${reglasCaja(cajaDe(m, "normal", true)!)}}`).join("\n");
  const estrecha = marcos.filter((m) => m.caja && m.cajaEstrecha).map((m) => `${base}${m.selector}{${reglasCaja(cajaDe(m, "normal", true, true)!)}}`).join("\n");
  const vidrio = marcos.filter((m) => m.cristal).map((m) => {
    const s = `${base}${m.selector}:not(:empty)`;
    return `${s}{background:rgba(30,26,23,.55) !important;-webkit-backdrop-filter:blur(${px(m.cristal!)}) brightness(.75);backdrop-filter:blur(${px(m.cristal!)}) brightness(.75);border:1px solid rgba(249,235,220,.2) !important;border-radius:8px !important;color:var(--n-texto) !important;}\n`
      + `html[data-sin-cristal][data-densidad-nivel] body ${m.selector}:not(:empty){-webkit-backdrop-filter:none;backdrop-filter:none;background:var(--n-sup) !important;}\n` // i18n-ok: CSS, not text
      + `html.alto-contraste[data-densidad-nivel] body ${m.selector}:not(:empty){-webkit-backdrop-filter:none;backdrop-filter:none;background:#000 !important;color:#fff !important;border-color:#fff !important;}`;
  }).join("\n");
  return `@media (min-width:${ANCHO_MIN_MARCOS}px){\n${caja}\n}\n` + (compacta ? `@media (min-width:${ANCHO_MIN_MARCOS}px) and (max-width:${ANCHO_COMPACTO - 1}px){\n${compacta}\n}\n` : "")
    + (estrecha ? `@media (min-width:${ANCHO_MIN_MARCOS}px) and (max-width:${ANCHO_ESTRECHO - 1}px){\n${estrecha}\n}\n` : "") + `${vidrio}\n`;
}
