// combate on the page (level 2): what the character HUD and the three skill slots read from the lucha client.
//   · fuentesDeLucha — the `estado` / `carga` hooks hud-personaje.ts reads (and the sheet's Estado). They exist only once the page has
//     heard of fighting in this world; before that they say nothing and the HUD leaves those rows out.
//   · montarCombate — the three slots of #habilidades (below the Objetivo frame): the abilities of the Eclipse Mnémico kit, keys 1–3
//     and click. They only ASK (lucha.habilidad → intent `habilidad`); the server decides reach, cooldown, cost and damage. No fighting
//     in the world = no slots at all (#habilidades hidden; ux2 integration: «nada de Próximamente»).
//   · Cooldown on the slot: once the server confirms a use, the slot darkens and a shade drains top to bottom over the cooldown
//     (one CSS transition: no work per frame), with the seconds left in big digits (refreshed only while something cools, ≤ 10 times
//     a second, and never with nothing cooling). Its spoken label says «recharging, N s». Pressing it meanwhile sends nothing and
//     says so once per second at most. With «reduce motion» the shade does not move: it stays, and the digits count.
import { textoEnfriamiento } from "../../features/lucha/client.ts";
import type { Enfriamiento } from "../../features/lucha/client.ts";
import { escribiendo } from "./escribiendo.ts";
import { icono } from "./iconos.ts";
import * as capas from "./capas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { ECLIPSE, HABILIDADES, CARGA_MAX, vistaCarga } from "../../features/lucha/habilidades.ts";

type Res = { ok: true } | { ok: false; why: string; enfriando?: boolean };
export type Lucha = {
  activo(): boolean; carga(): number; estado(): string | undefined; enfriamiento?(cual: string): Enfriamiento;
  habilidad(cual: string, objetivo?: string): Res; alCambiar(fn: () => void): () => void; alRechazar(fn: (motivo: string) => void): () => void;
};

/** The sources hud-personaje.ts plugs into `__numinia`. `actual` is absent (not undefined-returning) until there is fighting, because
 * the HUD reads «no `actual`» as «this page does not receive it» (row left out) and «`actual()` says nothing» as «Estable». */
export function fuentesDeLucha(lucha: Pick<Lucha, "activo" | "carga" | "estado">) {
  return {
    estado: { get actual() { return lucha.activo() ? () => lucha.estado() : undefined; } },
    carga: { get actual() { return lucha.activo() ? () => ({ valor: lucha.carga(), max: CARGA_MAX }) : undefined; } },
  };
}

export type Casilla = { clave: string; tecla: number; nombre: string; icono: string; coste: number; genera: number; lista: boolean; etiqueta: string; /** ms of cooldown left (0 = ready) and its whole length. */ enfriaMs: number; totalMs: number };
const ICONOS: Record<string, string> = { "corte-breve": "sword", "incision-semantica": "target", "discontinuidad": "sparkle" };
/** The three slots for a given Carga and cooldowns (pure; tests read it). `lista` = affordable now AND not cooling down; the server
 * still has the last word. `enfriamiento` gives each ability's cooldown as the page sees it (absent = none cooling). */
export function casillas(carga: number, enfriamiento?: (cual: string) => Enfriamiento): Casilla[] {
  const v = vistaCarga(carga);
  return HABILIDADES.map((clave, i) => {
    const h = ECLIPSE[clave], e = enfriamiento?.(clave) ?? { restanteMs: 0, totalMs: h.enfriamiento * 1000 }, enfria = e.restanteMs > 0;
    const lista = v.listas[clave] && !enfria;
    const recarga = enfria ? tx(`. Recharging, ${textoEnfriamiento(e.restanteMs, "en")} s`, `. Recargando, ${textoEnfriamiento(e.restanteMs, "es")} s`) : "";
    const efecto = h.coste ? tx(`costs ${h.coste} Charge`, `cuesta ${h.coste} de Carga`) : tx(`gives ${h.genera} Charge`, `da ${h.genera} de Carga`);
    return {
      clave, tecla: i + 1, nombre: h.nombre, icono: ICONOS[clave] ?? "sword", coste: h.coste, genera: h.genera, lista, enfriaMs: e.restanteMs, totalMs: e.totalMs,
      etiqueta: tx(`Skill ${i + 1}, ${h.nombre}: ${h.dano} damage, cooldown ${h.enfriamiento} s, ${efecto}${v.listas[clave] ? "" : ". Not enough Charge"}`, `Habilidad ${i + 1}, ${h.nombre}: ${h.dano} de daño, enfriamiento ${h.enfriamiento} s, ${efecto}${v.listas[clave] ? "" : ". Te falta Carga"}`) + recarga,
    };
  });
}
/** The ability a key press asks for (1–3), or null: plain digits only, never while typing or with a modifier. */
export function habilidadDeTecla(e: { key: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): string | null {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^[1-9]$/.test(e.key)) return null;
  return HABILIDADES[Number(e.key) - 1] ?? null;
}
/** How often the page repeats «X is recharging» for the same slot while you keep pressing it (ms). */
export const REPETIR_RECARGA_MS = 1000;
/** Ask for the ability of slot `clave`; a refusal on the page's side (no creature near, still cooling) is said in words, never silent.
 * A cooling refusal is said at most once per REPETIR_RECARGA_MS per slot when `dichos` (slot → when it was last said) is given. */
export function usar(lucha: Pick<Lucha, "habilidad">, clave: string, decir: (t: string) => void, dichos?: Map<string, number>, ahora: number = Date.now()): void {
  const r = lucha.habilidad(clave);
  if (r.ok) return;
  if (r.enfriando && dichos) {
    if (ahora - (dichos.get(clave) ?? -Infinity) < REPETIR_RECARGA_MS) return;
    dichos.set(clave, ahora);
  }
  decir(r.why.charAt(0).toUpperCase() + r.why.slice(1) + ".");
}

