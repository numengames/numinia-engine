// M4: the character HUD frame (#hud-personaje, density Normal, glass). Three things, each ONLY from what reaches the page:
//   · Estado — the 4-step ladder (Desestabilizado → Confundido → Colapsado → Aletargado; canon: the player has NO life bar);
//   · Carga — what you carry / can carry;   · Aliento del Velo — a percentage.
// Estado and Carga come from the lucha client once the page hears of fighting in this world (combate.ts `fuentesDeLucha` plugs
// `estado.actual()` and `carga.actual() → {valor, max}` into `globalThis.__numinia`, the hook the sheet already reads for Estado);
// before that, and for Aliento del Velo (no source yet: `aliento.actual() → 0..100` is where it will plug), its row is simply not
// drawn — no «Próximamente», nothing invented (ux2 integration, Pablo: «nada de Próximamente»); the row comes back by itself the
// moment its source exists. The three skill slots under the HUD (#habilidades) are combate.ts too.
// Only the name (session.who.nombre) is real today. Redraws once a second, touching the DOM only when something changed; no live region.
// Rediseño v2 (B): your portrait on the left — the bust render of the avatar you wear (tu-logica.ts; the house silhouette for an
// upload); the whole card is the button that opens «Tú» (C, keymap v1) (ux2-barra).
import { icono } from "./iconos.ts";
import { tx, ligar } from "../../packages/feature/src/idioma.ts";
import { ESCALERA } from "./ficha.ts";
import { retratoDe } from "./tu-logica.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden

export type Paso = (typeof ESCALERA)[number];
export type Fuentes = {
  nombre?: string;
  estado?: { actual?(): string | undefined | null };
  carga?: { actual?(): { valor: number; max: number } | null | undefined };
  aliento?: { actual?(): number | null | undefined };
};
export type Vista = {
  nombre: string;
  /** Index in ESCALERA, -1 = stable; null = the page does not receive it (the row is not drawn). */
  estado: number | null;
  carga: { valor: number; max: number; pct: number } | null;
  aliento: { pct: number } | null;
};

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** What the page knows → what the frame draws (pure; tests use it). A missing source is `null`, never a made-up value. */
export function leerHud(f: Fuentes): Vista {
  let estado: number | null = null;
  if (f.estado?.actual) { const e = f.estado.actual(); estado = e ? ESCALERA.indexOf(e as Paso) : -1; }
  let carga: Vista["carga"] = null;
  const c = f.carga?.actual?.();
  if (c && num(c.valor) && num(c.max) && c.max > 0) carga = { valor: Math.max(0, Math.round(c.valor)), max: Math.round(c.max), pct: Math.min(100, Math.max(0, (c.valor / c.max) * 100)) };
  let aliento: Vista["aliento"] = null;
  const a = f.aliento?.actual?.();
  if (num(a)) aliento = { pct: Math.min(100, Math.max(0, Math.round(a))) };
  return { nombre: (f.nombre ?? "").trim() || tx("You", "Tú"), estado, carga, aliento };
}
/** Colour of an Estado step: unlit above the current one; amber for the first two steps, red for the last two. */
export const claseDePaso = (k: number, actual: number): string => (k > actual ? "" : k <= 1 ? "w" : "r");

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", texto = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto) e.textContent = texto; return e; };

