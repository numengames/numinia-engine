// lucha — client part (v1, L1). Draws each creature as the house block (`casa/bloque.glb`, 1 m, CC0) scaled to its box
// and painted in its sheet's colour, through the same `view.place` every placed thing uses (one draw call, no new 3D
// code, click-to-interact understood as `lucha:<key>`), and a name over it (`view.tag`). Feedback is cheap and all by
// state: the tint fades towards grey as coherence drops; a blow flashes the block white for 100 ms (plus a few frames of hit pause and a low thud: peso.ts; with «reduce motion» no flash and no pause) and shows «−N» in the
// tag for 700 ms; a dissolved creature is taken out of the scene; a returned one comes back. The page only asks
// (`golpear`); the server decides. Nothing here touches the simulation. PVP (L8): the `estado` event puts the rung
// (icon + word, ROTULO) over the struck person through `view.label`, for whoever sees the blow; `reaparece` clears it.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg, PlacedObject } from "../../packages/feature/src/index.ts";
import { lucha as decl } from "./feature.ts";
import { ESCALERA, CALMA_TICKS, NIVEL_ALETARGADO } from "./estados.ts";
import type { Estado } from "./estados.ts";
import { CARGA_MAX, ECLIPSE } from "./habilidades.ts";
import { intermedios } from "./persecucion.ts";
import { crearPeso, DESTELLO_MS, SONIDO_GOLPE } from "./peso.ts";
import { CLIPS_DE_LUCHA, REACCION_RETRASO_MS, movimientoDeAtaque, movimientoDeGolpe } from "./cuerpo.ts";
import { destellosDePantalla } from "../../packages/feature/src/destellos.ts";
import type { LimitadorDestellos } from "../../packages/feature/src/destellos.ts";
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import type { Idioma } from "../../packages/feature/src/idioma.ts";
import biblioteca from "../objetos/biblioteca.json" with { type: "json" };

const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")?.modelo ?? "";
/** The white flash on a blow (ms, Y25: 80-120, see peso.ts) and how long «−N» stays in the name (ms). */
export const FLASH_MS = DESTELLO_MS, DANO_MS = 700;
/** Flash colour of a critical (gold, not white) and its damage text. */
export const COLOR_CRITICO = "#ffd24a";
/** A walking creature's lunge: red flash and «¡ataca!» in its tag (MIS-245). */
export const COLOR_ATAQUE = "#e5503f";
/** A step of a walking creature (0,2 s apart) is drawn as this many in-between positions, one every PASO_MS: smooth, and nothing runs while it stands. */
export const SUAVIZAR_PASOS = 4, PASO_MS = 50;
export const textoDano = (dano: number, critico: boolean, idioma: Idioma = idiomaActivo()): string => (critico ? `  ${idioma === "es" ? "¡CRÍTICO!" : "CRITICAL!"} −${dano}` : `  −${dano}`);
/** The Estado rungs by their canonical name (index = rung, 0 = ninguno → no name = stable). This is a KEY, not display text: apps/plaza/hud-personaje.ts
 * maps it back with ESCALERA.indexOf and translates the label itself. */
export const NOMBRE_ESTADO = ["", "Desestabilizado", "Confundido", "Colapsado", "Aletargado"] as const; // i18n-ok: canonical ladder key read by the HUD (ESCALERA.indexOf), not shown as is
/** The rung the page SHOWS, from the last one the server announced (`nivel`, at `desde` ms) and the clock (pure; display only).
 * The server forgets one rung per CALMA_TICKS of calm without saying so, so the page counts the same calm; Aletargado is only left by
 * `reaparece`. The server stays the authority: the next `estado` event overwrites whatever this guessed. */
export function nivelVisto(nivel: number, desde: number, ahora: number): number {
  if (nivel >= NIVEL_ALETARGADO) return nivel;
  return Math.max(0, nivel - Math.floor(Math.max(0, ahora - desde) / ((CALMA_TICKS / 20) * 1000)));
}
/** Grey the colour fades to as coherence drops (PRI-008: flat colour, no new effect). */
const GRIS = [0x6e, 0x6e, 0x6e];

