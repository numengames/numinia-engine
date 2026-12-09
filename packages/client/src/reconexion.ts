// U1R: reconnecting when the socket drops. Two small pieces, no DOM:
//  - `Reconexion`: the policy (a state machine). Which closes are final, how long to wait before attempt n (doubling, capped, jittered),
//    when to give up and let the person press «Retry».
//  - `transporteReconectable`: a Transport that looks like ONE connection to the session but opens a new socket when the old one is lost,
//    saying «this is the same person coming back» (`?reanudar=1`) so the server lets go of the old avatar at once.
// Everything time- or random-dependent is injected, so the tests run it with a fake clock and a fake socket.
import { CIERRE_REEMPLAZO, CIERRE_ROLES, CIERRE_TOPE_IP, MSG } from "../../net/src/index.ts";
import type { Transport } from "../../net/src/index.ts";

/** Wait before the first retry (ms); doubles each time up to ESPERA_TOPE_MS. */
export const ESPERA_BASE_MS = 500;
export const ESPERA_TOPE_MS = 15_000;
/** Failed attempts in a row before the page stops and offers «Retry» (≈ 1 minute of trying with the numbers above). */
export const INTENTOS_MAX = 8;

/** conectada = joined and hearing the server; reconectando = lost it, trying again; caida = gave up, waiting for the person to press «Retry». */
export type EstadoConexion = "conectada" | "reconectando" | "caida";

/** The wait before attempt `n` (1 = the first retry): `base · 2^(n-1)` up to `tope`, then jittered to between its half and its whole (`azar` in [0,1)),
 * so a server that restarts is not hit by every page at the same instant. Whole milliseconds. */
export function esperaDelIntento(n: number, azar: number, base = ESPERA_BASE_MS, tope = ESPERA_TOPE_MS): number {
  const techo = Math.min(tope, base * 2 ** (Math.max(1, Math.floor(n)) - 1));
  return Math.round(techo * (0.5 + 0.5 * Math.min(0.999999, Math.max(0, azar))));
}

/** Closes that are never retried: the world's roles took the person out, or the same person joined elsewhere (a retry would only start a quarrel). */
export const cierreSinVuelta = (code: number): boolean => code === CIERRE_ROLES || code === CIERRE_REEMPLAZO || code === CIERRE_TOPE_IP; // O4a: refused again at once

export type Decision = { accion: "fin" } | { accion: "esperar"; ms: number; intento: number } | { accion: "rendirse" };

export class Reconexion {
  estado: EstadoConexion = "conectada";
  /** Failed attempts since the last time the server was heard. */
  intento = 0;
  /** Has the server ever spoken on this page? A page that never joined is not «reconnecting»: its first failure is final (the page says «cannot reach the server»). */
  unido = false;
  private readonly azar: () => number;
  private readonly maximo: number; private readonly base: number; private readonly tope: number;
  constructor(azar: () => number = Math.random, maximo = INTENTOS_MAX, base = ESPERA_BASE_MS, tope = ESPERA_TOPE_MS) { this.azar = azar; this.maximo = maximo; this.base = base; this.tope = tope; }

  /** The server sent something on the current socket: we are joined; the failure count starts over. (A socket the server opens and closes at once, e.g. «world full», never gets here.) */
  oido(): void { this.unido = true; this.intento = 0; this.estado = "conectada"; }

  /** The current socket closed with `code`. */
  cerrado(code: number): Decision {
    if (!this.unido || cierreSinVuelta(code)) return { accion: "fin" };
    this.intento++;
    if (this.intento > this.maximo) { this.estado = "caida"; return { accion: "rendirse" }; }
    this.estado = "reconectando";
    return { accion: "esperar", ms: esperaDelIntento(this.intento, this.azar(), this.base, this.tope), intento: this.intento };
  }

  /** The person pressed «Retry» (or the network came back): the count starts over. */
  reintentar(): void { this.intento = 0; this.estado = "reconectando"; }
}

/** What `webSocketClient` gives (net): one socket, with its first-open and its close. */
export type ClienteCrudo = Transport & { opened: Promise<void>; closed: Promise<{ code: number; reason: string }>; close(): void };

export type TransporteReconectable = Transport & {
  /** The FIRST socket's opening (rejects when it cannot be reached; later sockets never reject this). */
  opened: Promise<void>;
  /** Resolves once, when the connection is over for good: a close that is never retried, the first socket failing before the server ever spoke, or `close()`. */
  closed: Promise<{ code: number; reason: string }>;
  /** Close for good (no reconnection). */
  close(): void;
  readonly estado: EstadoConexion;
  /** Failed attempts since the server was last heard. */
  readonly intento: number;
  /** Called when the state or the attempt number changes (not on the very first connection). */
  alCambiar(f: (estado: EstadoConexion, intento: number) => void): void;
  /** «Retry»: only does something while `caida`. */
  reintentar(): void;
  /** Do not wait the rest of the pause before the next attempt (the network came back, the tab was shown): only does something while waiting. */
  adelantar(): void;
};

