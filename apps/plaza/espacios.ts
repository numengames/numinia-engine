// espacios — the page part (Y50b): a small card with MY space (its name, whether it is private, how full it is), the people on
// its guest list and the «Enter» button. It only asks features/espacios (`entrar`); the server decides who may enter and where
// you stand. Names (the space's, the guests') are untrusted text: set with textContent, never as HTML. The card is a lazy
// chunk: main.ts fetches it the first time the server says a space is yours, so a world without spaces never downloads it.
import type { Espacio } from "../../features/espacios/client.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

type Res = { ok: true } | { ok: false; why: string };
export type ControlEspacios = {
  mio(): { id: string; nombre: string; espacio: Espacio | null; invitados: string[] };
  entrar(id: string): Res;
  ultimoAviso(): string;
  ultimoRechazo(): string;
  alCambiar(fn: (que: string) => void): () => void;
};

const CSS = `/* i18n-ok: CSS, not text */
#espacios-panel { position: fixed; right: 12px; bottom: 150px; z-index: 6; max-width: min(300px, calc(100% - 24px)); box-sizing: border-box; padding: 8px 12px; font: 13px/1.45 "Geist", system-ui, sans-serif; background: var(--n-sup, #1b232b); color: var(--n-texto, #eef2f6); border: 1px solid var(--n-linea, #3b4a58); border-radius: 8px; }
#espacios-panel[hidden] { display: none; }
#espacios-panel summary { cursor: pointer; font-weight: 600; overflow-wrap: anywhere; }
#espacios-panel p, #espacios-panel ul { margin: 6px 0 0; padding: 0; }
#espacios-panel ul { list-style: none; }
#espacios-panel li { overflow-wrap: anywhere; }
#espacios-panel button { margin-top: 8px; padding: 6px 10px; border: 0; border-radius: 6px; background: #ffd27a; color: #23303b; font: inherit; cursor: pointer; }
#espacios-panel summary:focus-visible, #espacios-panel button:focus-visible { outline: 3px solid #ffd27a; }
#espacios-panel .estado { opacity: .85; min-height: 1.4em; }
`;

/** The facts the card shows, as plain text: the title, the line under it and the guest line. Pure (tested without a page). */
export function lineas(m: { id: string; nombre: string; espacio: Espacio | null }, invitados: readonly string[]): { titulo: string; estado: string; invitados: string } {
  const nombre = m.nombre || m.id, e = m.espacio;
  return {
    titulo: tx(`My space: ${nombre}`, `Mi espacio: ${nombre}`),
    estado: e ? `${e.estado === "privado" ? tx("Private", "Privado") : tx("Open", "Abierto")} · ${tx(`${e.cosas} of ${e.tope} things`, `${e.cosas} de ${e.tope} cosas`)}` : tx("Private · walk closer to see what is in it", "Privado · acércate para ver lo que hay"),
    invitados: invitados.length ? tx(`Guests (${invitados.length}):`, `Invitados (${invitados.length}):`) : tx("No guests yet. In the chat: /espacio invitar <person>.", "Sin invitados todavía. En el chat: /espacio invitar <persona>."),
  };
}

export function montarEspacios(o: { espacios: ControlEspacios }): { raiz: HTMLElement; refrescar(): void } {
  const { espacios } = o;
  if (!document.getElementById("espacios-css")) { const st = document.createElement("style"); st.id = "espacios-css"; st.textContent = CSS; document.head.append(st); }
  const raiz = document.createElement("details");
  raiz.id = "espacios-panel"; raiz.hidden = true; raiz.open = true;
  const titulo = document.createElement("summary");
  const estado = document.createElement("p");
  const quienes = document.createElement("p");
  const lista = document.createElement("ul");
  const entrar = document.createElement("button");
  entrar.id = "espacios-entrar"; entrar.type = "button";
  const aviso = document.createElement("p"); aviso.className = "estado"; aviso.setAttribute("role", "status");
  raiz.append(titulo, estado, quienes, lista, entrar, aviso);
  document.body.append(raiz);
  entrar.addEventListener("click", () => {
    const { id } = espacios.mio();
    if (!id) return;
    const r = espacios.entrar(id);
    if (!r.ok) aviso.textContent = r.why;
  });
  const refrescar = (): void => {
    const m = espacios.mio(), invitados = m.invitados;
    raiz.hidden = !m.id;
    if (!m.id) return;
    const l = lineas(m, invitados);
    titulo.textContent = l.titulo; estado.textContent = l.estado; quienes.textContent = l.invitados;
    lista.replaceChildren(...invitados.map((n) => { const li = document.createElement("li"); li.textContent = n; return li; }));
    entrar.textContent = tx("Enter my space", "Entrar en mi espacio");
  };
  espacios.alCambiar((que) => {
    if (que === "aviso" || que === "concedido") aviso.textContent = espacios.ultimoAviso();
    else if (que === "rechazado") aviso.textContent = espacios.ultimoRechazo();
    refrescar();
  });
  alCambiarIdioma(refrescar);
  refrescar();
  return { raiz, refrescar };
}
