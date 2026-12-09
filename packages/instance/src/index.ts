// instance: the authoritative server loop, wired to clients through the Transport interface.
// The same code runs over in-memory loopback (tests, headless runs) and over WebSocket (server).
import { rngNext, fxToFloat, fx, FX_ONE } from "../../core/src/index.ts";
import { createSim, setMovimiento, spawnAvatar, step, stateHash, setSolids, solidsFrom, contarSolidos, SOLIDS_MAX, sitioLibre, onFloor, rayBvh, setMesh, groundHeight, PISO_SIN_SUELO, sinSueloDelEstado, SUELO_MINIMO_SIN_SUELO, discoDelEstado, setDisco, SUELO_MINIMO_DISCO, BTN_JUMP, BTN_RUN, INPUT_STRIDE, ORDER_STRIDE, ORDER_PONER, ORDER_QUIETO, ORDER_EMPUJAR, ORDER_SENTAR, ORDER_VOLAR, QUIETO_MAX, MODO_SENTADO, getMotionExtra } from "../../sim/src/index.ts";
import type { SimState, SpawnArea, Bvh } from "../../sim/src/index.ts";
import { terrenoDelEstado, terrenoMalla, claveTerreno, combinarMallas, sueloMinimoTerreno } from "../../sim/src/terreno-malla.ts";
import type { TerrenoMalla } from "../../sim/src/terreno-malla.ts";
import {
  MSG, SILENCIO_MS, SILENCIO_OCULTA_MS, decodeLatido, buildGrid, selectVisible, encodeSnapshot, cuantizar, decodeSnapshot, encodeInput, decodeInput,
  encodePong, decodeTime, encodeWelcome, decodeWelcome, loopbackPair, decodeReport,
  decodeIdentityRequest, decodePase, encodeIdentity, leerVozSubida, codificarVozBajada, elegirVoces, VOZ_RADIO_M, VOZ_TRAMAS_S, VOZ_TOPE,
  encodeCondiciones, decodeAceptar, encodeLeyendo, LEYENDO_POR_MENSAJE, PANTALLA_TRAMA_BAJADA,
} from "../../net/src/index.ts";
import { agenteDe, emitir, nombreDe, nuevoId, today, verificar, verificarAgente } from "./identidad.ts";
import { Pantallas, pantallasDelEstado } from "./pantallas.ts";
import type { PantallaMundo } from "./pantallas.ts";
import type { Who } from "./identidad.ts";
export type { Who } from "./identidad.ts";
import type { Aceptacion, CondicionesMensaje, Transport, Viewer, Welcome } from "../../net/src/index.ts";
import { ServerRuntime } from "../../feature/src/index.ts";
import type { BienFirmable, FeatureStorage, ReciboLeido, ServerPart, RayHit, Orden, VozBurbujas } from "../../feature/src/index.ts";

/** t_9cb3f636: a mark of «put there on purpose» rides in this many ticks of snapshots (0.25 s at 20 Hz: two or three snapshots). */
export const SALTO_TICKS = 5;
/** BP1: a connection with more than this many bytes waiting in its socket's send buffer (`Transport.buffered()`) gets no snapshot this round
 * (snapshots are unreliable and the newest wins: sending more would only queue more, in the server's memory, for a link that cannot take it). */
export const SNAPSHOT_BUFFER_MAX = 64 * 1024;
/** BP1: a connection that stays over the cap this long (ms, by the instance's clock) is cut with CIERRE_LENTO. */
export const SNAPSHOT_STALL_MS = 10_000;

export type InstanceOptions = {
  seed: number; capacity: number; k: number; snapshotEvery: number;
  reference?: Welcome["ref"]; // determinism probe sent to every client on join
  features?: readonly ServerPart[]; // game features (J7); none = the wire is exactly the pre-J7 one
  log?: (line: string) => void;
  sign?: (text: string) => string; // HMAC with the server's secret, for features (api.sign)
  onReport?: (entity: number, report: Record<string, unknown>) => void; // T1: how a player entered (server/sesiones.ts)
  storage?: FeatureStorage; // S4: where the features' saved state and stores live (server/datos.ts); none = memory only
  identitySign?: (text: string) => string; // I1: signs guest tokens; none = no identities (bots, bare tests)
  /** BP1: send-buffer cap per connection (bytes) above which its snapshot is skipped; default SNAPSHOT_BUFFER_MAX. */
  bufferMax?: number;
  /** BP1: how long (ms) a connection may stay over `bufferMax` before the host is asked to cut it (`lento`); default SNAPSHOT_STALL_MS. */
  atascoMs?: number;
  /** BP1: this connection never drained for `atascoMs`: close it (the host closes its socket with CIERRE_LENTO; its close removes the avatar). None = it is only skipped. */
  lento?: (entity: number) => void;
  reloj?: () => number;                    // t_9cb3f636: the clock the heartbeat is measured with (ms); default performance.now
  random?: () => number;                   // I1: randomness for new guest ids (the server passes crypto); default Math.random
  now?: () => number;                      // I1: the clock for token days; default Date.now
  puede?: (who: Who | null, accion: string, entity: number) => boolean; // H1: permissions for features (api.puede); none = nobody may
  /** H3b: a world pass came with the identity. Returns the person it names (the world checked it), or null = stay a guest
   * (the world has already told the person why). None = passes are ignored. */
  credencial?: (entity: number, pase: string, invitado: Who) => Who | null;
  /** ia-organizacion: a PASE that arrives AFTER identity, on the connection of an AI that entered with a pass (an organization's
   * AI lives only while its pass is valid; the bridge sends a fresh one before it ends). Returns null = renewed, or why not
   * (counted, logged, the connection kept until its own pass ends). None = a late PASE is refused as always. */
  renovarPase?: (entity: number, pase: string) => string | null;
  /** U1R: a person came back (a connection that said it is a reconnection, `connect`'s `reanuda`) and an older connection of the same identity is still here: the host
   * closes that older socket (code CIERRE_REEMPLAZO). The avatar leaves when that socket's close arrives (`disconnect`), not here. */
  reemplazar?: (entity: number) => void;
  activo?: (sha256: string, ext: string) => boolean; // H9: is /a/<sha256>.<ext> on this server (library or uploaded)? (api.activo)
  avatarPropio?: (sha256: string, ext: string) => string | null; // AVL2: may this uploaded file be a person's own avatar? null = yes, else why not (api.avatarPropio)
  medidas?: (sha256: string, ext: string) => { ancho: number; alto: number } | null; // U12: a picture's pixels (api.medidas)
  trazoPuntos?: (sha256: string) => number | null; // J18b: points in a stroke file (api.trazoPuntos)
  sinVoz?: boolean | (() => boolean); // U10: true = voice frames are not relayed; a function is asked at every frame (the world's /voz)
  oye?: (de: number, a: number) => boolean; // F1: may entity `a` hear entity `de`? Asked per listener and frame (a muted speaker, a personal block); none = yes
  /** M17: is this entity on stage (moderation's /escenario)? Asked per frame. Its voice goes to EVERY connected page with the
   * VOZ_ESCENARIO flag, whatever the distance. None = nobody is ever on stage. */
  escenario?: (entity: number) => boolean;
  aventura?: (carpeta: string) => { fichero: string; texto: string }[]; // J5: the adventure's text files (server/aventura.ts); none = no adventure
  // P4: AI inhabitants. `sign` checks agent tickets (a secret apart from the guests'); `nombre` = the name the world
  // declares for that inhabitant id (its habitante@1 file), null = this world has no such inhabitant. None = no agents.
  agentes?: { sign: (text: string) => string; nombre: (id: string) => string | null };
  /** ADR-080: outside agents (a2 tickets, Ed25519, listed in the world's aventura/agentes/). `verificar` gets the ticket
   * and the host the connection asked for (the WebSocket's Host header; none over loopback) and answers the agent's
   * id and the name the world gives it (without « · IA»), or null. It logs its own refusals (never the ticket). */
  externos?: { verificar: (ticket: string, anfitrion: string | undefined) => { id: string; nombre: string } | null };
  /** Where new avatars appear (metres; the world's entorno@1 `aparicion`); none = the house square of 40 m around the origin. */
  aparicion?: SpawnArea | null;
  /** The world's pace (entorno@1 `movimiento`): walking and running speed in m/s. None = the house's (1.5 and 4); the page's prediction is given the same numbers by the environment state. */
  movimiento?: { andar?: number; correr?: number } | null;
  /** N10: the world's receipts for digital goods (server/recibos.ts crearRecibos); none = features get "" and refusals. */
  recibos?: { emisor: string; firmar(d: BienFirmable): string; verificar(token: string): ReciboLeido };
  /** D-045 («suelo de la muerte»): the world's `sueloMinimo` (metres; entorno.json): under it you have fallen into the void
   * and the server puts you back on your last safe spot (the one it keeps every SEGURO_CADA ticks while you stand on a
   * floor at or over that height), or on `vuelta` (a fixed point; `siempre` = always there). None = no void: nobody is
   * ever moved on their own (the reference fingerprint stands). */
  suelo?: Suelo | null;
  /** H2 historia 5/8: who may fly by default — "nadie" (default, nothing written), "constructores" (puede(e,
   * "build-in-worlds")) or "todos". A feature can still grant it to one avatar (`concederVuelo`) whatever this says. */
  vuelo?: "nadie" | "constructores" | "todos";
  /** M6 h8: builds (or refreshes) the world's collision mesh from the shared state's `malla` things, off the sim
   * tick (fetching and parsing a .glb is not a 20 Hz operation), never twice at once. It gets only the entries whose
   * value says `colision: "malla"` (`entradasMalla`), and is called again only when those change (`huellaMalla`, D2)
   * — or, after a build that `faltaAlgo()` says could not read some .glb (or a build that threw), on the next change
   * of any kind, so a file that arrives later still gets in. Returns null when there is nothing to build (no `malla`
   * thing, or none readable). None = the world never gets a mesh (`sim.mesh` stays null, same as before M6: darts,
   * fishing and walking into a `malla` wall all answer as if there is nothing there). packages/server/src/colision-mundo.ts
   * builds the real one. */
  construirMalla?: ConstruirMalla;
  /** condiciones/c2: the gate of the world's conditions of entry (server/condiciones-puerta.ts builds it). With `activa`, a
   * connection that has not accepted the current norms is frozen where it arrived and its chat, voice and every feature
   * message (build, play) are ignored — see `puertaCerrada`. None, or `activa` false = the behaviour as before. */
  condiciones?: PuertaCondiciones;
  /** MIS-248: the world's book of events (`registrar`); none = features' `api.hecho` does nothing. */
  hecho?: (tipo: string, datos?: Record<string, unknown>) => void;
};
/** condiciones/c2: what the instance needs from the conditions' gate. The rules (which points, which versions) are the server's. */
export type PuertaCondiciones = {
  /** Is the gate on? Off = nothing is refused and nothing is sent by itself. */
  activa: boolean;
  /** May this person act? True when nothing is mandatory or they accepted the current version of every layer that has a mandatory norm. */
  abierta(who: Who): boolean;
  /** The message that tells a page where it stands; `conCapas` adds the whole text (the offer). `who` null = not identified yet. */
  estado(who: Who | null, conCapas: boolean): CondicionesMensaje;
  /** Keep what this person accepts (only current versions and known data points count) and say where they stand now. */
  aceptar(who: Who, a: Aceptacion): CondicionesMensaje;
};
/** condiciones/c2: refusals made by the gate (tests, /metrics later). */
export type PuertaStats = { entradas: number; funciones: number; voz: number; aceptaciones: number; malas: number; leyendoBytes: number; empujes: number };
/** M6 h8 / D2: the world's mesh builder (InstanceOptions.construirMalla). `faltaAlgo` (optional): did the last build
 * skip a `malla` thing because its file could not be read (yet)? Then any change retries, like before D2. */