/** How long a person's Estado label stays over them (ms) before it fades; each new blow renews it. */
export const ESTADO_MS = 8000, REAPARECE_MS = 2500;
/** The icon + word over a person at each rung (same pattern as the creatures' coherence tint: by state, flat text, no new 3D). */
// getters: the word is read in the active language each time it is shown
export const ROTULO: Record<Estado, string> = {
  ninguno: "",
  get desestabilizado() { return `≈ ${tx("Destabilised", "Desestabilizado")}`; },
  get confundido() { return `? ${tx("Confused", "Confundido")}`; },
  get colapsado() { return `‼ ${tx("Collapsed", "Colapsado")}`; },
  get aletargado() { return `☾ ${tx("Lethargic", "Aletargado")}`; },
};

export type Criatura = { key: string; nombre: string; especie: string; x: number; y: number; z: number; radio: number; coherencia: number; coherenciaMax: number; modo: string; solido: boolean; entrena?: boolean; armadura?: number; total?: number; golpes?: number; decimas?: number };
/** Colours of the floating numbers: my blows, others' blows, a critical. */
export const COLOR_MIO = "#ffffff", COLOR_OTRO = "#b9c2cc";
/** Pure: the floating number of a blow — «−N», with what the armour stopped when it stopped something. */
export const numeroDeGolpe = (dano: number, absorbe: number, critico = false, idioma: Idioma = idiomaActivo()): string =>
  `${critico && idioma === "es" ? "¡" : ""}−${dano}${critico ? "!" : ""}${absorbe > 0 ? (idioma === "es" ? ` (${absorbe} absorbido)` : ` (${absorbe} absorbed)`) : ""}`;
/** Pure: a dummy's damage per second from its count (total over the seconds between its first and last blow); null with a single blow. */
export const porSegundo = (total: number, decimas: number): number | null => (decimas >= 5 ? Math.round((total * 100) / decimas) / 10 : null);
/** Pure: a 10-cell bar «▰▰▰▱…» for a dummy's name plate. */
export const barra = (n: number, max: number): string => { const k = max > 0 ? Math.round(Math.max(0, Math.min(1, n / max)) * 10) : 0; return "▰".repeat(k) + "▱".repeat(10 - k); };
/** Pure: the second line of a dummy's name plate (short, the plate is narrow): its life, then its count (Σ total and per second) or, before any blow, its armour. */
export function lineaMuneco(v: Msg, idioma: Idioma = idiomaActivo()): string {
  const es = idioma === "es", total = Number(v.total) || 0, ps = porSegundo(total, Number(v.decimas) || 0);
  const cuenta = total > 0 ? ` · Σ ${total}${ps === null ? "" : ` (${String(ps).replace(".", es ? "," : ".")}/s)`}` : ` · ${es ? "armadura" : "armour"} ${Number(v.armadura) || 0} %`;
  return `${barra(Number(v.coherencia), Number(v.coherenciaMax))} ${v.coherencia}/${v.coherenciaMax}${cuenta}`;
}
type Res = { ok: true } | { ok: false; why: string; /** true = refused on the page because the ability is still cooling down (nothing was sent). */ enfriando?: boolean };
const SIN = (): Res => ({ ok: false, why: tx("fighting is not on this server", "la función lucha no está en este servidor") });
/** The last stretch of a cooldown (ms) in which the page asks anyway: its clock runs up to a tick behind the server's, so the server
 * (which swallows a press that is still too early, silently) decides; a press in this window is never refused on the page. */
export const MARGEN_ENVIO_MS = 100;
/** An ability's cooldown as this page sees it: what is left and the whole length (ms). */
export type Enfriamiento = { restanteMs: number; totalMs: number };
/** What is left of a cooldown of `totalMs` that started at `desde` (pure; ms of the page's clock). Never below 0. */
export const restanteMs = (desde: number | undefined, totalMs: number, ahora: number): number => (desde === undefined ? 0 : Math.max(0, Math.min(totalMs, desde + totalMs - ahora)));
/** A cooldown left, in words for a slot and a notice: whole seconds from 1 s up («3»), tenths below («0.4», «0,4» in Spanish). */
export function textoEnfriamiento(ms: number, idioma: Idioma = idiomaActivo()): string {
  if (ms <= 0) return "";
  const decimas = Math.ceil(ms / 100);
  if (decimas >= 10) return String(Math.ceil(ms / 1000));
  const s = (decimas / 10).toFixed(1);
  return idioma === "es" ? s.replace(".", ",") : s;
}