const decirEnAvisos = (t: string): void => {
  const box = document.getElementById("avisos"); if (!box) return;
  const p = document.createElement("p"); p.textContent = t; box.appendChild(p);
  while (box.childElementCount > 3) box.firstElementChild!.remove();
};

/** How often the digits of a cooling slot are refreshed (ms); nothing runs when no slot cools. */
export const REFRESCO_ENFRIAMIENTO_MS = 100;

export function montarCombate(o: { lucha: Lucha; decir?: (t: string) => void; reducido?: () => boolean }): { pintar(): void } {
  const hab = document.getElementById("habilidades");
  const decir = o.decir ?? decirEnAvisos;
  const dichos = new Map<string, number>();
  const enfr = o.lucha.enfriamiento ? (k: string) => o.lucha.enfriamiento!(k) : undefined;
  let firma = "", reloj: ReturnType<typeof setTimeout> | null = null;
  /** The shade of one slot: from what is left now down to nothing over what is left (one CSS transition), or still with «reduce motion». */
  const sombra = (b: HTMLElement, s: Casilla, arrancar: boolean): void => {
    const enf = b.querySelector<HTMLElement>(".enf"), cap = enf?.firstElementChild as HTMLElement | null, seg = enf?.lastElementChild as HTMLElement | null;
    if (!enf || !cap || !seg) return;
    const enfria = s.enfriaMs > 0;
    enf.hidden = !enfria; b.classList.toggle("enfriando", enfria); b.classList.toggle("lista", s.lista);
    b.setAttribute("aria-label", s.etiqueta); b.title = s.etiqueta;
    seg.textContent = textoEnfriamiento(s.enfriaMs);
    if (!enfria || !arrancar) return;
    const f = s.totalMs > 0 ? s.enfriaMs / s.totalMs : 0;
    cap.style.transition = "none"; cap.style.transform = `scaleY(${f.toFixed(3)})`;
    if (o.reducido?.() === true) return;                    // reduce motion: the shade stays put; the digits still count down
    void cap.offsetHeight;                                   // commit the start before the transition runs
    cap.style.transition = `transform ${Math.round(s.enfriaMs)}ms linear`; cap.style.transform = "scaleY(0)";
  };
  /** Refresh every slot's cooldown; keeps a timer only while something cools. `arrancar` = (re)start the shades (a new use, a rebuild). */
  const enfriar = (arrancar: boolean): void => {
    if (reloj) { clearTimeout(reloj); reloj = null; }
    if (!hab || hab.hidden) return;
    const lista = casillas(Math.round(o.lucha.carga()), enfr);
    let alguna = false;
    for (const s of lista) {
      const b = hab.querySelector<HTMLElement>(`[data-habilidad="${s.clave}"]`);
      if (!b) continue;
      const empieza = arrancar && s.enfriaMs > 0 && (b.dataset.enfria !== "1" || Number(b.dataset.total) !== s.totalMs || s.enfriaMs > Number(b.dataset.quedaba ?? 0));
      sombra(b, s, empieza);
      b.dataset.enfria = s.enfriaMs > 0 ? "1" : "0"; b.dataset.total = String(s.totalMs); b.dataset.quedaba = String(s.enfriaMs);
      if (s.enfriaMs > 0) alguna = true;
    }
    if (alguna) reloj = setTimeout(() => enfriar(false), REFRESCO_ENFRIAMIENTO_MS);
  };
  const pintar = (): void => {
    if (!hab) return;
    const activo = o.lucha.activo(), c = activo ? Math.round(o.lucha.carga()) : -1;
    const f = String(c);
    if (f === firma) { enfriar(true); return; }             // same Carga: only a new use can have started a cooldown
    firma = f;
    hab.hidden = !activo;
    if (!activo) { if (reloj) { clearTimeout(reloj); reloj = null; } hab.replaceChildren(); return; }   // no fighting here: no slots (they appear the moment the page hears of it)
    // innerHTML below: only the kit's constant names and the page's own icon SVGs, never a person's text
    hab.replaceChildren(...casillas(c, enfr).map((s) => {
      const b = document.createElement("button"); b.type = "button"; b.className = `hueco real${s.lista ? " lista" : ""}`; b.dataset.habilidad = s.clave;
      b.setAttribute("aria-label", s.etiqueta); b.setAttribute("aria-keyshortcuts", String(s.tecla)); b.title = s.etiqueta;
      const coste = s.coste ? `−${s.coste}` : `+${s.genera}`;
      b.innerHTML = `<kbd>${s.tecla}</kbd><span class="cos" aria-hidden="true">${coste}</span>${icono(s.icono, 24)}<span class="nom">${s.nombre}</span><span class="enf" aria-hidden="true" hidden><i></i><b></b></span>`;
      b.addEventListener("click", () => usar(o.lucha, s.clave, decir, dichos));
      return b;
    }));
    enfriar(true);
  };
  addEventListener("keydown", (e) => {
    if (!o.lucha.activo() || escribiendo(e) || capas.arriba()) return;   // typing, an open panel or a mode own the digits
    const k = habilidadDeTecla(e);
    if (k) usar(o.lucha, k, decir, dichos);
  });
  o.lucha.alRechazar((motivo) => decir(motivo));      // a refusal by the server (out of reach, cooldown, no Carga) is said every time
  o.lucha.alCambiar(pintar);
  pintar();
  return { pintar };
}