export type ConstruirMalla = ((objetos: Iterable<[string, Record<string, unknown>]>) => Promise<Bvh | null>) & { faltaAlgo?: () => boolean };
/** D2: the shared-state entries the world's mesh is made of — every one whose value says `colision: "malla"`, in
 * state order (the builder's whole input: colision-mundo.ts reads nothing else). */
export function entradasMalla(estado: Iterable<[string, Record<string, unknown>]>): [string, Record<string, unknown>][] {
  const out: [string, Record<string, unknown>][] = [];
  for (const e of estado) if (e[1].colision === "malla") out.push(e);
  return out;
}
/** D2: a fingerprint of exactly what the mesh is built from (key and whole value of each `malla` entry, in order).
 * A counter ticking, a box moving or a chat line leaves it the same: no rebuild. A `malla` thing added, removed,
 * moved, turned, rescaled or given another model changes it. */
export function huellaMalla(entradas: readonly [string, Record<string, unknown>][]): string {
  let h = "";
  for (const [k, v] of entradas) h += `${k}\u0000${JSON.stringify(v)}\u0001`;
  return h;
}
export type Suelo = { minimo: number; vuelta?: { x: number; y: number; z: number; siempre?: boolean } | null };
/** B2: the phases of Instance.tick(), in order (Instance.fasesMs): inputs in, solid boxes rebuilt (only when a feature's
 * shared state changed), the simulation step, the safe-spot pass, the features (server/metrics.ts splits it by feature),
 * the snapshots out. */
export const FASES_TICK = ["entradas", "solidos", "simulacion", "seguro", "piezas", "instantaneas"] as const;
/** D-045: how often (ticks) the last safe spot is kept: 10 = every half second. */
export const SEGURO_CADA = 10;
/** D-045: a return the instance made (the feature `suelo` tells the page). `motivo`: caida = under the floor, pedido = asked. */
export type Vuelta = { entity: number; x: number; y: number; z: number; motivo: "caida" | "pedido" };

/** Inputs wait in a queue; the server applies exactly ONE per tick (none = that avatar does not advance: J2). */
export const MAX_QUEUE = 8;
/** H2 historia 5: at most this many orders (api.ordenar, D-045's own volverASeguro included) go into one step; the
 * rest wait their turn, in order, next tick (1,280 orders/s: 1,000 avatars frozen at once take 16 ticks, 0.8 s). */
export const ORDENES_TICK_MAX = 64;
/** M6 h12: a ray starts this high over the feet — between standing (BODY_HEIGHT 1.7 m) and a stooped look. */
const EYE_HEIGHT = fx(1.6);

type Conn = {
  entity: number; transport: Transport; viewer: Viewer;
  queue: { seq: number; mx: number; mz: number; buttons: number }[]; ack: number; dropped: number; bad: number;
  saltados: number;                // BP1: snapshots skipped for this connection because its socket did not drain
  cortada?: boolean;               // BP1: the host was already asked to cut it (once; its close takes a moment)
  atasco?: number;                 // BP1: the clock (ms) when its send buffer first went over the cap and stayed there; unset = it drains
  latido?: { visto: number; oculta: boolean }; // t_9cb3f636: set when the page sends its first heartbeat (an AI, a bot or an older page never does: it is never called gone for silence)
  who?: Who; // I1: set once the page shows (or asks for) its guest token
  reanuda?: boolean; // U1R: the page said this connection is the same person coming back after a drop
  invitado?: string; // H3b: the guest id behind a numinia.com person (the page's guest token still names it: uploads)
  pase?: string; // H3b: the world pass the page sent (PASE), held until its IDENTITY arrives, then handed to identificar and forgotten
  visible?: number[]; // J3: who its last snapshot carried (features ask with api.visible: names over heads)
  voz?: { desde: number; n: number }; // U10: voice frames this second (rate cap)
  /** dardos enlazados (net/enlace.ts): a «visita de enlace» — takes part in these features only, has no visible avatar, never moves, gets no snapshots/voice. */
  enlace?: readonly string[];
  vozUltima?: number; // M17: tick of its last accepted voice frame ("speaking now" = within the last 20 ticks)
  vozOidas?: { tick: number; considerados: Set<number>; elegidas: Set<number> }; // M17: which speakers this listener hears, recomputed at most every 10 ticks
  anfitrion?: string; // ADR-080: the host this connection asked for (an outside agent signs the world's name)
  leyendo?: true; // condiciones/c5: the others have been told this person is reading the norms (set once identified and still behind the gate; cleared on accepting or leaving)
  admitido?: true; // condiciones/c2: the gate let this connection through (it accepted, or it is an AI); a connection never goes back
  dentro?: true;   // funciones/f1: it was already inside when the world's gate was switched on: let through without accepting; the gate's answers about it say «open"
  acepta?: { desde: number; n: number }; // condiciones/c2: ACEPTAR messages this second (rate cap)
};