/** «#rrggbb» mixed towards grey by (1 − coherencia/max) (pure; tests use it). */
export function tinte(color: string, coherencia: number, max: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!m || max <= 0) return color;
  const k = Math.max(0, Math.min(1, coherencia / max));
  const c = [1, 2, 3].map((i, j) => Math.round(parseInt(m[i], 16) * k + GRIS[j] * (1 - k)));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
/** How a creature looks: the house block scaled to its box, at its place, in its (faded) colour; `flash` paints it white. */
export function aspecto(v: Msg, flash: boolean | string = false): PlacedObject & { color: string } {
  const r = (n: number) => Math.round(n * 100) / 100, sx = r(Number(v.bx1) - Number(v.bx0)), sy = r(Number(v.by1) - Number(v.by0)), sz = r(Number(v.bz1) - Number(v.bz0));
  return { model: BLOQUE, x: Number(v.x), y: Number(v.y) || 0, z: Number(v.z), rx: 0, ry: 0, rz: 0, sx, sy, sz, animate: false, color: flash ? (typeof flash === "string" ? flash : "#ffffff") : tinte(String(v.color), Number(v.coherencia), Number(v.coherenciaMax)) };
}
const nombre = (v: Msg, extra = "") => ({ text: `${v.nombre}${extra}`, x: Number(v.x), y: (Number(v.y) || 0) + (Number(v.by1) - Number(v.by0)) + 0.5, z: Number(v.z), ...(v.entrena === true ? { sub: lineaMuneco(v) } : {}) });

