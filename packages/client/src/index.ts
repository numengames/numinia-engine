// client: the browser-side netcode. No DOM and no renderer here, so it runs (and is tested) in Node.
// Own avatar: predicted with the SAME sim step the server runs, reconciled exactly on each snapshot.
// Others: drawn slightly in the past, interpolated between snapshots.
import { fxToFloat } from "../../core/src/index.ts";
import { createSim, setMovimiento, spawnAvatar, step, getBody, setBody, sameBody, groundHeight, setSolids, solidsFrom, setMesh, combinarMallas, barridoMalla, PISO_SIN_SUELO, sinSueloDelEstado, pideTerrenoElEstado, discoDelEstado, setDisco, TICK_HZ } from "../../sim/src/index.ts";
import type { TerrenoMalla } from "../../sim/src/terreno-malla.ts";
import { crearSueloTerreno } from "./suelo-terreno.ts";
import type { ConstruirMallaCliente } from "./malla-glb.ts"; // type only: the .glb reader (and its decoder) is the PAGE's chunk, never the AI bridge's
import type { Bvh } from "../../sim/src/index.ts";
import type { Body, SimState } from "../../sim/src/index.ts";
import { MSG, decodeSnapshot, decodeWelcome, decodeTime, encodeInput, encodePing, encodeLatido, encodeReport, encodeIdentityRequest, encodePase, decodeIdentity, decodeCondiciones, decodeLeyendo, encodePedirCondiciones, encodeAceptar, seqNewer, codificarVozSubida, leerVozBajada, leerPantallaEstado, leerPantallaTramaBajada, leerPantallaPideClave, codificarPantallaEmpezar, codificarPantallaParar, trocearPantalla } from "../../net/src/index.ts";
import { formatoDistinto } from "./formato-distinto.ts";
import type { FormatoDistinto } from "./formato-distinto.ts";
import type { CondicionesMensaje, PantallaEstado, PantallaTrama, Transport, Welcome } from "../../net/src/index.ts";
import { ClientRuntime } from "../../feature/src/index.ts";
import type { ClientPart, ViewHooks } from "../../feature/src/index.ts";

export const INTERP_TICKS = 3;   // draw others 150 ms in the past (1.5 snapshot intervals at 10 Hz)
export const FORGET_TICKS = 40;  // drop a remote not heard of for 2 s
const MAX_SAMPLES = 16;

type Sample = { tick: number; x: number; y: number; z: number };

/** Port the instance server listens on when you run it locally (npm run server). */
export const DEV_SERVER_PORT = 8790;

/**
 * Where the page finds its instance server, given where the page was loaded from.
 * - `?server=ws://…` in the page address always wins.
 * - A built page (`mismoOrigen`: vite's production build, served by Caddy or by the engine itself) → the same origin,
 *   path `/ws` — also on localhost (a world in a container or from arrancar.sh, on any port).
 * - The dev page on this machine (localhost, 127.x, ::1) → `ws://<host>:8790` (the dev server, no proxy).
 * - Anywhere else → the same origin, path `/ws` (`wss://` when the page is https). This is how a
 *   deployed server works: Caddy serves the page and passes `/ws` to the instance (deploy/).
 */
export function serverUrl(loc: { protocol: string; hostname: string; host: string; search: string }, mismoOrigen = false): string {
  const forced = new URLSearchParams(loc.search).get("server");
  if (forced) return forced;
  const h = loc.hostname;
  if (!mismoOrigen && (h === "localhost" || h === "::1" || h === "[::1]" || h.startsWith("127."))) return `ws://${h}:${DEV_SERVER_PORT}`;
  return `${loc.protocol === "https:" ? "wss" : "ws"}://${loc.host}/ws`;
}

/** I1: where the page keeps its guest token between visits (the browser passes localStorage; tests a variable). */
export type GuestKeeper = { load(): string | null; save(token: string): void };

/** H3b: the world pass from the address (`#pass=<token>`), taken out of it. Returns the token (or null: none, or not shaped like a pass)
 * and always removes the `pass` parameter from the address bar so it is not kept in history, bookmarks or shared by accident. */