export class Instance {
  readonly sim: SimState;
  readonly opts: InstanceOptions;
  readonly conns: Conn[] = []; // array: join order is the deterministic order
  readonly features: ServerRuntime; // game features: outside the simulation, never in the fingerprint
  private readonly byEntity: (Conn | undefined)[];
  constructor(opts: InstanceOptions) {
    this.opts = opts; this.sim = createSim(opts.capacity, opts.seed);
    if (opts.movimiento) setMovimiento(this.sim, opts.movimiento.andar ?? null, opts.movimiento.correr ?? null);
    this.byEntity = new Array(opts.capacity);
    const tf = this.sim.tf;
    this.features = new ServerRuntime(opts.features ?? [], {
      players: () => this.players(),
      position: (e) => (this.sim.world.alive[e] && tf.has[e] ? { x: fxToFloat(tf.cols.x[e]), y: fxToFloat(tf.cols.y[e]), z: fxToFloat(tf.cols.z[e]) } : null),
      send: (e, bytes) => { const c = this.byEntity[e]; if (!c) return; if (c.enlace) { const f = this.features.funcionDe(bytes); if (f !== null && !c.enlace.includes(f)) return; } c.transport.send(bytes, true); }, // a visit hears only its own features
      tick: () => this.sim.tick,
      log: opts.log ?? (() => {}),
      sign: opts.sign,
      storage: opts.storage,
      who: (e) => this.byEntity[e]?.who ?? null,
      puede: (e, accion) => !!this.byEntity[e] && (opts.puede?.(this.byEntity[e]?.who ?? null, accion, e) ?? false),
      activo: opts.activo,
      avatarPropio: opts.avatarPropio,
      medidas: opts.medidas,
      trazoPuntos: opts.trazoPuntos,
      visible: (e) => this.byEntity[e]?.visible ?? [],
      aventura: opts.aventura,
      recibo: opts.recibos ? (d) => opts.recibos!.firmar(d) : undefined,
      emisor: opts.recibos ? () => opts.recibos!.emisor : undefined,
      verificarRecibo: opts.recibos ? (t) => { const l = opts.recibos!.verificar(t); return l.ok ? { ...l, nuestro: l.nuestro === true } : l; } : undefined,
      teletransportar: (e, cerca, o) => this.teletransportar(e, cerca, o),
      volverASeguro: (e) => this.volverASeguro(e, "pedido"),
      vueltas: () => this.vueltas.splice(0),
      rayo: (e, dir, max) => this.rayo(e, dir, max),
      ordenar: (e, orden) => this.ordenar(e, orden),
      leyendoNormas: (e) => this.leyendoNormas(e),
      hecho: opts.hecho,
      enSuelo: (e) => !!this.byEntity[e] && !!this.sim.world.alive[e] && onFloor(this.sim, e),
      sentado: (e) => !!this.byEntity[e] && !!this.sim.world.alive[e] && getMotionExtra(this.sim, e).modo === MODO_SENTADO,
      vozBurbujas: (v) => { this.burbujas = v; },
    });
    this.pantallasVivas = this.montarPantallas();
    this.seguro = new Int32Array(opts.capacity * 3); this.tieneSeguro = new Uint8Array(opts.capacity);
  }

  /** M18 trozo 3: the screens people share onto the world's video screens (pantallas.ts holds the rules; here only the world it asks about). */
  readonly pantallasVivas: Pantallas;
  private pantallasLista: { version: number; lista: PantallaMundo[] } = { version: -1, lista: [] };
  private montarPantallas(): Pantallas {
    const pos = (e: number) => (this.byEntity[e] && this.sim.world.alive[e] ? { x: fxToFloat(this.sim.tf.cols.x[e]), z: fxToFloat(this.sim.tf.cols.z[e]) } : null);
    const aqui = (e: number) => { const c = this.byEntity[e]; return c && !c.enlace && !this.cerrada(c) ? c : null; }; // a visit by link and a person behind the gate neither show nor see
    return new Pantallas({
      pantallas: () => {
        const v = this.features.stateVersion;
        if (this.pantallasLista.version !== v) this.pantallasLista = { version: v, lista: pantallasDelEstado(this.features.allState()) };
        return this.pantallasLista.lista;
      },
      posicion: pos,
      entidades: () => this.conns.map((c) => c.entity),
      puedeEmitir: (e) => aqui(e) !== null,
      puedeParar: (e) => { const c = this.byEntity[e]; return !!c && (this.opts.puede?.(c.who ?? null, "dirigir", e) === true || this.opts.puede?.(c.who ?? null, "mandar", e) === true); },
      puedeVer: (emisor, esp) => {
        if (!aqui(esp)) return false;
        const B = this.burbujas;
        if (B) { // the same privacy as the voice: a closed bubble keeps its screen in and the square out
          const bh = B.de(emisor), bo = B.de(esp);
          if (!(bh >= 0 && bh === bo) && (bh >= 0 || bo >= 0) && ((bh >= 0 && !B.abierta(bh)) || (bo >= 0 && !B.abierta(bo)))) return false;
        }
        return !this.opts.oye || this.opts.oye(emisor, esp); // a personal block hides the screen too
      },
      enviar: (e, bytes) => { this.byEntity[e]?.transport.send(bytes, bytes[1] !== PANTALLA_TRAMA_BAJADA); },
    });
  }

