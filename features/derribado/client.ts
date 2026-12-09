// derribado — client part (v1, Y45b). What the page shows of the downed state, and nothing it decides: the server says who is down
// (a card `d:<entity>` exists only while it lasts), who may lift and when it ends.
//   · a label «Derribado» over every downed person, yours included (`view.label`; cleared when the card goes);
//   · two buttons in the action bar (`api.action`, no gesture needed: the same verbs an agent calls): «Levantar» while somebody is
//     down near you (the server picks the nearest in reach and says why when none is), and «Pedir ayuda» / «Rendirse» while YOU are down;
//   · the Entorno switch (`interruptor`): only asks (`encender`); the server checks who and keeps it in derribado.json.
// The page never moves anyone: lifting, reappearing and the clock are the server's.
import { tx } from "../../packages/feature/src/idioma.ts";
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg } from "../../packages/feature/src/index.ts";
import { derribado as decl, TIEMPO_MAX_S } from "./feature.ts";

type Res = { ok: true } | { ok: false; why: string };
const SIN = (): Res => ({ ok: false, why: tx("the downed state is not on this server", "el estado derribado no está en este servidor") });
/** A person who is down, as the page knows it (their card). `yo` = it is this page's player. */
export type Caido = { key: string; quien: number; nombre: string; x: number; y: number; z: number; radio: number; seguro: boolean; yo: boolean };
/** The word over a downed person (a getter: read in the language of that moment). */
export const rotulo = (): string => tx("Down", "Derribado");

export function crearCliente() {
  let A: ClientApi | null = null;
  const estado = { puede: false, ultimoRechazo: "" };
  let encendida = false;
  const oyentes = new Set<() => void>();
  const avisar = () => { for (const fn of oyentes) fn(); };
  const marcados = new Set<number>();                 // who this page put a label on (to clear it when they stand up)

  const caidos = (): Caido[] => (A ? A.state.keys().flatMap((k) => {
    const v = A!.state.get(k), q = Number(/^d:(\d+)$/.exec(k)?.[1] ?? NaN);
    return v && Number.isInteger(q) ? [{ key: k, quien: q, nombre: String(v.nombre), x: Number(v.x), y: Number(v.y) || 0, z: Number(v.z), radio: Number(v.radio), seguro: v.seguro !== false, yo: q === A!.self() }] : [];
  }) : []);

  const derribado = {
    /** Everybody down this page knows about (within the area of interest). */
    caidos,
    /** True while this page's player is down. */
    estoy: (): boolean => caidos().some((c) => c.yo),
    /** True when somebody else is down (the «Levantar» button shows; the server decides who is within reach). */
    hayQuienLevantar: (): boolean => caidos().some((c) => !c.yo),
    /** Lift a companion (`quien` = their entity; none = whoever is nearest within reach). No item, no cost. */
    levantar: (quien?: number): Res => (A ? A.send("levantar", { cosa: quien === undefined ? "" : `d:${quien}` }) : SIN()),
    pedirAyuda: (): Res => (A ? A.send("pedirAyuda", {}) : SIN()),
    /** Give up waiting: go back to the world's reappearance spot now. */
    rendirse: (): Res => (A ? A.send("rendirse", {}) : SIN()),
    aviso: (): string => estado.ultimoRechazo,
    /** The switch of the Entorno panel: only asks (the server checks who and keeps it in derribado.json); `activa` = the server's state. */
    interruptor: {
      estado,
      activa: (): boolean => encendida,
      poner: (activa: boolean): Res => (A ? A.send("encender", { activa }) : SIN()),
    },
    alCambiar: (fn: () => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };

  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange((key, v) => {
      const q = Number(/^d:(\d+)$/.exec(key)?.[1] ?? NaN);
      if (Number.isInteger(q)) {
        if (v) { marcados.add(q); api.view.label(q, rotulo(), TIEMPO_MAX_S * 1000); }
        else if (marcados.delete(q)) api.view.label(q, "", 1);
      }
      avisar();
    });
    api.on("permiso", (m: Msg) => { estado.puede = m.encender === true; });
    api.on("encendido", (m: Msg) => { encendida = m.activa === true; avisar(); });
    api.on("rechazado", (m: Msg) => { estado.ultimoRechazo = String(m.motivo); avisar(); });
    api.action({ id: "levantar", get label() { return tx("Lift", "Levantar"); }, get describe() { return tx("Lift the nearest companion who is down (within 2.5 m): no item, no cost", "Levantar al compañero derribado que tengas más cerca (a 2,5 m): sin objeto ni coste"); }, run: () => { derribado.levantar(); }, disponible: () => !derribado.estoy() && derribado.hayQuienLevantar() });
    api.action({ id: "pedirAyuda", get label() { return tx("Ask for help", "Pedir ayuda"); }, get describe() { return tx("You are down: call whoever is within 40 m", "Estás derribado: avisa a quien esté a 40 m"); }, run: () => { derribado.pedirAyuda(); }, disponible: () => derribado.estoy() });
    api.action({ id: "rendirse", get label() { return tx("Respawn now", "Reaparecer ya"); }, get describe() { return tx("You are down: go back to the respawn point now; you lose nothing", "Estás derribado: volver ya al punto de reaparición; no pierdes nada"); }, run: () => { derribado.rendirse(); }, disponible: () => derribado.estoy() });
  });
  return { parts: [parte], derribado };
}

const pagina = crearCliente();
export const derribado = pagina.derribado;
export const interruptor = pagina.derribado.interruptor;
export default pagina.parts[0];