export type OpcionesReconexion = {
  azar?: () => number;
  /** Run `f` after `ms`; returns how to cancel it. Default: setTimeout. */
  programar?: (ms: number, f: () => void) => () => void;
  maximo?: number; base?: number; tope?: number;
};

/** `crear(reanuda)` opens a socket: `reanuda` is false for the first one and true for every later one. */
export function transporteReconectable(crear: (reanuda: boolean) => ClienteCrudo, o: OpcionesReconexion = {}): TransporteReconectable {
  const pol = new Reconexion(o.azar, o.maximo, o.base, o.tope);
  const programar = o.programar ?? ((ms, f) => { const id = setTimeout(f, ms); return () => clearTimeout(id); });
  let cb: ((b: Uint8Array) => void) | null = null;
  const espera: Uint8Array[] = []; // same rule as the raw client: what arrives before the first listener waits (of the snapshots, only the newest)
  const oyentes: ((e: EstadoConexion, n: number) => void)[] = [];
  let cur!: ClienteCrudo, previos = 0, terminado = false, cancelarEspera: (() => void) | null = null;
  let avisado: EstadoConexion = "conectada", avisadoN = 0;
  let resolverCierre!: (c: { code: number; reason: string }) => void;
  const closed = new Promise<{ code: number; reason: string }>((ok) => { resolverCierre = ok; });

  const avisar = (): void => {
    if (pol.estado === avisado && pol.intento === avisadoN) return;
    avisado = pol.estado; avisadoN = pol.intento;
    for (const f of oyentes) { try { f(avisado, avisadoN); } catch { /* a listener's fault is not the connection's */ } }
  };
  const entrega = (b: Uint8Array): void => {
    if (cb) { cb(b); return; }
    if (b[0] === MSG.SNAPSHOT) { const i = espera.findIndex((x) => x[0] === MSG.SNAPSHOT); if (i >= 0) espera.splice(i, 1); }
    espera.push(b);
  };
  function conectar(reanuda: boolean): ClienteCrudo {
    const raw = crear(reanuda);
    let oyoAlgo = false;
    if (cur) previos += cur.sentBytes; // the new socket counts on from what the old one sent
    cur = raw;
    raw.opened.catch(() => {}); // the first one's rejection is the page's to show (through `opened` below); the others are just failed attempts
    raw.onMessage((b) => {
      if (raw !== cur) return;
      const primero = !oyoAlgo; oyoAlgo = true;
      if (primero) pol.oido();
      entrega(b);
      if (primero) avisar(); // after the session has read the WELCOME: when the page hears «connected», it already is
    });
    void raw.closed.then((c) => alCerrar(raw, c));
    return raw;
  }
  function alCerrar(raw: ClienteCrudo, c: { code: number; reason: string }): void {
    if (raw !== cur) return;
    if (terminado) { resolverCierre(c); return; }
    const d = pol.cerrado(c.code);
    if (d.accion === "fin") { terminado = true; resolverCierre(c); return; }
    avisar();
    if (d.accion === "esperar") cancelarEspera = programar(d.ms, () => { cancelarEspera = null; if (!terminado) conectar(true); });
  }

  const primero = conectar(false);
  const t: TransporteReconectable = {
    get sentBytes() { return previos + cur.sentBytes; },
    opened: primero.opened,
    closed,
    send(bytes, reliable) { cur.send(bytes, reliable); }, // a closed socket drops it (the raw client checks readyState)
    buffered: () => cur.buffered?.() ?? 0,
    onMessage(f) { cb = f; for (const b of espera.splice(0)) f(b); },
    close() {
      if (terminado) { cur.close(); return; } // already over
      terminado = true;
      if (cancelarEspera) { cancelarEspera(); cancelarEspera = null; resolverCierre({ code: 1000, reason: "cerrada" }); return; } // between two sockets
      if (pol.estado === "caida") { resolverCierre({ code: 1000, reason: "cerrada" }); return; } // gave up: no socket is open to say so
      cur.close(); // its close event resolves `closed`
    },
    get estado() { return pol.estado; },
    get intento() { return pol.intento; },
    alCambiar(f) { oyentes.push(f); },
    reintentar() {
      if (terminado || pol.estado !== "caida") return;
      pol.reintentar(); avisar(); conectar(true);
    },
    adelantar() {
      if (terminado || !cancelarEspera) return;
      cancelarEspera(); cancelarEspera = null; conectar(true);
    },
  };
  return t;
}
