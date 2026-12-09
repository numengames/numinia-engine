// sucesos — the page part (Y48b): a small card with the event that matters now (the one running, else the one announced; a
// sleeping one only for who may launch it): its name, a progress bar, how many help, and two buttons — «Look» (asks what is
// going on, answered only to you) and «Launch» (only shown to who directs; the server checks again). It only asks
// features/sucesos; the server runs the event. The spoken and sounded notices (announcement, milestones, ending, your reward)
// come through the engine's announce path, so this card adds nothing to the ear: a page without it still hears everything.
// Names and sentences are untrusted text: textContent only. The card is a lazy chunk (main.ts fetches it the first time the
// server publishes an event), so a world without events never downloads it.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import type { Suceso } from "../../features/sucesos/client.ts";
import { elegir, lineas } from "./sucesos-logica.ts";

type Res = { ok: true } | { ok: false; why: string };
export type ControlSucesos = {
  lista(): Suceso[];
  mirar(id: string): Res;
  lanzar(id: string): Res;
  aviso(): string;
  interruptor: { activa(): boolean; estado: { puede: boolean } };
  alCambiar(fn: (que: string) => void): () => void;
};

const CSS = `/* i18n-ok: CSS, not text */
#sucesos-panel { position: fixed; right: 12px; bottom: 210px; z-index: 6; max-width: min(300px, calc(100% - 24px)); box-sizing: border-box; padding: 8px 12px; font: 13px/1.45 "Geist", system-ui, sans-serif; background: var(--n-sup, #1b232b); color: var(--n-texto, #eef2f6); border: 1px solid var(--n-linea, #3b4a58); border-radius: 8px; }
#sucesos-panel[hidden] { display: none; }
#sucesos-panel h3 { margin: 0; font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
#sucesos-panel p { margin: 6px 0 0; overflow-wrap: anywhere; }
#sucesos-panel progress { display: block; width: 100%; height: 10px; margin-top: 6px; accent-color: #ffd27a; }
#sucesos-panel button { margin: 8px 8px 0 0; padding: 6px 10px; border: 0; border-radius: 6px; background: #ffd27a; color: #23303b; font: inherit; cursor: pointer; }
#sucesos-panel button:focus-visible { outline: 3px solid #ffd27a; }
#sucesos-panel .estado { opacity: .85; min-height: 1.4em; }
`;

export function montarSucesos(o: { sucesos: ControlSucesos }): { raiz: HTMLElement; refrescar(): void } {
  const { sucesos } = o;
  if (!document.getElementById("sucesos-css")) { const st = document.createElement("style"); st.id = "sucesos-css"; st.textContent = CSS; document.head.append(st); }
  const raiz = document.createElement("section");
  raiz.id = "sucesos-panel"; raiz.hidden = true; raiz.setAttribute("role", "group");
  const titulo = document.createElement("h3");
  const estado = document.createElement("p");
  const barra = document.createElement("progress"); barra.max = 100;
  const ayudan = document.createElement("p");
  const mirar = document.createElement("button"); mirar.id = "sucesos-mirar"; mirar.type = "button";
  const lanzar = document.createElement("button"); lanzar.id = "sucesos-lanzar"; lanzar.type = "button";
  const aviso = document.createElement("p"); aviso.className = "estado"; aviso.setAttribute("role", "status");
  raiz.append(titulo, estado, barra, ayudan, mirar, lanzar, aviso);
  document.body.append(raiz);
  let actual: Suceso | null = null;
  mirar.addEventListener("click", () => { if (!actual) return; const r = sucesos.mirar(actual.id); if (!r.ok) aviso.textContent = r.why; });
  lanzar.addEventListener("click", () => { if (!actual) return; const r = sucesos.lanzar(actual.id); if (!r.ok) aviso.textContent = r.why; });
  const refrescar = (): void => {
    const puede = sucesos.interruptor.estado.puede;
    actual = sucesos.interruptor.activa() ? elegir(sucesos.lista(), puede) : null;
    raiz.hidden = !actual;
    if (!actual) return;
    const l = lineas(actual);
    titulo.textContent = l.titulo; estado.textContent = l.estado; ayudan.textContent = l.ayudan; ayudan.hidden = !l.ayudan;
    barra.hidden = l.porcentaje === null;
    if (l.porcentaje !== null) { barra.value = l.porcentaje; barra.setAttribute("aria-label", `${l.titulo}: ${l.porcentaje} %`); }
    raiz.setAttribute("aria-label", tx(`Event: ${l.titulo}`, `Suceso: ${l.titulo}`));
    mirar.textContent = tx("Look", "Mirar");
    lanzar.textContent = tx("Launch", "Lanzar"); lanzar.hidden = !(l.lanzable && puede);
  };
  sucesos.alCambiar((que) => { if (que === "aviso") aviso.textContent = sucesos.aviso(); refrescar(); });
  alCambiarIdioma(refrescar);
  refrescar();
  return { raiz, refrescar };
}
