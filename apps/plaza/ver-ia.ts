// ver-ia (IA8, M-11 groundwork): «see with the AI's eyes». A read-only panel, OFF unless the page is opened with `?veria` (a dev / QA flag: nothing is
// loaded, drawn or listened to otherwise). It shows, for ONE AI near you (an inhabitant or an agent that came through the MCP door), the same text and
// data the bridge's `mirar` and `oir` would give it — the untrusted words fenced in their <material> block, drawn as a box of its own — rebuilt only from
// what this page already knows (ver-ia-logica.ts). It shows nothing you could not see: no other session's data, no keys, no server call.
// Accessible: a native <details>, a labelled <select> and button (keyboard and screen reader), plain text in <pre> (never innerHTML), and a button that
// speaks the lines outside the fence through the page's live region. «Menos movimiento»: the panel never moves.
import type { Msg } from "../../packages/feature/src/index.ts";
import { iasVisibles, partirMaterial, percepcionDe, resumenHablado, DICHOS_MAX } from "./ver-ia-logica.ts";
import type { Dicho, Fuente } from "./ver-ia-logica.ts";
import { textosVerIA } from "./ver-ia-textos.ts";
import type { TextosVerIA } from "./ver-ia-textos.ts";

export { textosVerIA };
export type { TextosVerIA };

export const CSS_VER_IA = `
#ver-ia { position: fixed; right: 10px; bottom: 10px; z-index: 98; max-width: min(520px, calc(100vw - 20px)); max-height: 70vh; overflow: auto; margin: 0; padding: 6px 8px; border-radius: 8px; background: rgba(10, 14, 22, .92); color: #e6eef8; font: 12px/1.4 system-ui, sans-serif; }
#ver-ia[hidden] { display: none; }
#ver-ia summary { cursor: pointer; font-weight: 600; }
#ver-ia summary:focus-visible, #ver-ia select:focus-visible, #ver-ia button:focus-visible, #ver-ia pre:focus-visible { outline: 2px solid #ffd54a; outline-offset: 2px; }
#ver-ia .ver-ia-aviso { margin: 6px 0; color: #b9c8da; }
#ver-ia label { display: block; margin: 6px 0 2px; }
#ver-ia h3 { margin: 8px 0 2px; font-size: 12px; }
#ver-ia pre { margin: 2px 0; padding: 4px 6px; white-space: pre-wrap; overflow-wrap: anywhere; font: 11px/1.35 ui-monospace, monospace; background: rgba(255, 255, 255, .06); border-radius: 4px; }
#ver-ia .ver-ia-material { margin: 4px 0; border: 2px dashed #ffb74d; border-radius: 6px; padding: 2px; }
#ver-ia .ver-ia-material > p { margin: 2px 4px; color: #ffcc80; font-size: 11px; }
#ver-ia .ver-ia-material pre { background: rgba(255, 183, 77, .12); }
`;

type Opciones = {
  fuente: () => Fuente;
  /** Entities that are AIs (the page's `iaPagina.lista()`). */
  ias: () => readonly number[];
  /** Subscribe to the page's feature events (`session.features.tap`): the chat lines are kept from now on. */
  escuchar: (fn: (feature: string, event: string, msg: Msg) => void) => void;
  anunciar: (texto: string) => void;
  idioma: () => string;
  raiz?: HTMLElement;
  /** Milliseconds between refreshes while the panel is open (1000). */
  cadaMs?: number;
};