  // ---- D-045: the last safe spot of each avatar, the orders waiting for the next step, the returns made ----
  private readonly seguro: Int32Array; private readonly tieneSeguro: Uint8Array;
  private ordenes: number[] = []; // [entity, tipo, a, b, c, d] Q16.16, applied by the next step (recorded: part of the replay)
  private readonly pendiente = new Set<number>();
  private readonly vueltas: Vuelta[] = [];
  private avisado = false;
  /** H2 historia 5: avatars a feature has granted flight to, whatever entorno.json's `vuelo` says (forgotten on leave). */
  private readonly concedidosVuelo = new Set<number>();
  /** Keep where this avatar stands as its safe spot, if it stands on a floor at or over the world's minimum. */
  private guardarSeguro(e: number): void {
    const s = this.sim;
    if (!onFloor(s, e)) return;
    const y = s.tf.cols.y[e];
    const suelo = this.sueloEfectivo();
    if (suelo && y < fx(suelo.minimo)) return;
    this.seguro[e * 3] = s.tf.cols.x[e]; this.seguro[e * 3 + 1] = y; this.seguro[e * 3 + 2] = s.tf.cols.z[e]; this.tieneSeguro[e] = 1;
  }
  /** Where a return would put this avatar (Q16.16), or null: the world's fixed point when it says `siempre` or when no
   * safe spot is known yet; else the last safe spot. A point under the world's minimum is never used (no loop). */
  private destinoSeguro(e: number): { x: number; y: number; z: number } | null {
    const suelo = this.sueloEfectivo(), v = suelo?.vuelta, min = suelo ? fx(suelo.minimo) : -Infinity;
    const fijo = v && [v.x, v.y, v.z].every(Number.isFinite) && fx(v.y) >= min ? { x: fx(v.x), y: fx(v.y), z: fx(v.z) } : null;
    if (fijo && (v!.siempre || !this.tieneSeguro[e])) return fijo;
    if (this.tieneSeguro[e]) return { x: this.seguro[e * 3], y: this.seguro[e * 3 + 1], z: this.seguro[e * 3 + 2] };
    return fijo;
  }
  /** D-045: queue the order that puts a connected avatar back on its safe spot at the next step (recorded in the replay).
   * Returns false when it is gone, already on its way, or there is nowhere safe to go (said once in the log). */
  volverASeguro(entity: number, motivo: Vuelta["motivo"] = "pedido"): boolean {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity] || this.pendiente.has(entity)) return false;
    const d = this.destinoSeguro(entity);
    if (!d) { if (!this.avisado) { this.avisado = true; this.opts.log?.("[suelo] no hay sitio seguro al que volver (ni última posición ni «vuelta» en entorno.json)"); } return false; }
    this.ordenes.push(entity, ORDER_PONER, d.x, d.y, d.z, 0); this.pendiente.add(entity); this.marcarSalto(entity);
    this.vueltas.push({ entity, x: fxToFloat(d.x), y: fxToFloat(d.y), z: fxToFloat(d.z), motivo });
    return true;
  }

  /** H2 historia 5: may this avatar fly — the world's `vuelo` (none = "nadie") or a feature's grant (`concederVuelo`),
   * whichever says yes. "constructores" reuses STD-052's `build-in-worlds` permission (no new role). */
  puedeVolar(entity: number): boolean {
    if (this.concedidosVuelo.has(entity)) return true;
    const vuelo = this.opts.vuelo ?? "nadie";
    if (vuelo === "todos") return true;
    if (vuelo === "constructores") return this.opts.puede?.(this.byEntity[entity]?.who ?? null, "construir", entity) ?? false;
    return false;
  }
  /** H2 historia 5: a feature grants (or takes back) flight for one avatar, regardless of the world's `vuelo`
   * (a potion, a rank…). Forgotten when the avatar leaves. */
  concederVuelo(entity: number, concede = true): void {
    if (concede) this.concedidosVuelo.add(entity); else this.concedidosVuelo.delete(entity);
  }
  /** H2 historia 5: `api.ordenar` — make a connected avatar do something on purpose (QUIETO/EMPUJAR/SENTAR/VOLAR, or
   * PONER/the near spot of `teletransportar`). Queues for the next step (recorded, replayable); the queue itself is
   * capped per tick (ORDENES_TICK_MAX, the rest wait their turn). Returns false when the avatar is gone, a number is
   * out of range, or (`volar: true`) it has no permission (said once in the log); never throws. */
  ordenar(entity: number, orden: Orden): boolean {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity]) return false;
    if (("empujar" in orden || "quieto" in orden || "sentar" in orden) && this.leyendoNormas(entity)) { this.puertaStats.empujes++; return false; } // condiciones/c5: nobody pushes, freezes or seats someone still reading the norms
    const finite = (...ns: number[]) => ns.every((n) => Number.isFinite(n));
    if ("poner" in orden) {
      const { x, y, z } = orden.poner;
      if (!finite(x, y, z)) return false;
      this.ordenes.push(entity, ORDER_PONER, fx(x), fx(y), fx(z), 0); this.marcarSalto(entity);
      return true;
    }
    if ("cerca" in orden) {
      return this.teletransportar(entity, orden.cerca, { radios: orden.radios, rumbo: orden.rumbo, caida: orden.caida }) !== null;
    }
    if ("quieto" in orden) {
      if (!finite(orden.quieto) || orden.quieto <= 0) return false;
      const ticks = Math.min(QUIETO_MAX, Math.round(orden.quieto * 20)); // TICK_HZ
      this.ordenes.push(entity, ORDER_QUIETO, ticks, 0, 0, 0);
      return true;
    }
    if ("empujar" in orden) {
      const { vx, vy, vz } = orden.empujar;
      if (!finite(vx, vy, vz)) return false;
      this.ordenes.push(entity, ORDER_EMPUJAR, fx(vx), fx(vy), fx(vz), 0);
      return true;
    }
    if ("sentar" in orden) {
      const { x, y, z, rumbo = 0 } = orden.sentar;
      if (!finite(x, y, z, rumbo)) return false;
      this.ordenes.push(entity, ORDER_SENTAR, fx(x), fx(y), fx(z), Math.round(rumbo * 64) | 0);
      return true;
    }
    if ("volar" in orden) {
      if (orden.volar && !this.puedeVolar(entity)) {
        this.opts.log?.(`[ordenes] VOLAR rechazado (sin permiso): entidad ${entity}`);
        return false;
      }
      this.ordenes.push(entity, ORDER_VOLAR, orden.volar ? 1 : 0, 0, 0, 0);
      return true;
    }
    return false;
  }

  /** A client arrives over any transport: spawn its avatar (in the world's spawn area, if it has one), say welcome, listen. */
  connect(t: Transport, owner = this.conns.length, anfitrion?: string, enlace?: readonly string[], reanuda = false): number {
    this.sincronizarTerreno(); // N5: the nature's hills must be in the mesh before the first avatar stands on them
    const entity = spawnAvatar(this.sim, owner, this.opts.aparicion ?? this.aparicionTerreno());
    if (this.terreno) this.sim.tf.cols.y[entity] = groundHeight(this.sim.tf.cols.x[entity], this.sim.tf.cols.z[entity], this.sim, fx(this.terreno.hmax + 1)); // N5: appear ON the terrain
    const conn: Conn = { entity, transport: t, viewer: { entity, priority: new Float32Array(this.opts.capacity) }, queue: [], ack: 0, dropped: 0, bad: 0, saltados: 0, anfitrion, ...(reanuda ? { reanuda } : {}), ...(enlace?.length ? { enlace, visible: [] } : {}) };
    if (conn.enlace) this.ocultas.add(entity);
    t.onMessage((bytes) => {
      if (conn.latido) conn.latido.visto = this.reloj(); // anything it sends is a sign of life
      if (conn.enlace && (bytes[0] === MSG.INPUT || bytes[0] === MSG.VOICE || bytes[0] === MSG.PANTALLA)) { conn.bad++; return; } // a visit does not walk and does not talk aloud
      if (bytes[0] === MSG.INPUT && (bytes.length === 6 || bytes.length === 5)) { // 5 = from before J2 (no buttons)
        if (this.cerrada(conn)) { this.puertaStats.entradas++; return; } // condiciones/c2: frozen where it arrived until it accepts
        conn.queue.push(decodeInput(bytes));
        if (conn.queue.length > MAX_QUEUE) { conn.queue.shift(); conn.dropped++; this.entradasDescartadas++; } // faster-than-tick senders lose inputs (the total outlives the connection: /metrics)
      } else if (bytes[0] === MSG.LATIDO) { // t_9cb3f636: the page's heartbeat (and whether it is in a background tab)
        const l = decodeLatido(bytes);
        if (l) conn.latido = { visto: this.reloj(), oculta: l.oculta }; else conn.bad++;
      } else if (bytes[0] === MSG.PING && bytes.length === 5) {
        t.send(encodePong(decodeTime(bytes)), true);
      } else if (bytes[0] === MSG.FEATURE && this.features.active) {
        if (this.cerrada(conn)) { this.puertaStats.funciones++; return; } // condiciones/c2: chat, build, every game action: ignored (not «bad»)
        if (conn.enlace && !conn.enlace.includes(this.features.funcionDe(bytes) ?? "")) { conn.bad++; return; } // a visit may only play the game it came for
        if (!this.features.receive(entity, bytes)) conn.bad++;
      } else if (bytes[0] === MSG.IDENTITY && this.opts.identitySign) {
        const token = conn.who ? null : decodeIdentityRequest(bytes); // once per connection
        if (token === null) { conn.bad++; return; }
        const pase = conn.pase; conn.pase = undefined; // the pass (if the page sent one first) is used once, here
        this.identificar(entity, token, pase);
      } else if (bytes[0] === MSG.PASE && conn.who?.ia && this.opts.renovarPase) { // an AI renews its pass in mid-session
        const nuevo = decodePase(bytes), why = nuevo === null ? "mal formado" : this.opts.renovarPase(entity, nuevo);
        if (why !== null) { conn.bad++; this.opts.log?.(`[pase] renovación rechazada para ${conn.who.id}: ${why}`); }
      } else if (bytes[0] === MSG.PASE) { // H3b: before IDENTITY, once. Refused (counted, never thrown, connection kept) when late, repeated or malformed
        const pase = conn.who || conn.pase !== undefined ? null : decodePase(bytes);
        if (pase === null) conn.bad++;
        else if (this.opts.identitySign && this.opts.credencial) conn.pase = pase; // a world that takes no passes ignores it (the person enters as a guest)
      } else if (bytes[0] === MSG.VOICE) {
        if (this.cerrada(conn)) { this.puertaStats.voz++; return; } // condiciones/c2: nothing of its microphone is relayed
        const sinVoz = typeof this.opts.sinVoz === "function" ? this.opts.sinVoz() : this.opts.sinVoz;
        if (!sinVoz) this.relayVoice(conn, bytes);
      } else if (bytes[0] === MSG.PANTALLA) { // M18 trozo 3: a piece of the screen this person shows (or its start / stop); the rules are pantallas.ts
        if (this.cerrada(conn)) { this.puertaStats.voz++; return; } // condiciones/c2: behind the gate nothing of it is relayed
        if (!this.pantallasVivas.recibir(entity, bytes, this.sim.tick)) conn.bad++;
      } else if (bytes[0] === MSG.CONDICIONES && this.opts.condiciones) { // condiciones/c2: «send me the conditions» (one byte), asked at any time
        if (bytes.length !== 1) conn.bad++;
        else t.send(encodeCondiciones(this.estadoDe(conn, true)), true);
      } else if (bytes[0] === MSG.ACEPTAR && this.opts.condiciones) { // condiciones/c2: what this person accepts; needs to be identified (it is kept by who)
        const a = decodeAceptar(bytes), now = this.sim.tick, w = (conn.acepta ??= { desde: now, n: 0 });
        if (now - w.desde >= 20) { w.desde = now; w.n = 0; } // 20 ticks = 1 s: a store write each, so a cap
        if (!a || !conn.who || conn.who.ia || ++w.n > 5) { conn.bad++; this.puertaStats.malas++; return; }
        this.puertaStats.aceptaciones++;
        t.send(encodeCondiciones(this.opts.condiciones.aceptar(conn.who, a)), true);
        if (conn.leyendo && !this.cerrada(conn)) this.avisarLeyendo(conn, false); // condiciones/c5: the bubble bursts for everybody
      } else if (bytes[0] === MSG.REPORT) {
        const r = decodeReport(bytes);
        if (!r) conn.bad++; else this.opts.onReport?.(entity, r); // no listener (tests, bots): ignored
      } else conn.bad++; // unknown or malformed: counted, never thrown
    });
    this.conns.push(conn); this.playersView = null;
    this.byEntity[entity] = conn;
    this.tieneSeguro[entity] = 0; this.guardarSeguro(entity); // D-045: where you appear is safe (if it is over the world's minimum)
    const ref = this.opts.reference ?? { seed: 0, ticks: 0, n: 0, hash: 0 };
    t.send(encodeWelcome({ entity, tick: this.sim.tick, x: this.sim.tf.cols.x[entity], z: this.sim.tf.cols.z[entity], ref }), true);
    this.features.join(entity, conn.enlace); // catalog + shared state, only if this instance runs features
    if (this.opts.condiciones?.activa && !conn.enlace) this.enviarLectores(conn); // condiciones/c5: who is inside a bubble right now (usually nobody: then nothing is sent)
    return entity;
  }

  /** I1/P4/H3b: who a connection is, once. `token` = the guest token it kept ("" = none) or an agent ticket; `pase` = the
   * numinia.com world pass it brought, if any (H3b). With a pass the world's `credencial` may name the person (their
   * numinia.com id, name and roles) instead of the guest; the guest token is still answered, so the browser keeps it.
   * The wire carries it in PASE (net, type 12), sent before IDENTITY; the message handler above hands it over here. */
  identificar(entity: number, token: string, pase?: string): void {
    const conn = this.byEntity[entity];
    if (!conn || conn.who || !this.opts.identitySign) return;
    const sign = this.opts.identitySign, day = today(this.opts.now?.());
    if (token.startsWith("a1.")) { // P4: an AI inhabitant; its name comes from the world and always says « · IA»
      const ag = this.opts.agentes, id = ag ? verificarAgente(ag.sign, token, day) : null, nombre = id ? ag!.nombre(id) : null;
      if (!id || !nombre) { conn.bad++; this.opts.log?.(`[agentes] billete de agente rechazado (${id ? `«${id}» no es habitante de este mundo` : "firma o fecha"})`); return; }
      conn.who = agenteDe(id, nombre);
      conn.transport.send(encodeIdentity({ token, id: conn.who.id, nombre: conn.who.nombre }), true);
      this.features.identify(entity, conn.enlace);
      return;
    }
    if (token.startsWith("a2.")) { // ADR-080: an outside agent signs with its own key; the world lists the public one
      const r = this.opts.externos?.verificar(token, conn.anfitrion) ?? null;
      if (!r) { conn.bad++; if (!this.opts.externos) this.opts.log?.("[agentes] billete de agente de fuera rechazado (este servidor no tiene puerta para agentes)"); return; }
      conn.who = agenteDe(r.id, r.nombre);
      conn.transport.send(encodeIdentity({ token: "", id: conn.who.id, nombre: conn.who.nombre }), true); // the ticket is never echoed
      this.features.identify(entity, conn.enlace);
      return;
    }
    const ok = token ? verificar(sign, token, day) : null;
    const id = ok?.id ?? nuevoId(this.opts.random ?? Math.random);
    const invitado: Who = { id, nombre: nombreDe(id) };
    // a pass the world accepts replaces the guest (same person on two devices = one person); one it refuses leaves the guest
    const persona = pase !== undefined && this.opts.credencial ? this.opts.credencial(entity, pase, invitado) : null;
    if (persona && ok && persona.id !== id) this.features.adoptar(id, persona.id); // identidad/i1: what the guest had here is theirs now (once)
    conn.who = persona ?? invitado;
    if (persona) conn.invitado = id;
    const { acepto: _soloServidor, ...publico } = conn.who; // condiciones/w5: what the pass said about acceptances stays on the server
    conn.transport.send(encodeIdentity({ token: ok && !ok.renovar ? token : emitir(sign, id, day), ...publico }), true);
    this.features.identify(entity, conn.enlace);
    if (conn.reanuda) this.soltarAnteriores(conn); // U1R: the same person came back: the older connection of this identity (a ghost, if its socket has not noticed yet) is let go
    if (this.opts.condiciones?.activa) conn.transport.send(encodeCondiciones(this.opts.condiciones.estado(conn.who, true)), true); // condiciones/c2: the offer, by itself, once identified
    if (this.cerrada(conn) && !conn.enlace) this.avisarLeyendo(conn, true); // condiciones/c5: and everybody else sees them inside a bubble (no one if they accepted before)
  }

  /** U1R: ask the host to close every OTHER connection of the same identity as `conn` (people only: an AI's second connection is handled by its own ticket rules;
   * a visit by link has no avatar). Only a connection that SAID it is a reconnection gets here: two plain tabs of one browser still coexist, as ever. */
  private soltarAnteriores(conn: Conn): void {
    const id = conn.who?.id;
    if (!id || conn.who?.ia || conn.enlace) return;
    for (const c of [...this.conns]) { // a copy: a host that closes synchronously removes it from the list
      if (c === conn || c.enlace || !c.who || c.who.ia || c.who.id !== id) continue;
      this.opts.log?.(`[reconexión] ${id} volvió: se suelta su conexión anterior (entidad ${c.entity})`);
      this.opts.reemplazar?.(c.entity);
    }
  }

  /** condiciones/w4: the text of the conditions changed (a new version of the community's norms): offer it again, with its text, to everyone
   * still behind the gate (their bubble starts over with the new one). Who is already inside is told nothing. Gate off = nothing. */
  ofrecerCondiciones(): void {
    const p = this.opts.condiciones;
    if (!p?.activa) return;
    for (const c of this.conns) if (c.who && this.cerrada(c)) c.transport.send(encodeCondiciones(p.estado(c.who, true)), true);
  }
  /** funciones/f1: the gate's answer about this connection; one let in by the switch (`dentro`) is told «open» whatever it has accepted. */
  private estadoDe(conn: Conn, conCapas: boolean) {
    const e = this.opts.condiciones!.estado(conn.who ?? null, conCapas);
    return conn.dentro && !e.abierta ? { ...e, abierta: true } : e;
  }
  /** funciones/f1: the world's gate was just switched (the server already changed `condiciones.activa`). Off: whoever was reading the norms
   * is let in (their bubble goes for everybody) and each identified page is told the gate is open. On: everybody connected and identified
   * stays in without accepting (nobody already inside is put out; only who arrives afterwards is asked) and is told nothing. */
  puertaCambiada(activa: boolean): void {
    const p = this.opts.condiciones;
    if (!p) return;
    if (activa) { for (const c of this.conns) if (c.who && !c.admitido) { c.admitido = true; c.dentro = true; } return; }
    for (const c of this.conns) {
      if (c.leyendo) this.avisarLeyendo(c, false);
      if (c.who) c.transport.send(encodeCondiciones(p.estado(c.who, false)), true);
    }
  }
  /** condiciones/c2: is this entity held behind the gate? (see `cerrada`; uploads ask it too.) Not connected = false. */
  puertaCerrada(entity: number): boolean { const c = this.byEntity[entity]; return !!c && this.cerrada(c); }
  /** condiciones/c2: the gate. True while this connection has not been let through: the world's gate is on, it is not an AI
   * inhabitant/agent (they hold a signed ticket and have no bubble to click), and it has not accepted every mandatory norm of the
   * current version. Not identified yet = closed (the acceptance is kept by who). Off or no gate = always false, one comparison.
   * Once open a connection stays open (w4: even if the community publishes a newer text meanwhile; it applies to whoever arrives later). */
  private cerrada(conn: Conn): boolean {
    const p = this.opts.condiciones;
    if (!p?.activa || conn.admitido) return false;
    const w = conn.who;
    if (w && (w.ia || p.abierta(w))) { conn.admitido = true; return false; }
    return true;
  }
  /** condiciones/c5: tell everybody else that this person starts (`true`) or stops (`false`) reading the norms: ONE 4-byte message each way, only on
   * the change, so a world pays nothing per tick and a world whose gate is off sends nothing. The person already knows (the bubble is theirs). */
  private avisarLeyendo(conn: Conn, leyendo: boolean): void {
    if (leyendo === !!conn.leyendo) return;
    conn.leyendo = leyendo ? true : undefined;
    const b = encodeLeyendo([{ entidad: conn.entity, leyendo }])!;
    for (const c of this.conns) if (c !== conn && !c.enlace) { c.transport.send(b, true); this.puertaStats.leyendoBytes += b.length; }
  }
  /** condiciones/c5: the people inside a bubble now, to one who has just connected (in frames of LEYENDO_POR_MENSAJE). Nobody reading = nothing sent. */
  private enviarLectores(para: Conn): void {
    const l = this.conns.filter((c) => c.leyendo && c !== para).map((c) => ({ entidad: c.entity, leyendo: true }));
    for (let i = 0; i < l.length; i += LEYENDO_POR_MENSAJE) { const b = encodeLeyendo(l.slice(i, i + LEYENDO_POR_MENSAJE))!; para.transport.send(b, true); this.puertaStats.leyendoBytes += b.length; }
  }
  /** condiciones/c5: is this entity inside the bubble, reading the norms (the others were told so)? An exemption for everything that
   * would touch them while they cannot answer: nothing pushes or hits someone who is still reading. */
  leyendoNormas(entity: number): boolean { return !!this.byEntity[entity]?.leyendo; }
  /** Inputs thrown away because a player's queue was full (MAX_QUEUE), all connections since start. A total only: no player is named. */
  entradasDescartadas = 0;
  readonly puertaStats: PuertaStats = { entradas: 0, funciones: 0, voz: 0, aceptaciones: 0, malas: 0, leyendoBytes: 0, empujes: 0 };

  private reloj(): number { return this.opts.reloj ? this.opts.reloj() : performance.now(); }
  private ultimoBarrido = -1;

  /** BP1: snapshots not sent, in total since start, because the connection's socket was over the send-buffer cap. */
  snapshotsSaltados = 0;
  /** BP1: connections cut for never draining (the host closed them with CIERRE_LENTO). */
  cortadosLentos = 0;
  private porCortar: number[] = [];
  /** BP1: does this connection's socket hold more than the cap? Counts the skipped snapshot, starts (or ends) its stall clock, and
   * after `atascoMs` over the cap queues it to be cut. A transport that cannot say (`buffered` missing: bots, AIs over loopback) never stalls. */
  private atascada(c: Conn): boolean {
    const pendiente = c.transport.buffered?.() ?? 0;
    if (pendiente <= (this.opts.bufferMax ?? SNAPSHOT_BUFFER_MAX)) { c.atasco = undefined; return false; }
    c.saltados++; this.snapshotsSaltados++;
    const ahora = this.reloj();
    if (c.atasco === undefined) c.atasco = ahora;
    else if (!c.cortada && ahora - c.atasco >= (this.opts.atascoMs ?? SNAPSHOT_STALL_MS)) { c.cortada = true; this.porCortar.push(c.entity); }
    return true;
  }
  /** t_9cb3f636: call a few times a second. Whoever sent heartbeats and then said nothing for `silencio` ms (`oculta`: for a page that
   * said it is in a background tab) is gone: its connection is dropped here (its avatar leaves) and its entity is returned so the
   * server can close the socket. If THIS call comes much later than the 250 ms it is made at (the server itself stalled) nobody is judged: the
   * messages that were waiting have not been read yet, and silence is ours, not theirs. */
  expirarSilencio(silencio = SILENCIO_MS, oculta = SILENCIO_OCULTA_MS): number[] {
    const ahora = this.reloj(), antes = this.ultimoBarrido;
    this.ultimoBarrido = ahora;
    if (antes >= 0 && ahora - antes > 1000) { for (const c of this.conns) if (c.latido) c.latido.visto = ahora; return []; }
    const idos = this.conns.filter((c) => c.latido && ahora - c.latido.visto > (c.latido.oculta ? oculta : silencio)).map((c) => c.entity);
    for (const e of idos) { this.opts.log?.(`[red] ${e}: sin latido, se da por caída`); this.disconnect(e); }
    return idos;
  }

  /** t_9cb3f636: avatars put somewhere on purpose lately (entity → server tick), so their snapshots carry the mark. */
  private saltos = new Map<number, number>();
  private marcarSalto(entity: number): void { this.saltos.set(entity, this.sim.tick); }
  /** The marks still worth sending (the last SALTO_TICKS ticks; snapshots are unreliable, so a mark rides in a few), without the
   * ones of the viewer itself (its own page reconciles). */
  private saltosRecientes(): { id: number; tick: number }[] {
    const t = this.sim.tick, out: { id: number; tick: number }[] = [];
    for (const [id, at] of this.saltos) { if (t - at > SALTO_TICKS) this.saltos.delete(id); else out.push({ id, tick: at }); }
    return out;
  }

  disconnect(entity: number): void {
    const i = this.conns.findIndex((c) => c.entity === entity);
    if (i < 0) return;
    if (this.conns[i].leyendo) this.avisarLeyendo(this.conns[i], false); // condiciones/c5: its bubble goes (the entity number may be someone else's next)
    const enlace = this.conns[i].enlace;
    this.conns.splice(i, 1); this.playersView = null; this.ocultas.delete(entity);
    this.byEntity[entity] = undefined; this.saltos.delete(entity);
    this.pantallasVivas.salir(entity); // its share ends (and every viewer is told) while it still has a position
    this.features.leave(entity, enlace); // still has a position here; no longer among the players
    this.sim.world.despawn(entity);
    this.tieneSeguro[entity] = 0; this.pendiente.delete(entity);
  }

  /** Convenience for headless runs: a loopback pair whose client end is returned. */
  join(owner: number, anfitrion?: string, enlace?: readonly string[]): Transport & { flush(): void } {
    const [server, client] = loopbackPair();
    this.connect(server, owner, anfitrion, enlace);
    return client;
  }

  /** B2: what each phase of the LAST tick cost, in ms (wall clock), in the order of FASES_TICK. The server copies it into
   * its windows right after tick() (server/metrics.ts); nothing here keeps history and nothing here touches the sim. */
  readonly fasesMs = new Float64Array(FASES_TICK.length);

  tick(): void {
    const f = this.fasesMs;
    let a = performance.now(), b = a;
    for (const c of this.conns) c.transport.flush?.();
    // only avatars whose input arrived advance this tick (gravity too): one input = one step of the owner's clock,
    // so the owner's prediction stays exact when an input comes late (J2)
    const inputs = new Int32Array(this.conns.length * INPUT_STRIDE);
    let n = 0;
    for (const c of this.conns) {
      const m = c.queue.shift();
      if (!m) continue;
      const o = n++ * INPUT_STRIDE;
      inputs[o] = c.entity; inputs[o + 1] = m.mx; inputs[o + 2] = m.mz; inputs[o + 3] = m.buttons; c.ack = m.seq;
    }
    b = performance.now(); f[0] = b - a; a = b; // entradas
    if (this.features.solidsVersion !== this.solidsVersion) { this.solidsVersion = this.features.solidsVersion; setSolids(this.sim, solidsFrom(this.features.allState())); this.solidosRehechos++; this.solidosTotales = contarSolidos(this.features.allState()); } // U10, E6: only when a solid changed (SOL1: and then the solids are counted, so the ones beyond SOLIDS_MAX can be told)
    this.sincronizarTerreno(); // N5: the seeded terrain joins the collision mesh (only when «naturaleza:mundo» changed)
    if (this.opts.construirMalla && !this.mallaBuilding && this.features.stateVersion !== this.mallaVersion) this.quizaMalla(); // M6 h8, D2: only if a malla entry changed
    b = performance.now(); f[1] = b - a; a = b; // solidos
    // H2 historia 5: at most ORDENES_TICK_MAX orders go into this step; the rest stay queued, in order, for the next one.
    const capInts = ORDENES_TICK_MAX * ORDER_STRIDE;
    const take = this.ordenes.slice(0, capInts); this.ordenes = this.ordenes.slice(capInts);
    const ordenes = take.length ? Int32Array.from(take) : undefined; this.pendiente.clear();
    if (ordenes) this.opts.log?.(`[suelo] tick ${this.sim.tick}: ${ordenes.length / ORDER_STRIDE} orden(es) aplicada(s)${this.ordenes.length ? `, ${this.ordenes.length / ORDER_STRIDE} esperando` : ""}`);
    step(this.sim, inputs.subarray(0, n * INPUT_STRIDE), ordenes); // authority (D-045/H2: orders first, recorded with the inputs)
    b = performance.now(); f[2] = b - a; a = b; // simulacion
    if (this.sim.tick % SEGURO_CADA === 0) { // D-045: every half second, keep the safe spot; under the floor, order the return
      const s = this.sim, suelo = this.sueloEfectivo(), min = suelo ? fx(suelo.minimo) : null;
      for (const c of this.conns) {
        if (min !== null && s.tf.cols.y[c.entity] < min) this.volverASeguro(c.entity, "caida");
        else this.guardarSeguro(c.entity);
      }
    }
    b = performance.now(); f[3] = b - a; a = b; // seguro
    this.features.tick();   // game features: queued intents, then their tick hooks (no effect on the sim)
    this.pantallasVivas.tick(this.sim.tick); // M18 trozo 3: who is within reach of a shared screen (nothing to do when nobody shares)
    b = performance.now(); f[4] = b - a; a = b; // piezas
    if (this.sim.tick % this.opts.snapshotEvery === 0) { // 20 Hz sim, 10 Hz snapshots by default
      const grid = buildGrid(this.sim), q = cuantizar(this.sim); // E1: every avatar quantized once, not once per viewer
      const saltos = this.saltosRecientes(); // t_9cb3f636: usually empty: the snapshot then has no tail at all
      for (const c of this.conns) {
        if (c.enlace) continue; // a visit walks nowhere and sees nobody: no snapshot (its page never asks for one)
        let visible = selectVisible(this.sim, grid, c.viewer, this.opts.k);
        if (this.ocultas.size) visible = visible.filter((id) => !this.ocultas.has(id)); // the visits are nobody's neighbours
        c.visible = visible;
        if (this.atascada(c)) continue; // BP1: its socket does not drain: skip this snapshot (the next one will be the newer)
        c.transport.send(encodeSnapshot(this.sim, c.entity, c.ack, visible, q, saltos.length ? saltos.filter((j) => j.id !== c.entity && visible.includes(j.id)) : undefined), false);
      }
      // BP1: asked after the loop: the host's close may remove the connection from `conns`
      for (const e of this.porCortar.splice(0)) { this.cortadosLentos++; this.opts.log?.(`[red] ${e}: su conexión no vacía el buffer de envío, se corta`); this.opts.lento?.(e); }
    }
    f[5] = performance.now() - a; // instantaneas
  }

  /** N16: move a connected avatar on purpose (a feature asked: «ir con», a photo's place) to the first free spot near
   * `cerca` (metres; `radios` rings, heading `rumbo` 0-7, at most `caida` m under `cerca.y`: sim `sitioLibre`), standing
   * still on its floor. Returns where it stands (metres) or null (gone, or no free spot: nothing moved). The owner's page
   * gets its new body in the next snapshot and replays its pending inputs from there (client reconcile). Outside `step`
   * and the reference recording: the fingerprint never sees it. */
  teletransportar(entity: number, cerca: { x: number; y: number; z: number }, o: { radios?: readonly number[]; rumbo?: number; caida?: number } = {}): { x: number; y: number; z: number } | null {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity]) return null;
    if (![cerca.x, cerca.y, cerca.z].every(Number.isFinite)) return null;
    const p = sitioLibre(s, fx(cerca.x), fx(cerca.y), fx(cerca.z), o.radios ?? [0], o.rumbo ?? 0, o.caida ?? 1);
    if (!p) return null;
    s.tf.cols.x[entity] = p.x; s.tf.cols.y[entity] = p.y; s.tf.cols.z[entity] = p.z;
    s.mo.cols.vy[entity] = 0; s.mo.cols.air[entity] = 0; s.mo.cols.buf[entity] = 0;
    this.marcarSalto(entity);
    return { x: fxToFloat(p.x), y: fxToFloat(p.y), z: fxToFloat(p.z) };
  }

  /** I1: the guest behind a connected entity (null for bots and before the page showed its token). */
  who(entity: number): Who | null { return this.byEntity[entity]?.who ?? null; }

  /** M6 h12: a ray from this player's eyes (EYE_HEIGHT_M over its feet) in direction `dir`, against the world's
   * collision mesh (`sim.mesh`, set by M6's server wiring; none yet = always null — darts and fishing get a clean
   * "nothing there" until a world has a `malla` thing). `dir` need not be unit length; a zero vector is a miss. */
  rayo(entity: number, dir: { x: number; y: number; z: number }, max: number): RayHit | null {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity] || !s.mesh) return null;
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (!(len > 0) || !(max > 0)) return null;
    const ox = s.tf.cols.x[entity], oy = s.tf.cols.y[entity] + EYE_HEIGHT, oz = s.tf.cols.z[entity];
    const dx = fx(dir.x / len), dy = fx(dir.y / len), dz = fx(dir.z / len);
    const hit = rayBvh(s.mesh, ox, oy, oz, dx, dy, dz, fx(max));
    if (!hit) return null;
    return { x: fxToFloat(hit.x), y: fxToFloat(hit.y), z: fxToFloat(hit.z), nx: fxToFloat(hit.nx), ny: fxToFloat(hit.ny), nz: fxToFloat(hit.nz), distancia: fxToFloat(hit.t) };
  }

  private solidsVersion = -1;
  // ---- N5: the seeded terrain of naturaleza.json is part of the world's collision mesh (same `sim.mesh` the GLB mesh uses) ----
  private terreno: TerrenoMalla | null = null;
  private terrenoVersion = -1;
  /** The world has no ground (entorno `suelo: "ninguno"`): the mesh has no flat floor under it, like a terrain, and the void is 100 m down unless the world says. */
  private sinSuelo = false;
  /** The flat floor is a disc of this radius (m; entorno `suelo.forma: "disco"`, 0 = endless): past it people fall and come back at the spawn point. */
  private disco = 0;
  private mallaGlb: Bvh | null = null;
  /** N5: follows the shared state's «naturaleza:mundo»: builds the terrain mesh from `alturaEn` (a few ms, once per change of the
   * world's numbers, never inside `step`) and merges it with the GLB mesh. A world without naturaleza.json never gets here:
   * one comparison per state change, `sim.mesh` untouched, the flat-ground path (and the reference fingerprint) as before. */
  private sincronizarTerreno(): void {
    const v = this.features.stateVersion;
    if (v === this.terrenoVersion) return;
    this.terrenoVersion = v;
    const sin = sinSueloDelEstado(this.features.allState()), cambioSuelo = sin !== this.sinSuelo; // entorno `suelo: "ninguno"`: no flat floor
    this.sinSuelo = sin;
    const radio = discoDelEstado(this.features.allState());
    if (radio !== this.disco) { this.disco = radio; setDisco(this.sim, radio); }
    const m = terrenoDelEstado(this.features.allState());
    const clave = m ? claveTerreno(m) : null;
    if (clave === (this.terreno?.clave ?? null)) { if (cambioSuelo) this.aplicarMalla(); return; }
    this.terreno = m ? terrenoMalla(m) : null;
    this.aplicarMalla();
    this.asentarAvatares();
    if (this.terreno) this.opts.log?.(`naturaleza: colisión del terreno lista (${this.terreno.triangulos} triángulos, celdas de ${m!.tamano / this.terreno.celdas} m, alturas ${this.terreno.hmin.toFixed(1)} a ${this.terreno.hmax.toFixed(1)} m)`);
  }
  /** B4: the ground changed under the people already here (the nature off, the base on…): whoever is now UNDER it is put on it, or they would fall
   * forever. Whoever is above is left alone (falls by itself). Done with `ORDER_PONER`, like D-045's return: queued for the next step, recorded in the
   * replay with the inputs, so the fingerprint stays deterministic (the order is a function of the mesh and the positions at that tick). */
  private asentarAvatares(): void {
    const s = this.sim, ref = fx((this.terreno?.hmax ?? 1) + 1);
    for (const e of this.players()) {
      if (!s.world.alive[e] || !s.tf.has[e]) continue;
      const x = s.tf.cols.x[e], z = s.tf.cols.z[e], h = groundHeight(x, z, s, ref);
      if (s.tf.cols.y[e] >= h) continue;
      this.ordenes.push(e, ORDER_PONER, x, h, z, 0);
      this.pendiente.add(e); this.marcarSalto(e);
    }
  }
  /** The GLB mesh and the terrain are ONE tree for the sim; with a terrain there is no flat floor under it (`piso`). */
  private aplicarMalla(): void {
    setMesh(this.sim, combinarMallas(this.mallaGlb, this.terreno?.bvh ?? null), this.terreno || this.sinSuelo ? PISO_SIN_SUELO : 0);
  }
  /** D-045: the world's void, or (naturaleza on, world gives none) a little under the lowest ground, so a fall off the map comes back. */
  private sueloEfectivo(): Suelo | null {
    const base = this.opts.suelo ?? (this.terreno ? { minimo: sueloMinimoTerreno(this.terreno.hmin), vuelta: null } : this.sinSuelo ? { minimo: SUELO_MINIMO_SIN_SUELO, vuelta: null } : null);
    if (!this.disco) return base;
    // a disc world: under the world's `sueloMinimo` (default −50 m) whoever fell off the edge comes back at the spawn point (the centre of
    // `aparicion`, or of the house square), always there; the world's own `vuelta` wins
    const a = this.opts.aparicion ?? this.aparicionTerreno();
    return { minimo: base?.minimo ?? SUELO_MINIMO_DISCO, vuelta: base?.vuelta ?? { x: a?.x ?? 0, y: 0, z: a?.z ?? 0, siempre: true } };
  }
  /** N5: with naturaleza on and no `aparicion` in the world, people appear inside the flat plaza (its disc, 60 % of the radius so the square's corners stay in). */
  private aparicionTerreno(): SpawnArea | null {
    return this.terreno ? { x: 0, z: 0, radio: this.terreno.mundo.base ? 3 : this.terreno.mundo.plaza * 0.6 } : null; // H2: the espacio base is born at spawnBase() (0, 0), a few metres around it
  }
  /** E6: times the solid boxes were redone (bench / tests). */
  solidosRehechos = 0;
  /** SOL1: solid things in the shared state at the last rebuild, counted whether or not the simulation honours them. */
  solidosTotales = 0;
  /** SOL1: how many of them are beyond SOLIDS_MAX (the simulation does not see them: people walk through). 0 = all count. */
  get solidosPerdidos(): number { return Math.max(0, this.solidosTotales - SOLIDS_MAX); }
  /** E6: the connected entities in join order, one frozen array shared by every reader until someone joins or
   * leaves (then a new one replaces it: whoever is walking the old one keeps a whole, unchanged list). */
  private playersView: readonly number[] | null = null;
  players(): readonly number[] { return this.playersView ??= Object.freeze(this.conns.map((c) => c.entity)); }
  /** dardos enlazados: the entities of the «visitas de enlace» (net/enlace.ts): they are in the sim (a number, a spot for the features) but nobody sees them. */
  private readonly ocultas = new Set<number>();
  /** The connected entities that are a visit of a link and not a person walking the world (tests, /status). */
  visitasDeEnlace(): number[] { return [...this.ocultas]; }
  private mallaVersion = -1;
  private mallaBuilding = false;
  /** D2: `huellaMalla` of the last build started (null = none yet: the first change always builds, as before). */
  private mallaHuella: string | null = null;
  /** D2: the last build could not read some file, or threw: the next change of any kind builds again. */
  private mallaReintentar = false;
  /** Rebuilds a mesh started (bench / tests: how often the world's mesh is redone). */
  mallasConstruidas = 0;
  /** M6 h8 + D2: the state moved on since the last look. Rebuild the mesh only if what it is made of changed
   * (`huellaMalla`) or the last build left something out; otherwise just remember this version. */
  private quizaMalla(): void {
    this.mallaVersion = this.features.stateVersion;
    const entradas = entradasMalla(this.features.allState()), huella = huellaMalla(entradas);
    if (huella === this.mallaHuella && !this.mallaReintentar) return;
    this.mallaHuella = huella; this.mallaReintentar = false;
    this.reconstruirMalla(entradas);
  }
  /** M6 h8: rebuilds the world's collision mesh off the tick (async: fetching and parsing .glb files is not a 20 Hz
   * job). Captures the state version before starting; if the state moved on again while building, the next tick's
   * check (`stateVersion !== mallaVersion`) sees it and looks again — never two builds in flight at once. Not part
   * of the fingerprint: `setMesh` is the same no-op-on-replay side door `setSolids` already uses for U10's boxes. */
  private reconstruirMalla(entradas: [string, Record<string, unknown>][]): void {
    const construir = this.opts.construirMalla!;
    this.mallaBuilding = true; this.mallasConstruidas++;
    construir(entradas)
      .then((mesh) => { this.mallaGlb = mesh; this.aplicarMalla(); if (construir.faltaAlgo?.()) this.mallaReintentar = true; }) // N5: GLB mesh + terrain = one tree
      .catch((e) => { this.mallaReintentar = true; this.opts.log?.(`[malla] no se pudo construir la malla del mundo: ${String((e as Error)?.message ?? e)}`); })
      .finally(() => { this.mallaBuilding = false; });
  }
  /** U10: who hears a voice frame — players that have the speaker in their area of interest and within VOZ_RADIO_M.
   * Never everyone, never stored, never decoded. Over VOZ_TRAMAS_S frames a second the rest are dropped.
   * M17 trozo 1: a listener hears at most VOZ_TOPE voices at once — the nearest speakers that spoke in the last second
   * (`elegirVoces`, pure, in net/voz.ts). The chosen set is cached per listener and recomputed when a speaker it has not
   * considered starts, or every 10 ticks (half a second): cost O(listeners × speakers), small, never per frame.
   * Stage (`escenario`): the DOCUMENTED EXCEPTION to AGENTS rule 4 («never broadcast to everyone»). A speaker whom
   * moderation put on stage (/escenario, roles-mundo.ts) is heard by every connected page, whatever its area of interest
   * or distance, with the VOZ_ESCENARIO flag so the page plays it unpanned: one or two voices for all — the same fan-out
   * as the zone chat, only for whoever moderation chose, never for the crowd. Stage voices do not count against the cap. */
  readonly vozStats = { recibidas: 0, enviadas: 0, descartadas: 0, burbuja: 0, escenario: 0 };
  /** burbujas: which bubble each person is in, kept up to date by the feature once per tick (none = the world has no bubbles). */
  private burbujas: VozBurbujas | null = null;
  private relayVoice(from: Conn, bytes: Uint8Array): void {
    const v = leerVozSubida(bytes);
    if (!v) { from.bad++; return; }
    const now = this.sim.tick, w = (from.voz ??= { desde: now, n: 0 });
    if (now - w.desde >= 20) { w.desde = now; w.n = 0; } // 20 ticks = 1 s
    if (++w.n > VOZ_TRAMAS_S) { this.vozStats.descartadas++; return; }
    this.vozStats.recibidas++;
    from.vozUltima = now;
    const e = from.entity;
    if (this.opts.escenario?.(e)) { // stage: everyone connected, unpanned (see above)
      const out = codificarVozBajada(bytes, e, true);
      for (const c of this.conns) { if (c === from) continue; c.transport.send(out, false); this.vozStats.enviadas++; }
      this.vozStats.escenario++;
      return;
    }
    const X = this.sim.tf.cols.x, Z = this.sim.tf.cols.z, r2 = (VOZ_RADIO_M * FX_ONE) ** 2;
    const B = this.burbujas, bh = B ? B.de(e) : -1; // the speaker's bubble, once per frame; the listener's is one lookup each (the table is worked out per tick)
    let out: Uint8Array | null = null;
    for (const c of this.conns) {
      if (c === from) continue;
      let cerca = false; // inside the SAME bubble: heard whatever the distance or the area of interest (the bubble is the room)
      if (B) {
        const bo = B.de(c.entity);
        if (bh >= 0 && bh === bo) cerca = true;
        else if ((bh >= 0 || bo >= 0) && ((bh >= 0 && !B.abierta(bh)) || (bo >= 0 && !B.abierta(bo)))) { this.vozStats.burbuja++; continue; } // private: the game does not leave the bubble and the square does not enter it
      }
      if (!cerca) {
        if (!c.visible?.includes(e)) continue;
        const dx = X[c.entity] - X[e], dz = Z[c.entity] - Z[e];
        if (dx * dx + dz * dz > r2) continue;
      }
      if (this.opts.oye && !this.opts.oye(e, c.entity)) continue; // F1: silenced by the world's roles, or blocked by this listener
      if (!this.elegida(c, e, now)) continue;
      out ??= codificarVozBajada(bytes, e);
      c.transport.send(out, false); this.vozStats.enviadas++;
    }
  }
  /** M17: does listener `c` hear speaker `e` now? Among the VOZ_TOPE nearest of those speaking in the last second. */
  private elegida(c: Conn, e: number, now: number): boolean {
    let o = c.vozOidas;
    if (!o || now - o.tick >= 10 || !o.considerados.has(e)) {
      const X = this.sim.tf.cols.x, Z = this.sim.tf.cols.z, visible = c.visible ?? [];
      const hablantes: { id: number; x: number; z: number; escenario: boolean; visible: boolean; sala?: boolean }[] = [];
      const B = this.burbujas, bo = B ? B.de(c.entity) : -1;
      for (const h of this.conns) {
        if (h === c || h.vozUltima === undefined || now - h.vozUltima >= 20) continue;
        if (this.opts.oye && !this.opts.oye(h.entity, c.entity)) continue; // a silenced or blocked voice takes no slot of the cap
        const mismaBurbuja = B !== null && bo >= 0 && B.de(h.entity) === bo; // the bubble is the room: heard whatever the distance
        hablantes.push({ id: h.entity, x: fxToFloat(X[h.entity]), z: fxToFloat(Z[h.entity]), escenario: this.opts.escenario?.(h.entity) ?? false, visible: mismaBurbuja || visible.includes(h.entity), sala: mismaBurbuja });
      }
      const oyente = { x: fxToFloat(X[c.entity]), z: fxToFloat(Z[c.entity]) };
      o = c.vozOidas = { tick: now, considerados: new Set(hablantes.map((h) => h.id)), elegidas: new Set(elegirVoces(oyente, hablantes, VOZ_TOPE, VOZ_RADIO_M)) };
    }
    return o.elegidas.has(e);
  }
  hash(): number { return stateHash(this.sim); }
  sentBytes(): number { return this.conns.reduce((n, c) => n + c.transport.sentBytes, 0); }
}

