// espacios — client part (v1, Y50+Y51, switch and panel Y50b). Keeps the spaces near you as the server publishes them, which
// one is yours and the last thing it told you; asks the verbs and decides nothing. The server's notices are spoken and
// sounded by the engine's announce path (feature.ts), so a page without a panel still hears them. Names inside are
// untrusted text: paint them as text only. The panel is a lazy module (apps/plaza/espacios.ts) that reads this.
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi, ClientPart, Msg } from "../../packages/feature/src/index.ts";
import { espacios as decl } from "./feature.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export type Espacio = { id: string; nombre: string; x: number; y: number; z: number; radio: number; estado: "libre" | "privado"; duenoNombre: string; cosas: number; tope: number; invitados: number };
export type Que = "lista" | "aviso" | "concedido" | "rechazado" | "tuyo" | "encendido";
type Res = { ok: true } | { ok: false; why: string };
const SIN = (): Res => ({ ok: false, why: tx("the spaces feature is not on this server", "la función espacios no está en este servidor") });

export function crearCliente() {
  let A: ClientApi | null = null;
  let ultimoAviso = "", ultimoRechazo = "", ultimoConcedido = "";
  let encendida = false, tuyoId = "", tuyoNombre = "", tuyoInvitados: string[] = [];
  const estado = { puede: false, ultimoRechazo: "" };
  const oyentes = new Set<(que: Que) => void>();
  const avisar = (que: Que) => { for (const fn of oyentes) fn(que); };
  const leer = (k: string, m: Msg): Espacio => ({ id: k, nombre: String(m.nombre), x: Number(m.x), y: Number(m.y), z: Number(m.z), radio: Number(m.radio), estado: m.estado === "privado" ? "privado" : "libre", duenoNombre: String(m.duenoNombre ?? ""), cosas: Number(m.cosas), tope: Number(m.tope), invitados: Number(m.invitados) });
  const enviar = (intent: string, msg: Msg): Res => (A ? A.send(intent, msg) : SIN());
  const espacios = {
    /** The spaces this page knows (within their area of interest), as last published. */
    lista: (): Espacio[] => (A ? A.state.keys().map((k) => leer(k, A!.state.get(k) as Msg)) : []),
    uno: (id: string): Espacio | null => { const m = A?.state.get(id); return m ? leer(id, m) : null; },
    /** Your space as the server last told you: its id ("" = you have none), its name and the names on its guest list (untrusted text), and its state when it is near enough to be published to this page (else null). */
    mio: (): { id: string; nombre: string; espacio: Espacio | null; invitados: string[] } => ({ id: tuyoId, nombre: tuyoNombre, espacio: tuyoId ? espacios.uno(tuyoId) : null, invitados: tuyoInvitados }),
    ultimoAviso: (): string => ultimoAviso,
    ultimoRechazo: (): string => ultimoRechazo,
    ultimoConcedido: (): string => ultimoConcedido,
    asignar: (id: string, quien: number): Res => enviar("asignar", { id, quien }),
    liberar: (id: string): Res => enviar("liberar", { id }),
    nombrar: (id: string, nombre: string): Res => enviar("nombrar", { id, nombre }),
    invitar: (id: string, quien: number): Res => enviar("invitar", { id, quien }),
    quitar: (id: string, nombre: string): Res => enviar("quitar", { id, nombre }),
    entrar: (id: string): Res => enviar("entrar", { id }),
    colocar: (id: string, tipo: string, x: number, z: number, sobre = 0): Res => enviar("colocar", { id, tipo, x, z, sobre }),
    retirar: (id: string, n: number): Res => enviar("retirar", { id, n }),
    mirar: (id: string): Res => enviar("mirar", { id }),
    /** The switch of the Entorno panel (asks; the server checks who and keeps it in espacios.json). `activa` follows the server's state. */
    interruptor: {
      estado,
      activa: (): boolean => encendida,
      poner: (activa: boolean): Res => enviar("encender", { activa }),
    },
    alCambiar: (fn: (que: Que) => void) => { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
  const parte: ClientPart = clientPart(decl, (api) => {
    A = api;
    api.state.onChange(() => avisar("lista"));
    api.on("permiso", (m) => { estado.puede = m.encender === true; });
    api.on("encendido", (m) => { encendida = m.activa === true; avisar("encendido"); });
    api.on("tuyo", (m) => { tuyoId = String(m.id ?? ""); tuyoNombre = String(m.nombre ?? ""); tuyoInvitados = String(m.invitados ?? "").split("\n").filter(Boolean); avisar("tuyo"); });
    api.on("aviso", (m) => { ultimoAviso = String(m.texto); avisar("aviso"); });
    api.on("concedido", (m) => { ultimoConcedido = String(m.texto); avisar("concedido"); });
    api.on("rechazado", (m) => { ultimoRechazo = estado.ultimoRechazo = String(m.motivo); avisar("rechazado"); });
  });
  return { parts: [parte], espacios };
}

const pagina = crearCliente();
export const espacios = pagina.espacios;
export const interruptor = pagina.espacios.interruptor;
export default pagina.parts[0];