/** Mounts the panel. Nothing runs while it is closed: the timer only works with `details.open`. */
export function montarVerIA(o: Opciones) {
  const doc = document, raiz = o.raiz ?? doc.body, t = () => textosVerIA(o.idioma());
  const dichos: Dicho[] = [];
  let n = 0;
  o.escuchar((feature, event, msg) => {
    if (feature !== "chat" || (event !== "dicho" && event !== "zona")) return;
    const f = o.fuente(), quien = Number(msg.quien), p = quien === f.yo.id ? f.yo : f.figuras.find((x) => x.id === quien);
    if (!p) return; // not placed: we cannot say who is near whom
    dichos.push({ n: ++n, ms: Date.now(), quien, nombre: String(msg.nombre ?? f.nombre(quien) ?? ""), texto: String(msg.texto ?? ""), canal: event === "zona" ? "zona" : "cerca", x: p.x, z: p.z });
    if (dichos.length > DICHOS_MAX * 4) dichos.splice(0, dichos.length - DICHOS_MAX * 4);
  });

  const el = (tag: string, props: Record<string, string> = {}, ...hijos: (Node | string)[]): HTMLElement => { const e = doc.createElement(tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...hijos); return e; };
  const estilo = el("style"); estilo.textContent = CSS_VER_IA; doc.head.append(estilo);
  const resumen = el("summary"), aviso = el("p", { class: "ver-ia-aviso" }), etiqueta = el("label", { for: "ver-ia-ia" }), sel = el("select", { id: "ver-ia-ia" }) as HTMLSelectElement;
  const leer = el("button", { type: "button", id: "ver-ia-leer" }) as HTMLButtonElement, vacio = el("p", { class: "ver-ia-vacio", role: "status" });
  const hMira = el("h3"), hOye = el("h3"), hDatos = el("summary");
  const mkPre = (id: string) => el("pre", { id, tabindex: "0" });
  const miraAntes = mkPre("ver-ia-mira-antes"), miraMat = mkPre("ver-ia-mira-material"), miraDesp = mkPre("ver-ia-mira-despues");
  const oyeAntes = mkPre("ver-ia-oye-antes"), oyeMat = mkPre("ver-ia-oye-material");
  const nota = (id: string) => el("p", { id });
  const notaMira = nota("ver-ia-mira-nota"), notaOye = nota("ver-ia-oye-nota");
  const caja = (pre: HTMLElement, nt: HTMLElement) => el("div", { class: "ver-ia-material", role: "group" }, nt, pre);
  const cajaMira = caja(miraMat, notaMira), cajaOye = caja(oyeMat, notaOye);
  const datos = el("details", { id: "ver-ia-datos" }), datosPre = mkPre("ver-ia-datos-json");
  datos.append(hDatos, datosPre);
  const panel = el("details", { id: "ver-ia", "data-ver-ia": "1" }, resumen, aviso, etiqueta, sel, leer, vacio, hMira, miraAntes, cajaMira, miraDesp, hOye, oyeAntes, cajaOye, datos) as HTMLDetailsElement;
  raiz.append(panel);

  let ultimo = "", opciones = "", reloj: ReturnType<typeof setInterval> | undefined, hablado = "";
  const rotular = () => {
    const x = t();
    resumen.textContent = x.titulo; aviso.textContent = x.aviso; etiqueta.textContent = x.elegir; sel.setAttribute("aria-label", x.elegir);
    leer.textContent = x.leer; hMira.textContent = x.mira; hOye.textContent = x.oye; hDatos.textContent = x.datos;
    notaMira.textContent = x.fiable; notaOye.textContent = x.fiable;
  };
  const pintar = (): void => {
    rotular();
    const f = o.fuente(), lista = iasVisibles(f, o.ias());
    const clave = lista.map((a) => `${a.id}:${a.nombre}`).join("|");
    if (clave !== opciones) { // rebuild the choices only when the AIs in sight change, so the keyboard keeps its place
      opciones = clave;
      const previo = sel.value;
      sel.replaceChildren(...lista.map((a) => { const op = el("option", { value: String(a.id) }, `${a.nombre} · ${Math.round(a.distancia)} m`) as HTMLOptionElement; return op; }));
      if (lista.some((a) => String(a.id) === previo)) sel.value = previo;
    }
    const hay = lista.length > 0;
    sel.disabled = !hay; leer.disabled = !hay;
    vacio.textContent = hay ? "" : t().ninguna; (vacio as HTMLElement).hidden = hay;
    const p = hay ? percepcionDe(f, Number(sel.value || lista[0]!.id), dichos) : null;
    for (const e of [hMira, miraAntes, cajaMira, miraDesp, hOye, oyeAntes, cajaOye, datos]) (e as HTMLElement).hidden = !p;
    if (!p) { ultimo = ""; hablado = ""; return; }
    const m = partirMaterial(p.mirar.texto), h = partirMaterial(p.oir.texto);
    cajaOye.hidden = h.material === ""; cajaMira.hidden = m.material === ""; // an answer with no fenced block draws no box
    const json = JSON.stringify({ mirar: p.mirar.datos, oir: p.oir.datos }, null, 2);
    const firma = [m.antes, m.material, m.despues, h.antes, h.material, json, o.idioma()].join("\u0001");
    if (firma === ultimo) return; // nothing changed: touch no node
    ultimo = firma;
    miraAntes.textContent = m.antes; miraMat.textContent = m.material; miraDesp.textContent = m.despues;
    oyeAntes.textContent = h.antes; oyeMat.textContent = h.material;
    datosPre.textContent = json;
    hablado = `${t().elegida} ${sel.selectedOptions[0]?.textContent ?? ""}. ${resumenHablado(p.mirar.texto)}`;
  };
  const arrancar = () => { if (panel.open) { pintar(); reloj ??= setInterval(pintar, o.cadaMs ?? 1000); } else if (reloj) { clearInterval(reloj); reloj = undefined; } };
  panel.addEventListener("toggle", arrancar);
  sel.addEventListener("change", () => { ultimo = ""; pintar(); });
  leer.addEventListener("click", () => { pintar(); if (hablado) o.anunciar(hablado); });
  rotular();
  return { el: panel, pintar, abrir(si = true) { panel.open = si; arrancar(); }, get abierto() { return panel.open; } };
}
