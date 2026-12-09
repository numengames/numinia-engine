// inventario — client part (Y1). Keeps the Reserva as the server sends it (whole, after each change) and offers the
// page and agents a tiny controller: lista(), resumen(), equipar(id), desequipar(id), soltar(id, n), alCambiar(fn).
// The panel itself is apps/plaza/inventario.ts; the sheet (ficha) reads resumen().
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart } from "../../packages/feature/src/index.ts";
import { inventario } from "./feature.ts";
import { BOLSA_HUECOS, grabosoLibre } from "./reglas.ts";
import { frase } from "./ficha.ts";
import type { Color, Tipo } from "./reglas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type ObjetoVista = { id: string; tipo: Tipo; clase: string; nombre: string; icono: string; color: Color; valor: number; n: number; portado: boolean; modelo: string; competencia: string; riesgo: string; propiedad: string; descripcion: string; consecuencia: string; hueco: number };
type Res = { ok: true } | { ok: false; why: string };

export function crearCliente() {
  let A: ClientApi | null = null;
  let objetos: ObjetoVista[] = [], llegando: ObjetoVista[] | null = null, esperados = 0;
  const estado = { ultimoRechazo: "", ultimoRecibido: "", llena: false, huecos: BOLSA_HUECOS as number, graboso: false }; // graboso: the world defines the Graboso as a relic; llena: the last refusal was «la Bolsa está llena» (until the next list arrives)
  const armas = new Map<number, { modelo: string; nombre: string }>(); // who holds which weapon in their hand now (for checks and the sheet)
  const reliquias = new Map<string, { ent: number; nombre: string; linea: string }>(); // Y2 part 2: the relics people carry in plain view (shared state `r:<entity>:<id>`), by key
  const oyentes = new Set<() => void>();
  const avisar = () => { for (const f of oyentes) { try { f(); } catch { /* a panel's problem is its own */ } } };
  const sin = (why: string): Res => ({ ok: false, why });

  const ctl = {
    estado,
    /** Everything you own, as it arrived: carried things first, then the Reserva. */
    lista: (): ObjetoVista[] => [...objetos].sort((a, b) => Number(b.portado) - Number(a.portado)),
    portados: (): ObjetoVista[] => objetos.filter((o) => o.portado),
    reserva: (): ObjetoVista[] => objetos.filter((o) => !o.portado),
    /** t_31e1f7ea: the weapon in each person's hand now (entity → its model and name), as the server shares it. */
    armasEnMano: (): Record<number, { modelo: string; nombre: string }> => Object.fromEntries(armas),
    /** Y2 part 2: the relics people carry in plain view now — each one's owner (entity), name and the one-line card the shared state carries (the same words `cards()` gives screen readers and agents). */
    reliquiasALaVista: (): { key: string; ent: number; nombre: string; linea: string }[] => [...reliquias].map(([key, r]) => ({ key, ...r })),
    /** Y2 part 2: what YOUR detail card for an object says, as one sentence (name, type, description, Competencia, property, Factor de Riesgo) — what the panel reads aloud and what an agent can take as is. */
    fichaDe: (id: string): string => { const o = objetos.find((x) => x.id === id); return o ? frase(o, tx) : ""; },
    /** The Bolsa galáctica: slots in use (everything not carried; a stack is one) of `huecos` (the server says how many). */
    bolsa: () => ({ ocupados: objetos.filter((o) => !o.portado).length, huecos: estado.huecos }),
    /** t_f87ffb93: may this player use the Graboso (button, K, the watch's «Grabar»)? Yes unless the world defines it as a relic and you do not carry it. */
    grabosoLibre: (): boolean => grabosoLibre(estado.graboso, objetos),
    /** For the player sheet. */
    resumen: () => ({ objetos: objetos.length, portados: objetos.filter((o) => o.portado).length, prestigio: objetos.filter((o) => o.clase === "semilla").reduce((s, o) => s + o.valor * o.n, 0) }),
    equipar: (id: string): Res => A?.send("equipar", { id }) ?? sin(tx("the page has not started yet", "la página aún no ha arrancado")),
    desequipar: (id: string): Res => A?.send("desequipar", { id }) ?? sin(tx("the page has not started yet", "la página aún no ha arrancado")),
    soltar: (id: string, n = 0): Res => A?.send("soltar", { id, n }) ?? sin(tx("the page has not started yet", "la página aún no ha arrancado")),
    /** Y2 part 3: put an object in bag slot `hueco` (0-based, 0..41). The server decides: a free slot takes it, a held one swaps, a carried thing needs a free one. The agent's verb is `ordenar` (packages/agent/src/verbos.ts), which sends this same intent; it is not called `mover` there because that is the builder's verb. */
    mover: (id: string, hueco: number): Res => A?.send("mover", { id, hueco }) ?? sin(tx("the page has not started yet", "la página aún no ha arrancado")),
    alCambiar: (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
  };

  const part: ClientPart = clientPart(inventario, (api) => {
    A = api;
    api.on("lista", (m) => { estado.llena = false; estado.huecos = Number(m.huecos) || BOLSA_HUECOS; estado.graboso = m.graboso === true; esperados = Number(m.total); llegando = []; if (esperados === 0) { objetos = []; llegando = null; avisar(); } });
    api.on("objeto", (m) => {
      if (!llegando) return;
      llegando.push({ id: String(m.id), tipo: m.tipo as Tipo, clase: String(m.clase), nombre: String(m.nombre), icono: String(m.icono ?? ""), color: (m.color as Color) ?? "", valor: Number(m.valor) || 0, n: Number(m.n) || 0, portado: m.portado === true, modelo: String(m.modelo ?? ""), competencia: String(m.competencia ?? ""), riesgo: String(m.riesgo ?? ""), propiedad: String(m.propiedad ?? ""), descripcion: String(m.descripcion ?? ""), consecuencia: String(m.consecuencia ?? ""), hueco: Number.isInteger(m.hueco) ? Number(m.hueco) : -1 });
      if (llegando.length >= esperados) { objetos = llegando; llegando = null; avisar(); }
    });
    // t_31e1f7ea: the weapon each person holds in their hand (shared state `a:<entity>`) → the page draws it on their avatar
    api.state.onChange((k, v) => {
      if (k.startsWith("r:")) { // Y2 part 2: a relic someone carries in plain view
        const ent = Number(k.split(":")[1]);
        if (v && Number.isInteger(ent)) reliquias.set(k, { ent, nombre: String(v.nombre), linea: String(v.linea ?? "") }); else reliquias.delete(k);
        avisar();
        return;
      }
      if (!k.startsWith("a:")) return;
      const ent = Number(k.slice(2));
      if (!Number.isInteger(ent)) return;
      if (v) armas.set(ent, { modelo: String(v.modelo), nombre: String(v.nombre) }); else armas.delete(ent);
      api.view.lleva?.(ent, v ? { model: String(v.modelo), donde: "mano", nombre: String(v.nombre) } : null, "arma");
    });
    api.on("recibido", (m) => { estado.ultimoRecibido = String(m.nombre); });
    api.on("rechazado", (m) => { estado.ultimoRechazo = String(m.motivo); estado.llena = m.llena === true; avisar(); });
  });

  return { parts: [part], inventario: ctl };
}

const pagina = crearCliente();
/** The page's controller (apps/plaza/inventario.ts mounts the panel on it; the sheet and agents read it too). */
export const inventarioCtl = pagina.inventario;
export default pagina.parts[0];