/** One per page (tests make one per client). `lucha` is what the page and an agent call; `espia` sees every event (tests). */
export function crearCliente(espia?: (event: string, msg: Msg) => void, reloj: () => number = Date.now, limitador?: LimitadorDestellos) {
  let A: ClientApi | null = null;
  // Y25: the weight of a blow (hit pause, flash, thud) obeys «reduce motion», asked of the view on every blow
  const peso = crearPeso({ reducido: () => A?.view.movimientoReducido?.() === true, reloj, limitador });
  const temporizadores = new Map<string, ReturnType<typeof setTimeout>[]>();
  const oyentes = new Set<() => void>();
  const rechazos = new Set<(motivo: string) => void>();
  const avisar = () => { for (const fn of oyentes) fn(); };
  let ultimo = "";
  const estados = new Map<number, Estado>();     // person (entity) → last rung this page heard; forgotten on reaparece
  let carga = 0;                                   // my Carga (0..100), as the server last said
  let rung = { nivel: 0, desde: 0 };               // my Estado rung, as the server last said (the HUD reads it, never decides)
  const golpes = new Map<number, number>();        // person (entity) → plain blows thrown so far (alternates the one-two of the body)
  let precargado = false;
  let visto = false;                               // this world has fighting: a creature, my Carga or my Estado reached the page
  // My abilities' cooldowns: when the SERVER confirmed each use (my own `habilidad` event), on the page's clock. The page starts the
  // sweep only on that confirmation, so it never shows a cooldown the server did not start (out of reach, no Carga, a refusal). It
  // ends a few ms after the server's (one-way latency), so the page asks anyway in the last MARGEN_ENVIO_MS and lets the server decide.
  const usadas = new Map<string, number>();
  const enfriamientoDe = (cual: string): Enfriamiento => {
    const h = ECLIPSE[cual], totalMs = h ? h.enfriamiento * 1000 : 0;
    return { restanteMs: restanteMs(usadas.get(cual), totalMs, reloj()), totalMs };
  };
  const luego = (key: string, ms: number, fn: () => void) => { const l = temporizadores.get(key) ?? []; l.push(setTimeout(fn, ms)); temporizadores.set(key, l); };
  const limpiar = (key: string) => { for (const t of temporizadores.get(key) ?? []) clearTimeout(t); temporizadores.delete(key); };
  const dibujado = new Map<string, { x: number; z: number }>();   // where each creature was last drawn (to glide, not jump, to its next step)
  const dibujar = (key: string, v: Msg | undefined) => {
    if (!A) return;
    limpiar(`paso:${key}`);
    if (!v || v.modo === "disuelta") { dibujado.delete(key); A.view.place?.(`lucha:${key}`, null); A.view.tag?.(`lucha:${key}`, null); return; }
    const antes = dibujado.get(key), ahora = { x: Number(v.x), z: Number(v.z) };
    dibujado.set(key, ahora);
    const salto = antes ? Math.hypot(ahora.x - antes.x, ahora.z - antes.z) : 0;
    if (antes && salto > 0.01 && salto < 3) {                      // a step of a walker: glide in SUAVIZAR_PASOS frames (the last one is the real place)
      intermedios(antes, ahora, SUAVIZAR_PASOS).forEach((p, i) => luego(`paso:${key}`, i * PASO_MS, () => {
        const w = A!.state.get(key);
        if (w && w.modo !== "disuelta") { A!.view.place?.(`lucha:${key}`, { ...aspecto(w), x: p.x, z: p.z }); A!.view.tag?.(`lucha:${key}`, { ...nombre(w), x: p.x, z: p.z }); }
      }));
      return;
    }
    A.view.place?.(`lucha:${key}`, aspecto(v));
    A.view.tag?.(`lucha:${key}`, nombre(v));
  };

  /** The creature a blow or an ability goes to when none is named: the nearest standing one to me (the page's own place), else the first. */
  const cercana = (): string | undefined => {
    const vivas = lucha.criaturas().filter((c) => c.modo !== "disuelta"), yo = A?.view.here?.();
    if (!yo) return vivas[0]?.key;
    let mejor: string | undefined, d = Infinity;
    for (const c of vivas) { const e = Math.hypot(Number(c.x) - yo.x, Number(c.z) - yo.z); if (e < d) { d = e; mejor = c.key; } }
    return mejor;
  };
  const lucha = {
    /** The creatures this page knows (state entries within the area of interest), dissolved ones included. */
    criaturas: (): Criatura[] => (A ? A.state.keys().map((k) => ({ key: k, ...(A!.state.get(k) as Msg) }) as Criatura) : []),
    /** The Estado of a person (`p:<entity>`'s number) as this page last heard it: ninguno when it heard nothing. */
    estadoDe: (entidad: number): Estado => estados.get(entidad) ?? "ninguno",
    /** The last line worth showing (a rejection). */
    aviso: () => ultimo,
    golpear: (objetivo?: string): Res => {
      if (!A) return SIN();
      const key = objetivo ?? cercana();
      if (!key) return { ok: false, why: tx("no creature nearby", "no hay ninguna criatura cerca") };
      A.send("golpear", { objetivo: key });
      return { ok: true };
    },
    /** Ask the server to use an ability of the kit on a creature (default: the nearest one standing). The server decides. */
    habilidad: (cual: string, objetivo?: string): Res => {
      if (!A) return SIN();
      const e = enfriamientoDe(cual), h = ECLIPSE[cual];
      if (h && e.restanteMs > MARGEN_ENVIO_MS) {   // still cooling down (said first, whatever the target): how long, and nothing is sent
        const s = textoEnfriamiento(e.restanteMs);
        return { ok: false, enfriando: true, why: tx(`${h.nombre} is recharging (${s} s)`, `${h.nombre} se está recargando (${s} s)`) };
      }
      const key = objetivo ?? cercana();
      if (!key) return { ok: false, why: tx("no creature nearby", "no hay ninguna criatura cerca") };
      A.send("habilidad", { objetivo: key, cual });
      return { ok: true };
    },
    /** What is left of my cooldown of ability `cual` (ms) and its whole length, from the server's confirmation of my last use. */
    enfriamiento: (cual: string): Enfriamiento => enfriamientoDe(cual),
    /** My Carga (0..100), as the server last said. */
    carga: (): number => carga,
    /** True once this page has heard of fighting in the world (a creature, a Carga or an Estado of mine): the HUD shows the kit. */
    activo: (): boolean => visto,
    /** My Estado rung (0 = ninguno … 4 = aletargado), as the server last said, settled by the same calm the server counts. */
    nivelEstado: (): number => nivelVisto(rung.nivel, rung.desde, reloj()),
    /** My Estado in the HUD's words («Desestabilizado» …), or undefined when stable. */
    estado: (): string | undefined => NOMBRE_ESTADO[lucha.nivelEstado()] || undefined,
    /** J4: the prompt «E: golpear a …» is offered for every creature that is not dissolved. */
    ofrece: (feature: string, key: string): boolean => feature !== "lucha" || A?.state.get(key)?.modo !== "disuelta",
    alCambiar: (fn: () => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
    /** The server refused something (out of reach, cooldown, not enough Carga …): called with its words, every time. */
    alRechazar: (fn: (motivo: string) => void) => { rechazos.add(fn); return () => rechazos.delete(fn); },
  };

  const part: ClientPart = clientPart(decl, (a) => {
    A = a;
    // a flash on the creature for `ms` (then its own look again) and the tag with `extra` for DANO_MS (then its name alone)
    const brillo = (key: string, v: Msg, color: string | boolean, ms: number) => { a.view.place?.(`lucha:${key}`, aspecto(v, color)); luego(key, ms, () => { const w = a.state.get(key); if (w && w.modo !== "disuelta") a.view.place?.(`lucha:${key}`, aspecto(w)); }); };
    const rotulo = (key: string, v: Msg, extra: string) => { a.view.tag?.(`lucha:${key}`, nombre(v, extra)); luego(key, DANO_MS, () => { const w = a.state.get(key); if (w && w.modo !== "disuelta") a.view.tag?.(`lucha:${key}`, nombre(w)); }); };
    // the body of whoever strikes or is struck: an attack move, then the guard (view.movimiento; false = a capsule, nothing to play)
    // the number of a blow rising from the creature's top (floating combat text): mine white, others' grey, a critical gold and big; with «reduce motion» it only fades
    const flotar = (v: Msg, texto: string, mio: boolean, critico: boolean) => a.view.numero?.({ x: Number(v.x), y: (Number(v.y) || 0) + (Number(v.by1) - Number(v.by0)) + 0.2, z: Number(v.z), texto, color: critico ? COLOR_CRITICO : mio ? COLOR_MIO : COLOR_OTRO, grande: critico, quieto: a.view.movimientoReducido?.() === true });
    const cuerpo = (quien: number, mov: ReturnType<typeof movimientoDeAtaque>) => { if (Number.isInteger(quien)) a.view.movimiento?.(quien, mov); };
    const ataque = (quien: number, habilidad?: string) => { limpiar("cuerpo"); const n = golpes.get(quien) ?? 0; if (!habilidad) golpes.set(quien, n + 1); cuerpo(quien, movimientoDeAtaque(n, habilidad)); };
    a.state.onChange((key, v) => { if (v) { visto = true; if (!precargado) { precargado = true; a.view.precargarMovimientos?.(CLIPS_DE_LUCHA); } } dibujar(key, v); avisar(); });
    a.on("golpe", (m) => {
      espia?.("golpe", m);
      ataque(Number(m.de));
      const key = String(m.objetivo), v = a.state.get(key);
      if (!v || v.modo === "disuelta") return;
      limpiar(key);
      const p = peso.golpe(Number(m.de) === a.self());   // Y25: pause + flash (neither with «reduce motion»); the «−N», the notice and the thud always
      if (p.destello) brillo(key, v, true, FLASH_MS);
      rotulo(key, v, `  −${m.dano}`);
      flotar(v, numeroDeGolpe(Number(m.dano), Number(m.absorbe) || 0), Number(m.de) === a.self(), false);
      if (p.pausa) a.view.pausa?.(p.pausa);
      a.view.sonido?.({ id: SONIDO_GOLPE, semilla: (Number(m.dano) * 31 + Number(m.queda)) | 0, donde: { x: Number(v.x), y: Number(v.y) || 0, z: Number(v.z) }, texto: "" });
    });
    a.on("carga", (m) => { espia?.("carga", m); carga = Math.max(0, Math.min(CARGA_MAX, Number(m.valor) || 0)); visto = true; avisar(); });
    a.on("habilidad", (m) => {                      // same feedback as a blow; a critical flashes gold and shows ¡CRÍTICO!
      espia?.("habilidad", m);
      ataque(Number(m.de), String(m.cual));
      if (Number(m.de) === a.self() && String(m.cual) in ECLIPSE) { usadas.set(String(m.cual), reloj()); avisar(); }   // my use, confirmed: its cooldown starts now
      const key = String(m.objetivo), v = a.state.get(key), crit = m.critico === true;
      if (!v || v.modo === "disuelta") return;
      limpiar(key);
      const flash = peso.destello();                // Y25: the same rules as a blow's flash
      if (flash) brillo(key, v, crit ? COLOR_CRITICO : true, crit ? FLASH_MS * 3 : FLASH_MS);
      rotulo(key, v, textoDano(Number(m.dano), crit));
      flotar(v, numeroDeGolpe(Number(m.dano), Number(m.absorbe) || 0, crit), Number(m.de) === a.self(), crit);
    });
    a.on("critico", (m) => { espia?.("critico", m); });
    a.on("ataca", (m) => {                          // the creature lunges at someone: red flash and «¡ataca!»; the wounded person's own number comes as jugadorHerido
      espia?.("ataca", m);
      if (Number(m.a) !== a.self()) cuerpo(Number(m.a), movimientoDeGolpe());   // mine comes with jugadorHerido (below)
      const key = String(m.objetivo), v = a.state.get(key);
      if (!v || v.modo === "disuelta") return;
      limpiar(key);
      const flash = peso.destello();                // Y25: the same rules as a blow's flash
      if (flash) brillo(key, v, COLOR_ATAQUE, FLASH_MS * 2);
      rotulo(key, v, `  ${tx("attacks!", "¡ataca!")}`);
    });
    a.on("aire", (m) => { espia?.("aire", m); ataque(a.self()); });   // a blow that missed is still a swing
    a.on("estado", (m) => {                          // my own rung feeds the HUD; every rung heard also puts the icon over that person
      espia?.("estado", m);
      const e = Number(String(m.objetivo).slice(2)), est = m.estado as Estado;
      if (Number.isInteger(e) && est in ROTULO) {
        estados.set(e, est);
        if (ROTULO[est]) a.view.label(e, ROTULO[est], ESTADO_MS);   // one label per person, replaced by the next blow, expires by itself
      }
      if (String(m.objetivo) === `p:${a.self()}`) { rung = { nivel: Math.max(0, ESCALERA.indexOf(m.estado as (typeof ESCALERA)[number])), desde: reloj() }; visto = true; avisar(); }   // the HUD only re-reads for my own rung
    });
    a.on("reaparece", (m) => {
      espia?.("reaparece", m);
      const e = Number(String(m.objetivo).slice(2));
      if (Number.isInteger(e)) { estados.delete(e); a.view.label(e, tx("Respawns", "Reaparece"), REAPARECE_MS); }
      if (String(m.objetivo) === `p:${a.self()}`) { rung = { nivel: 0, desde: reloj() }; avisar(); }
    });
    a.on("disuelta", (m) => { espia?.("disuelta", m); limpiar(String(m.objetivo)); });
    a.on("vuelve", (m) => { espia?.("vuelve", m); });
    a.on("rechazado", (m) => { espia?.("rechazado", m); ultimo = String(m.motivo); for (const fn of rechazos) fn(ultimo); avisar(); });
    // L2 trozo 1: the player's own life stays server-memory-only for now (no HUD yet); just pipe through for tests.
    a.on("jugadorHerido", (m) => { espia?.("jugadorHerido", m); limpiar("cuerpo"); luego("cuerpo", REACCION_RETRASO_MS, () => cuerpo(a.self(), movimientoDeGolpe())); });   // the creature answers my blow in the same tick: my swing is seen first, then the flinch
    a.on("jugadorCaido", (m) => { espia?.("jugadorCaido", m); });
    a.on("jugadorVuelve", (m) => { espia?.("jugadorVuelve", m); });
  });
  return { part, lucha };
}

const porDefecto = crearCliente(undefined, Date.now, destellosDePantalla()); // V7: the blow's flash shares the screen's limiter
/** The page's controller (apps/plaza) and the part the plug list uses. */
export const lucha = porDefecto.lucha;
export default porDefecto.part;