export function montarHudPersonaje(): void {
  const raiz = document.getElementById("hud-personaje");
  if (!raiz) return;
  ligar(raiz, "aria-label", "Your character", "Tu personaje");
  raiz.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  // ux2-barra: the whole card is the button of your sheet (C) — a real <button> laid over it (index.html), kept on every
  // repaint; main.ts hands it to the sheet's dialog, so the card opens and closes it and the focus comes back to it
  const abrir = raiz.querySelector<HTMLButtonElement>("#hud-personaje-abrir");
  if (abrir) abrir.addEventListener("click", (e) => { if (e.detail > 0) abrir.blur(); }); // a mouse click leaves no focus (Space jumps)
  // the portrait (ux2-tu): built once, its picture changed only when the avatar you wear changes; a picture inside the card's
  // button, not a second button
  const retrato = el("span", "hp-retrato"); retrato.setAttribute("aria-hidden", "true");
  const cuerpo = el("div", "hp-cuerpo");
  let firmaRetrato: string | null = null;
  const pintarRetrato = (g: Record<string, unknown>) => {
    let av: { id?: string; nombre: string } | null = null;
    try { av = (g.miAvatar as (() => { id?: string; nombre: string } | null) | undefined)?.() ?? null; } catch { av = null; }
    const url = retratoDe(av?.id, "busto");
    if (url === firmaRetrato && retrato.firstChild) return; firmaRetrato = url;
    const silueta = () => { const s = el("span", "hp-silueta"); s.innerHTML = icono("user", 30); return s; }; // fixed house glyph
    if (!url) return void retrato.replaceChildren(silueta());
    const img = el("img"); img.alt = ""; img.decoding = "async"; img.addEventListener("error", () => img.replaceWith(silueta()), { once: true }); img.src = url;
    retrato.replaceChildren(img);
  };
  let firma = "";
  const pintar = () => {
    const g = (globalThis as unknown as { __numinia?: Record<string, unknown> }).__numinia ?? {};
    const sesion = g.session as { who?: { nombre?: string } } | undefined;
    const v = leerHud({ nombre: sesion?.who?.nombre, estado: g.estado as Fuentes["estado"], carga: g.carga as Fuentes["carga"], aliento: g.aliento as Fuentes["aliento"] });
    pintarRetrato(g);
    const f = JSON.stringify(v); if (f === firma) return; firma = f;

    const cab = el("div", "hp-cab"); cab.append(el("b", "", v.nombre));
    const ico = (n: string) => { const s = el("span", "hp-ico"); s.innerHTML = icono(n, 12); return s; };
    // Estado (only when the page receives it)
    const est = el("div", "hp-estado"), tit = el("div", "hp-fila"), nom = el("span", "hp-etq", "Estado");
    tit.append(nom);
    const ol = el("ol", "hp-pasos"); ol.setAttribute("aria-label", tx("Status ladder", "Escalera del estado"));
    ESCALERA.forEach((n, k) => { const li = el("li", v.estado !== null ? claseDePaso(k, v.estado) : ""); li.title = n; li.setAttribute("aria-label", n); if (k === v.estado) li.setAttribute("aria-current", "step"); ol.appendChild(li); });
    if (v.estado !== null) tit.append(el("span", v.estado < 0 ? "hp-val ok" : "hp-val aviso", v.estado < 0 ? "Estable" : ESCALERA[v.estado]));
    est.append(tit, ol);

    // Carga y Aliento: one row each, only for a value that reaches the page
    const barra = (cls: string, etiqueta: string, icon: string, dato: { pct: number } | null, texto: string): HTMLElement[] => {
      if (!dato) return [];
      const b = el("div", `hp-recurso ${cls}`), fila = el("div", "hp-fila"), n = el("span", "hp-etq"); n.append(ico(icon), document.createTextNode(` ${etiqueta}`));
      const tr = el("div", "hp-barra"); fila.append(n);
      fila.append(el("span", "hp-num", texto)); const r = el("i"); r.style.width = `${dato.pct}%`; tr.appendChild(r);
      tr.setAttribute("role", "meter"); tr.setAttribute("aria-label", etiqueta); tr.setAttribute("aria-valuemin", "0"); tr.setAttribute("aria-valuemax", "100"); tr.setAttribute("aria-valuenow", String(Math.round(dato.pct))); tr.setAttribute("aria-valuetext", texto);
      b.append(fila, tr); return [b];
    };
    cuerpo.replaceChildren(cab, ...(v.estado !== null ? [est] : []),
      ...barra("carga", tx("Charge", "Carga"), "lightning", v.carga, v.carga ? `${v.carga.valor} / ${v.carga.max}` : ""),
      ...barra("aliento", tx("Breath of the Veil", "Aliento del Velo"), "moon-stars", v.aliento, v.aliento ? `${v.aliento.pct} %` : ""));
    if (raiz.children.length !== (abrir ? 3 : 2) || !raiz.contains(retrato)) raiz.replaceChildren(...(abrir ? [abrir] : []), retrato, cuerpo);
    raiz.hidden = false;
  };
  pintar();
  cadaVisible(pintar, 1000);
}