export function tomarPaseDeLaDireccion(loc: { hash: string; pathname: string; search: string }, hist: { state: unknown; replaceState(state: unknown, title: string, url: string): void }): string | null {
  if (!loc.hash.includes("pass=")) return null;
  const params = new URLSearchParams(loc.hash.replace(/^#/, ""));
  const raw = params.get("pass");
  if (raw === null) return null;
  params.delete("pass");
  const rest = params.toString();
  try { hist.replaceState(hist.state, "", loc.pathname + loc.search + (rest ? `#${rest}` : "")); } catch { /* no history API: the token stays in the bar, but is still sent */ }
  return encodePase(raw) ? raw : null;
}

export class ClientSession {
  readonly t: Transport;
  entity = -1;
  welcome: Welcome | null = null;
  /** J2b: set when the server's WELCOME carries another wire format than this page speaks. The session then never joins (`entity` stays -1,
   * nothing is sent, nothing else is read): the page shows «the world was updated: reload» (apps/plaza/formato-distinto.ts). */
  formatoDistinto: FormatoDistinto | null = null;
  onFormatoDistinto: ((f: FormatoDistinto) => void) | null = null;
  private seq = 0;
  private pending: { seq: number; mx: number; mz: number; buttons: number }[] = [];
  private readonly local: SimState;         // a one-avatar sim used only for prediction
  private prev: Body = { x: 0, y: 0, z: 0, vy: 0, air: 0, buf: 0 }; // predicted state one client tick ago (fixed point)
  private cur: Body = this.prev;            // predicted state now (fixed point); J2: height and vertical state too
  private remotes = new Map<number, { samples: Sample[]; lastTick: number; salto?: number }>();
  private offset = 0;                       // server tick minus local tick clock
  private hasClock = false;
  /** t_9cb3f636: when the last message from the server arrived (performance.now): the page's silence detector reads it. */
  oidoEn = nowMs();
  stats = { snapshots: 0, corrections: 0, rttMs: -1, visible: 0, lastServerTick: 0 };
  /** Game features (J7): their client parts, the server's catalog, their recent events. */
  readonly features: ClientRuntime;
  private solidsVersion = -1; // U10: the solid boxes follow the shared state
  private terreno: TerrenoMalla | null = null; // N5: the hills of naturaleza.json, built from the same alturaEn as the server's mesh
  private sinSuelo = false; // entorno `suelo: "ninguno"`: no flat floor under the world (the server's `Instance.sinSuelo`)
  private suelo: ReturnType<typeof crearSueloTerreno> | null = null; // the ground the view measures «in the air» and «buried» against (null = flat world)
  private terrenoMod: typeof import("../../sim/src/terreno-malla.ts") | null = null;
  // M6 h9: the world's GLB mesh (colision: "malla"), built from the same files as the server's, so the replay in `reconcile` stands on it
  private mallaGlb: Bvh | null = null;
  private mallaHuella = "";
  private mallaBuilding = false;
  private mallaReintentar = false;
  private readonly construirGlb?: ConstruirMallaCliente;
  /** The GLB mesh and the terrain are ONE tree for the local sim, like `Instance.aplicarMalla`. */
  private aplicarMalla(): void {
    setMesh(this.local, combinarMallas(this.mallaGlb, this.terreno?.bvh ?? null), this.terreno || this.sinSuelo ? PISO_SIN_SUELO : 0);
    // «in the air» is measured against the real floor: a world whose floor is only a collision GLB (no hills) has one too
    const bvh = this.terreno?.bvh ?? this.mallaGlb;
    this.suelo = bvh ? crearSueloTerreno(this.local, bvh) : null;
  }
  /** M6 h9: follows the shared state's `malla` things; rebuilds off the tick (async: a fetch and a parse) only when what the mesh is made of changed. */
  private sincronizarMalla(): void {
    if (!this.construirGlb || this.mallaBuilding) return; // one build in flight; `finally` looks again if the state moved on
    const entradas: [string, Record<string, unknown>][] = [];
    for (const e of this.features.allState() as Iterable<[string, Record<string, unknown>]>) if (e[1] && typeof e[1] === "object" && e[1].colision === "malla") entradas.push(e);
    let huella = ""; for (const [k, v] of entradas) huella += `${k}\u0000${JSON.stringify(v)}\u0001`;
    if (huella === this.mallaHuella && !this.mallaReintentar) return;
    this.mallaHuella = huella; this.mallaReintentar = false; this.mallaBuilding = true;
    void this.construirGlb(entradas)
      .then((r) => { this.mallaGlb = r.mesh; this.mallaReintentar = r.falta; this.aplicarMalla(); })
      .catch(() => { this.mallaReintentar = true; })
      .finally(() => { this.mallaBuilding = false; const r = this.mallaReintentar; this.mallaReintentar = false; this.sincronizarMalla(); this.mallaReintentar = this.mallaReintentar || r; });
  }
  /** N5: follows the shared state's «naturaleza:mundo» like the server does (same function, same numbers → same triangles), so the
   * prediction walks over the same hills. The terrain code (noise, mesh) is a separate chunk of the page, asked for only the first time
   * a world says it has nature: a world without naturaleza.json never downloads it and its flat path is untouched. */
  private sincronizarSuelo(): void {
    const sin = sinSueloDelEstado(this.features.allState());
    if (sin !== this.sinSuelo) { this.sinSuelo = sin; this.aplicarMalla(); }
    setDisco(this.local, discoDelEstado(this.features.allState())); // entorno `suelo.forma: "disco"`: the same round floor as the server's
  }
  private sincronizarTerreno(): void {
    const pide = pideTerrenoElEstado(this.features.allState() as Iterable<[string, Record<string, unknown>]>);
    if (!pide && !this.terreno) return;
    if (!this.terrenoMod) { void import("../../sim/src/terreno-malla.ts").then((m) => { this.terrenoMod = m; this.sincronizarTerreno(); }, () => {}); return; }
    const M = this.terrenoMod, m = M.terrenoDelEstado(this.features.allState());
    const clave = m ? M.claveTerreno(m) : null;
    if (clave === (this.terreno?.clave ?? null)) return;
    this.terreno = m ? M.terrenoMalla(m) : null;
    this.aplicarMalla(); // also rebuilds `suelo` from the terrain (or, with none, from the GLB mesh)
    if (this.terreno) { // the body that was standing at the flat ground height now stands on the hill
      const b = getBody(this.local, 0), g = groundHeight(b.x, b.z, this.local, this.terreno.hmax * 65536 + 65536);
      if (b.y < g) { this.setLocal({ ...b, y: g, vy: 0 }); this.prev = this.cur; }
    }
  }

  /** I1: who the server says you are (guest id + name); null until it answers, or when no keeper was given. */
  who: { id: string; nombre: string } | null = null;
  private readonly keeper?: GuestKeeper;
  private readonly pase: string | null; // H3b: numinia.com's world pass, sent before IDENTITY on each join (U1R: a reconnection brings it again, so the person comes back as themselves)

  constructor(t: Transport, opts: { features?: readonly ClientPart[]; view?: ViewHooks; identity?: GuestKeeper; pase?: string | null; construirGlb?: ConstruirMallaCliente } = {}) {
    this.t = t;
    this.construirGlb = opts.construirGlb;
    this.keeper = opts.identity;
    this.pase = opts.pase ?? null;
    this.local = createSim(1, 0);
    spawnAvatar(this.local, 0);
    this.features = new ClientRuntime(opts.features ?? [], { send: (b) => this.t.send(b, true), self: () => this.entity, view: opts.view });
    t.onMessage((bytes) => { const now = nowMs(); this.oidoEn = now; this.handle(bytes, now); });
  }

  /** U1R: the socket is gone and the page is trying to make another: stop predicting and sending (the world stays drawn as it was). The next WELCOME starts over. */
  desconectar(): void { this.entity = -1; this.pending = []; }

  /** U1R: a WELCOME arrived on a session that had joined before. The new connection has a new entity, a new input sequence and its own full state coming:
   * forget the old world's bookkeeping (others, unacked inputs, who was reading the norms, the mirrored shared state). `who` and the clock are kept/re-read. */
  private volverAUnirse(): void {
    this.remotes.clear(); this.pending = []; this.seq = 0; this.solidsVersion = -1;
    for (const e of [...this.leyendo]) { this.leyendo.delete(e); this.onLeyendo?.(e, false); }
    this.condiciones = null;
    this.features.reiniciar();
  }

  /** One client tick (20 Hz): send the input and predict its effect immediately. `buttons`: BTN_JUMP (a press since
   * the previous tick: latch taps in the page so none is lost between two ticks) | BTN_RUN (held). */
  tick(mx: number, mz: number, buttons = 0): void {
    if (this.entity < 0) return;
    this.seq = (this.seq + 1) & 0xffff;
    this.t.send(encodeInput(this.seq, mx, mz, buttons), false);
    this.pending.push({ seq: this.seq, mx, mz, buttons });
    if (this.pending.length > 64) this.pending.shift();
    this.prev = this.cur;
    if (this.features.stateVersion !== this.solidsVersion) { this.solidsVersion = this.features.stateVersion; this.movimiento(this.features.stateOf("entorno").get("zona")); setSolids(this.local, solidsFrom(this.features.allState())); this.sincronizarSuelo(); this.sincronizarTerreno(); this.sincronizarMalla(); } // U10: the same walls as the server; N5: and the same hills
    step(this.local, new Int32Array([0, mx, mz, buttons]));
    this.cur = getBody(this.local, 0);
  }

  ping(now = nowMs()): void { this.t.send(encodePing(now >>> 0), true); }
  /** t_9cb3f636: the heartbeat (the page calls it every LATIDO_MS, `oculta` = in a background tab): the server notes a dead connection in
   * under two seconds instead of waiting for the network's timeout. Sent over the reliable channel; only after joining. */
  latido(oculta = false): void { if (this.entity >= 0) this.t.send(encodeLatido(oculta), true); }

  /** T1: tell the server how this player entered / how it is going. false if not joined yet or too big. */
  report(r: Record<string, unknown>): boolean {
    if (this.entity < 0) return false;
    const bytes = encodeReport(r);
    if (!bytes) return false;
    this.t.send(bytes, true);
    return true;
  }

  /** condiciones/c2: the last CONDICIONES the server sent (the offer with the text, or where you stand after ACEPTAR); the bubble (c3) reads it.
   * `capas` is kept from the last message that had them. null until the server sends one (a gate that is off sends nothing by itself). */
  condiciones: CondicionesMensaje | null = null;
  onCondiciones: ((m: CondicionesMensaje) => void) | null = null;
  /** condiciones/c2: ask the server for the conditions and where you stand (answered at any time, gate on or off). */
  pedirCondiciones(): boolean { if (this.entity < 0) return false; this.t.send(encodePedirCondiciones(), true); return true; }
  /** condiciones/c2: accept: `versiones` = layer -> the version you read, `datos` = the ids of the data points you ticked (none = refuse them all;
   * refusing data never keeps you out). The server answers with CONDICIONES (`abierta` says whether you may now move and talk). false if it does not fit. */
  aceptar(versiones: Record<string, string>, datos: string[] = []): boolean {
    const b = this.entity >= 0 ? encodeAceptar({ versiones, datos }) : null;
    if (!b) return false;
    this.t.send(b, true);
    return true;
  }

  /** condiciones/c5: the people who are still reading the world's norms (entity numbers; never yourself). The page draws each one it can see inside a
   * bubble. The server sends it only when someone starts/stops reading (and once, as a list, when you connect): a world with the gate off never does. */
  readonly leyendo = new Set<number>();
  /** condiciones/c5: someone started (`true`) or stopped (`false`: accepted, or left) reading the norms. */
  onLeyendo: ((entidad: number, leyendo: boolean) => void) | null = null;

  /** U10: someone near spoke (a frame of their microphone). The page plays it (apps/plaza/voz.ts). M17: `escenario` = a stage
   * voice, for everyone, unpanned. */
  onVoice: ((v: { codec: number; escenario: boolean; seq: number; entidad: number; trama: Uint8Array }) => void) | null = null;
  private vozSeq = 0;
  /** U10: send one compressed frame of your microphone; the server passes it to who is near. false if not joined. */
  sendVoice(codec: number, trama: Uint8Array): boolean {
    if (this.entity < 0) return false;
    const b = codificarVozSubida(codec, (this.vozSeq = (this.vozSeq + 1) & 0xffff), trama);
    if (!b) return false;
    this.t.send(b, false);
    return true;
  }

  // ---- M18 trozo 3: a shared screen on the world's video screens (net/pantalla.ts). The page's lazy chunk (apps/plaza/pantalla-red.ts) listens. ----
  /** The state of a share within reach (live, ended, refused). Yours too: the answer to `pantallaEmpezar`. */
  onPantallaEstado: ((e: PantallaEstado) => void) | null = null;
  /** A piece of a frame of the share you are watching. */
  onPantallaTrama: ((t: PantallaTrama & { id: number }) => void) | null = null;
  /** The server asks YOUR page (the sharer) for a key frame now. */
  onPantallaClave: ((id: number) => void) | null = null;
  /** Ask to show your screen on the video screen `key` (the server answers with a state: live, or why not). */
  pantallaEmpezar(key: string, codec: number, ancho: number, alto: number): boolean {
    const b = this.entity < 0 ? null : codificarPantallaEmpezar({ codec, ancho, alto, key });
    if (!b) return false;
    this.t.send(b, true); return true;
  }
  /** Stop your share (no key), or — with the right to — the one on `key`. */
  pantallaParar(key = ""): boolean {
    const b = this.entity < 0 ? null : codificarPantallaParar(key);
    if (!b) return false;
    this.t.send(b, true); return true;
  }
  /** Send one encoded frame, cut into pieces (in order). False when it cannot go (not joined, empty, too big). */
  pantallaTrama(seq: number, clave: boolean, ts: number, frame: Uint8Array): boolean {
    const piezas = this.entity < 0 ? null : trocearPantalla(seq & 0xffff, clave, ts, frame);
    if (!piezas) return false;
    for (const p of piezas) this.t.send(p, false);
    return true;
  }
  /** Bytes waiting to leave this page (0 when the transport cannot say): the sharer drops frames instead of growing a queue. */
  enviadoPendiente(): number { return this.t.buffered?.() ?? 0; }

  handle(bytes: Uint8Array, now: number): void {
    const type = bytes[0];
    if (this.formatoDistinto) return; // J2b: a world in another format: what it says cannot be read
    if (type === MSG.VOICE) { const v = leerVozBajada(bytes); if (v) this.onVoice?.(v); return; }
    if (type === MSG.PANTALLA) {
      if (bytes[1] === 5) { const t = leerPantallaTramaBajada(bytes); if (t) this.onPantallaTrama?.(t); }
      else if (bytes[1] === 4) { const e = leerPantallaEstado(bytes); if (e) this.onPantallaEstado?.(e); }
      else if (bytes[1] === 6) { const id = leerPantallaPideClave(bytes); if (id !== null) this.onPantallaClave?.(id); }
      return;
    }
    if (type === MSG.LEYENDO) { // c5
      for (const l of decodeLeyendo(bytes) ?? []) {
        if (l.entidad === this.entity) continue; // the bubble of your own gate is the page's panel, not a sphere over you
        if (l.leyendo === this.leyendo.has(l.entidad)) continue;
        if (l.leyendo) this.leyendo.add(l.entidad); else this.leyendo.delete(l.entidad);
        this.onLeyendo?.(l.entidad, l.leyendo);
      }
      return;
    }
    if (type === MSG.CONDICIONES) { // c2
      const m = decodeCondiciones(bytes);
      if (m) { this.condiciones = { ...m, capas: m.capas ?? this.condiciones?.capas }; this.onCondiciones?.(this.condiciones); }
      return;
    }
    if (type === MSG.WELCOME) {
      const w = decodeWelcome(bytes);
      const otro = formatoDistinto(w.format ?? 0); // J2b: before anything else is believed, check both speak the same format
      if (otro) { this.welcome = w; this.formatoDistinto = otro; this.onFormatoDistinto?.(otro); return; }
      if (this.welcome) this.volverAUnirse(); // U1R: a second WELCOME on the same session = the connection was lost and made again
      this.welcome = w; this.entity = w.entity;
      this.setLocal({ x: w.x, y: groundHeight(w.x, w.z), z: w.z, vy: 0, air: 0, buf: 0 }); this.prev = this.cur; // spawned standing
      this.syncClock(w.tick, now, true);
      if (this.keeper) {
        const pase = this.pase && encodePase(this.pase); // the pass goes first; a server that does not know PASE just counts it
        if (pase) this.t.send(pase, true);
        let kept: string | null = null; try { kept = this.keeper.load(); } catch { /* private mode */ } this.t.send(encodeIdentityRequest(kept ?? ""), true);
      }
    } else if (type === MSG.IDENTITY) {
      const i = decodeIdentity(bytes);
      if (i) { this.who = { id: i.id, nombre: i.nombre }; try { this.keeper?.save(i.token); } catch { /* private mode: a new guest next time */ } }
    } else if (type === MSG.SNAPSHOT) {
      const s = decodeSnapshot(bytes);
      if (!s) return;
      this.stats.snapshots++; this.stats.visible = s.others.length; this.stats.lastServerTick = s.tick;
      this.syncClock(s.tick, now, false);
      this.reconcile(s.self, s.ack);
      // t_9cb3f636: someone was put somewhere on purpose (a teleport): forget the path up to now, so it is drawn at its new place at
      // once and not slid there from the old one. Each mark is (id, tick) and rides in a few snapshots: only a NEW one clears.
      const saltaron = s.saltos.length ? new Map(s.saltos.map((j) => [j.id, j.tick])) : null;
      for (const o of s.others) {
        let r = this.remotes.get(o.id);
        if (!r) this.remotes.set(o.id, (r = { samples: [], lastTick: s.tick }));
        const marca = saltaron?.get(o.id);
        if (marca !== undefined && marca !== r.salto) { r.salto = marca; r.samples.length = 0; }
        r.samples.push({ tick: s.tick, x: o.x, y: o.y, z: o.z });
        if (r.samples.length > MAX_SAMPLES) r.samples.shift();
        r.lastTick = s.tick;
      }
    } else if (type === MSG.PONG) {
      this.stats.rttMs = ((now >>> 0) - decodeTime(bytes)) >>> 0;
    } else this.features.receive(bytes); // CATALOG, FEATURE, STATE; anything else is ignored
  }

  /** Server says what our avatar was after input `ack` (height and vertical state included); replay what it has not
   * applied yet. Any difference from what we had predicted, in any field, is a correction. */
  private reconcile(server: Body, ack: number): void {
    const before = this.cur;
    this.pending = this.pending.filter((p) => seqNewer(p.seq, ack));
    this.setLocal(server);
    for (const p of this.pending) step(this.local, new Int32Array([0, p.mx, p.mz, p.buttons]));
    this.cur = getBody(this.local, 0);
    if (!sameBody(this.cur, before)) { this.stats.corrections++; this.prev = this.cur; }
  }

  private setLocal(b: Body): void {
    setBody(this.local, 0, b);
    this.cur = getBody(this.local, 0);
  }

  private syncClock(serverTick: number, now: number, force: boolean): void {
    const sample = serverTick - (now * TICK_HZ) / 1000;
    if (force || !this.hasClock || Math.abs(sample - this.offset) > 10) { this.offset = sample; this.hasClock = true; }
    else this.offset += (sample - this.offset) * 0.05; // smooth out network jitter
  }

  serverTickNow(now = nowMs()): number { return (now * TICK_HZ) / 1000 + this.offset; }

  /** M18: the SERVER's clock in ms (its ticks since it started: the same number for everyone connected to it, within the
   * jitter of the smoothed offset), or `null` until the first snapshot gave us the offset. A video or a sound that goes by
   * this clock is at the same second in every page, whatever each computer's own clock says. */
  relojServidorMs(now = nowMs()): number | null { return this.hasClock ? (this.serverTickNow(now) * 1000) / TICK_HZ : null; }

  /** Own avatar in metres, blended between the last two client ticks (alpha in [0,1]). J2: `y` is the height of the
   * feet, `speed` the horizontal speed in m/s (≈4 walking, ≈8 running), `grounded` false while in the air. */
  selfPosition(alpha: number): { x: number; y: number; z: number; speed: number; grounded: boolean } {
    const p = this.prev, c = this.cur;
    return {
      x: fxToFloat(p.x + (c.x - p.x) * alpha), y: fxToFloat(p.y + (c.y - p.y) * alpha), z: fxToFloat(p.z + (c.z - p.z) * alpha),
      speed: Math.hypot(fxToFloat(c.x - p.x), fxToFloat(c.z - p.z)) * TICK_HZ, grounded: c.y <= groundHeight(c.x, c.z, this.local, c.y), // N1b: on a solid too
    };
  }

  /** H2: is your avatar flying now (the server's mode, carried on the snapshot and predicted here)? The page reads it to turn a held Space into «climb». */
  volando(): boolean { return this.cur.vuela === 1; }

  /** N1b: the solid boxes your prediction walks against (Q16.16, [x0 y0 z0 x1 y1 z1] each; the same as the server's).
   * The page hands them to the camera so it does not go through walls. A new array each time they change. */
  solidos(): Int32Array { return this.local.solids; }
  /** P1: how far (m) the camera's sphere of radius `r` travels from the pivot along the unit `d` before touching the world's collision mesh
   * (the GLB «malla» things and the terrain: the tree the prediction walks on), at most `max`; `l` and `u` are two unit vectors across `d`.
   * Numbers in and out, nothing allocated: the view asks every frame. No mesh yet = `max`. */
  barridoCamara = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, r: number,
    lx: number, ly: number, lz: number, ux: number, uy: number, uz: number): number =>
    barridoMalla(this.local.mesh, ox, oy, oz, dx, dy, dz, max, r, lx, ly, lz, ux, uy, uz);
  /** The world's pace: the environment state's `movAndar` / `movCorrer` (m/s, 0 or missing = the house's). The page hands it over with every
   * environment that arrives; the server's sim got the same numbers from the world's file, so the prediction stays exact. */
  movimiento(v: Record<string, unknown> | null | undefined): void {
    const a = Number(v?.movAndar), c = Number(v?.movCorrer);
    setMovimiento(this.local, Number.isFinite(a) && a > 0 ? a : null, Number.isFinite(c) && c > 0 ? c : null);
  }
  /** The world's pace the prediction (and the server) moves with, m/s: the file's `movimiento` or the house's SPEED / RUN_SPEED. */
  ritmoMundo(): { andar: number; correr: number } {
    return { andar: fxToFloat(this.local.paso) * TICK_HZ, correr: fxToFloat(this.local.pasoCorrer) * TICK_HZ };
  }
  /** The ground the simulation walks on where the world has relieve (`suelo`: mesh + boxes, `malla`: mesh alone), or null in a flat world. */
  sueloTerreno(): ReturnType<typeof crearSueloTerreno> | null { return this.suelo; }

  /** Everyone else in metres, interpolated INTERP_TICKS in the past. J2: `y` (height of the feet) and `speed`
   * (horizontal, m/s, over the snapshot interval being drawn). */
  remotePositions(now = nowMs()): { id: number; x: number; y: number; z: number; speed: number }[] {
    const est = this.serverTickNow(now), at = est - INTERP_TICKS, out = [];
    for (const [id, r] of this.remotes) {
      // Forgotten only when snapshots we RECEIVED after its last one did not list it. Judged by the wall clock alone, a stall of this page
      // (a loaded device, a long task: the snapshots wait unread in the socket) dropped every remote after 2 s and brought them back a moment
      // later, capsules and VRMs dressed again (AVA2). A dead link is the watchdog's business (vigia-servidor.ts), not this loop's.
      if (this.stats.lastServerTick > r.lastTick && est - r.lastTick > FORGET_TICKS) { this.remotes.delete(id); continue; }
      const sm = r.samples;
      let a = sm[0], b = sm[sm.length - 1];
      for (let i = 0; i < sm.length - 1; i++) if (sm[i].tick <= at && at <= sm[i + 1].tick) { a = sm[i]; b = sm[i + 1]; break; }
      const span = b.tick - a.tick;
      const k = span > 0 ? Math.min(1, Math.max(0, (at - a.tick) / span)) : 1;
      const speed = span > 0 ? (Math.hypot(fxToFloat(b.x - a.x), fxToFloat(b.z - a.z)) * TICK_HZ) / span : 0;
      out.push({ id, x: fxToFloat(a.x + (b.x - a.x) * k), y: fxToFloat(a.y + (b.y - a.y) * k), z: fxToFloat(a.z + (b.z - a.z) * k), speed });
    }
    return out.sort((p, q) => p.id - q.id);
  }
}

const nowMs = (): number => performance.now();