/** A headless bot: speaks the real protocol over any transport, wanders with its own seeded RNG
 * and drifts back towards the centre of the plaza when it strays beyond ~20 m. J2: it runs on some
 * stretches (one in four) and hops now and then (about every 8 s), so the plaza shows both. */
export class Bot {
  readonly t: Transport;
  readonly rng: Uint32Array;
  entity = -1; seq = 0; mx = 0; mz = 0; run = false; seen = 0; lastTick = 0; x = 0; z = 0;
  constructor(t: Transport, seed: number) {
    this.t = t; this.rng = new Uint32Array([seed >>> 0]);
    t.onMessage((bytes) => {
      if (bytes[0] === MSG.WELCOME) { const w = decodeWelcome(bytes); this.entity = w.entity; this.x = w.x; this.z = w.z; }
      else if (bytes[0] === MSG.SNAPSHOT) { const s = decodeSnapshot(bytes); if (s) { this.seen = s.others.length; this.lastTick = s.tick; this.x = s.self.x; this.z = s.self.z; } }
    });
  }
  think(): void {
    this.t.flush?.();
    if (rngNext(this.rng) % 20 === 0) { // change direction about once a second
      this.mx = (rngNext(this.rng) % 255) - 127;
      this.mz = (rngNext(this.rng) % 255) - 127;
      this.run = rngNext(this.rng) % 4 === 0;
      const far = 20 * 65536;              // 20 m in Q16.16
      if (this.x > far) this.mx = -Math.abs(this.mx); else if (this.x < -far) this.mx = Math.abs(this.mx);
      if (this.z > far) this.mz = -Math.abs(this.mz); else if (this.z < -far) this.mz = Math.abs(this.mz);
    }
    const hop = rngNext(this.rng) % 160 === 0;
    this.seq = (this.seq + 1) & 0xffff;
    this.t.send(encodeInput(this.seq, this.mx, this.mz, (hop ? BTN_JUMP : 0) | (this.run ? BTN_RUN : 0)), false);
  }
}
