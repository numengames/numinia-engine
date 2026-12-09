// sesiones (T1): how each player entered and how it went — device, browser, graphics backend, XR, frames, ping,
// battery — so we learn from real phones and headsets. The page sends REPORT messages (net); this file keeps
// only the keys it knows, writes one JSON line per report to <dir>/sesiones-YYYY-MM-DD.jsonl (UTC days) and
// deletes files older than KEEP_DAYS. No IP and no identity: the session id is made here and means nothing
// outside this server. A connection that never reports (bots, swarm) writes nothing.
import { appendFile, mkdir, readdir, unlink } from "node:fs/promises";
import { join } from "node:path";

export const KEEP_DAYS = 14;
export const MAX_REPORTS_PER_SESSION = 600;    // a 10 s pulse for ~90 min, plus extras
export const MAX_ERRORS_WRITTEN = 10;          // per session
export const MAX_DAY_BYTES = 50 * 1024 * 1024; // one day's file stops growing past this
export const TEXT_MAX = 160;
export const TEXTO_LARGO_MAX = 800;           // QA gap 4: the stack and the long messages of the page's full console mode (`?qa=consola`); new lines are kept
export const MAX_CONSOLA_QA = 50;              // per session and per kind (`error`, `aviso`), only for reports that say `completo: true`: apart from the 10 errors above
export const MAX_ACCIONES_PER_SESSION = 200;   // per session, apart from the reports above: a dice-happy player must not push out the pulses
/** The actions a page may log (kind `accion`): ids only, never free text. A new action is added here AND in apps/plaza/acciones-informe.ts. */
export const MAX_PRUEBAS_PER_SESSION = 200;    // QA verdicts per session (the QA adventure has ~20 tests; a tester may change their mind), apart from the reports above
/** The verdicts of a QA test marked from inside the world (kind `prueba`). A new one is added here AND in features/misiones/formato.ts `VEREDICTOS_QA`. */
export const VEREDICTOS_PRUEBA = ["pasa", "en_parte", "no_pasa"] as const;
export const ACCIONES = ["dados", "foto", "soltar", "salto-manos", "cuerpo-vr", "velocidad-vr"] as const;
export const CONTEO_MAX = 1_000_000;

type Kind = "texto" | "textoLargo" | "numero" | "bool" | "conteo"; // conteo: a whole number, 0..CONTEO_MAX; textoLargo: up to TEXTO_LARGO_MAX characters, new lines kept
export type Shape = { [key: string]: Kind | Shape };
export type Rec = Record<string, unknown>;

const BATERIA: Shape = { nivel: "numero", cargando: "bool" };
const P: Shape = { p50: "numero", p99: "numero", peor: "numero" };
const P2: Shape = { p50: "numero", peor: "numero" };
/** What a page may report. Anything else is dropped. Spanish keys: people and agents read these files. */
export const SHAPES: Record<string, Shape> = {
  /** once, after the first frame: the device and how long it took to enter */
  entrada: {
    clase: "texto", aparato: "texto", sistema: "texto", navegador: "texto", ua: "texto",
    backend: "texto", gpu: "texto", nucleos: "numero", memoriaGB: "numero", pantalla: "texto", dpr: "numero",
    tactil: "bool", punteroGrueso: "bool", xr: { vr: "bool", ar: "bool" }, red: "texto", ahorroDatos: "bool",
    bateria: BATERIA, preferencias: { menosMovimiento: "bool", masContraste: "bool", oscuro: "bool" }, idioma: "texto",
    tiempos: { bienvenidaMs: "numero", primerCuadroMs: "numero", huellaMs: "numero" }, huellaIgual: "bool",
    origen: "texto", motorPagina: "texto",
    qa: "texto", // QA1: the lenses a QA session looks through («movimiento,graficos»); only present in a QA session on a server that allows QA
  },
  /** once, when the loading screen leaves: when, how many pieces of the world within view there were, how many were still not ready, and whether the cap forced it (C) */
  carga: { ocultaMs: "numero", msDesdeWelcome: "numero", piezas: "conteo", pendientes: "conteo", tope: "bool" },
  /** every ~10 s: how it is going */
  pulso: {
    modo: "texto", cuadros: "numero", cuadroMs: P, perdidos: "numero", objetivoFps: "numero", hzXR: "numero",
    costeMs: P, escala: "numero", modoBateria: "bool", rttMs: "numero", correcciones: "numero", visibles: "numero",
    oculta: "bool", bateria: BATERIA, errores: "numero", memoriaMB: "numero",
    // B5 (all optional; an old page sends none of them): stalls the window above hides, and what the GPU was asked
    largos: "conteo", congelado: { n: "conteo", ms: "numero", peor: "numero" }, dc: P2, kTri: P2,
    programas: "conteo", programasNuevos: "conteo", compilesTardios: "conteo", cambiosRes: "conteo", ratio: "numero",
    loaf: { n: "conteo", bloqMs: "numero", peorMs: "numero" },
    qa: "texto", // QA1: same mark as in `entrada`
  },
  /** something the player did that nothing else leaves a trace of (`que` is one of ACCIONES; `detalle` a short fixed word like «2d6» or «caña»,
   *  `valor` a number such as a speed in %, `activo` an on/off; never names, texts or places) */
  accion: { que: "texto", detalle: "texto", valor: "numero", activo: "bool" },
  /** a QA test marked from inside the world (the QA adventure): `clave` = the test (`escaleras`), `veredicto` = one of VEREDICTOS_PRUEBA. Written ONLY when it
   *  carries the `qa` mark, which the server keeps only when it runs in QA mode (a report of a normal server is dropped). docs/extender/qa-aventura.md */
  prueba: { clave: "texto", veredicto: "texto", qa: "texto" },
  /** entering or leaving VR/AR, or failing to */
  xr: { modo: "texto", accion: "texto", detalle: "texto" },
  /** an uncaught error in the page. QA gap 4 (all optional; an old page sends none of them): in full mode (`?qa=consola`) the message and place are
   *  longer, `pila` is the stack (first lines) and `completo` says so, which gives the report its own budget (MAX_CONSOLA_QA) */
  error: { mensaje: "textoLargo", donde: "textoLargo", pila: "textoLargo", completo: "bool" },
  /** a `console.warn` of the page, full mode only (`?qa=consola`); same fields as `error` */
  aviso: { mensaje: "textoLargo", donde: "textoLargo", pila: "textoLargo", completo: "bool" },
};

const CONTROL = /[\u0000-\u001f\u007f]/g;
const CONTROL_SIN_SALTO = /[\u0000-\u0009\u000b-\u001f\u007f]/g;
/** Keep only the keys of `shape` with the right type; texts cut to TEXT_MAX, numbers finite and rounded. */
export function limpiar(shape: Shape, raw: unknown): Rec {
  const out: Rec = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, kind] of Object.entries(shape)) {
    const v = (raw as Rec)[k];
    if (v === undefined || v === null) continue;
    if (typeof kind === "object") { const o = limpiar(kind, v); if (Object.keys(o).length) out[k] = o; }
    else if (kind === "texto" && typeof v === "string") { const t = v.replace(CONTROL, " ").trim().slice(0, TEXT_MAX); if (t) out[k] = t; }
    else if (kind === "textoLargo" && typeof v === "string") { const t = v.replace(CONTROL_SIN_SALTO, " ").trim().slice(0, TEXTO_LARGO_MAX); if (t) out[k] = t; }
    else if (kind === "numero" && typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(Math.max(-1e7, Math.min(1e7, v)) * 100) / 100;
    else if (kind === "bool" && typeof v === "boolean") out[k] = v;
    else if (kind === "conteo" && typeof v === "number" && Number.isInteger(v) && v >= 0) out[k] = Math.min(v, CONTEO_MAX);
  }
  return out;
}

/** B5: what the pulses of one session add up to (written in its `sale` line and summed by resumen()). */
export type Totales = { pulsos: number; congelaciones: number; congeladoMs: number; congeladoPeorMs: number; largos: number; cambiosRes: number; loaf: number; programasMax: number };
const totalesVacios = (): Totales => ({ pulsos: 0, congelaciones: 0, congeladoMs: 0, congeladoPeorMs: 0, largos: 0, cambiosRes: 0, loaf: 0, programasMax: 0 });
function sumar(t: Totales, p: Rec): void {
  const n = (x: unknown) => (typeof x === "number" ? x : 0);
  const c = (p.congelado ?? {}) as Rec;
  t.pulsos++; t.congelaciones += n(c.n); t.congeladoMs += n(c.ms); t.congeladoPeorMs = Math.max(t.congeladoPeorMs, n(c.peor));
  t.largos += n(p.largos); t.cambiosRes += n(p.cambiosRes); t.loaf += n((p.loaf as Rec | undefined)?.n); t.programasMax = Math.max(t.programasMax, n(p.programas));
}

type Viva = { id: string; inicio: number; informes: number; acciones: number; pruebas: number; errores: number; consolaQA: { error: number; aviso: number }; entrada?: Rec; pulso?: Rec; xr: string[]; totales: Totales };
export type SesionesOpts = { dir: string | null; log?: (line: string) => void; now?: () => number };
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export class Sesiones {
  readonly dir: string | null;
  readonly stats = { informes: 0, descartados: 0, lineas: 0, sesionesConInforme: 0, fallosDeEscritura: 0 };
  private readonly vivas = new Map<number, Viva>();
  private readonly log: (l: string) => void;
  private readonly now: () => number;
  private buffer: string[] = [];
  private bytesHoy = 0;
  private hoy = "";
  private writing: Promise<void> = Promise.resolve();
  private warned = false;
  private readonly clasesRechazadas = new Set<string>(); // each unknown report kind is said once (never a log line per report)

  constructor(o: SesionesOpts) {
    this.dir = o.dir; this.log = o.log ?? (() => {}); this.now = o.now ?? Date.now;
  }

  /** A connection opened (call right after the instance spawns its avatar). */
  abrir(entity: number): void {
    const t = this.now();
    this.vivas.set(entity, { id: `s${t.toString(36)}${entity.toString(36)}`, inicio: t, informes: 0, acciones: 0, pruebas: 0, errores: 0, consolaQA: { error: 0, aviso: 0 }, xr: [], totales: totalesVacios() });
  }

  /** A REPORT from that connection. Returns false when it is dropped (unknown kind, too many, second `entrada`). */
  informe(entity: number, raw: Rec): boolean {
    const v = this.vivas.get(entity);
    const k = typeof raw.k === "string" ? raw.k : "";
    const shape = SHAPES[k];
    if (v && shape && k === "accion") { // its own budget; a known id or nothing
      const datos = limpiar(shape, raw);
      if (v.acciones >= MAX_ACCIONES_PER_SESSION || !(ACCIONES as readonly unknown[]).includes(datos.que)) { this.stats.descartados++; return false; }
      v.acciones++; this.stats.informes++;
      this.escribir({ t: new Date(this.now()).toISOString(), sesion: v.id, k, ...datos });
      return true;
    }
    if (v && shape && k === "prueba") { // QA verdicts: only in QA mode (the mark survived the server's gate), a known verdict, a plain key, their own budget
      const datos = limpiar(shape, raw);
      if (!datos.qa || !/^[a-z0-9-]{1,32}$/.test(String(datos.clave ?? "")) || !(VEREDICTOS_PRUEBA as readonly unknown[]).includes(datos.veredicto) || v.pruebas >= MAX_PRUEBAS_PER_SESSION) { this.stats.descartados++; return false; }
      v.pruebas++; this.stats.informes++;
      this.escribir({ t: new Date(this.now()).toISOString(), sesion: v.id, k, ...datos });
      return true;
    }
    if (v && !shape && this.clasesRechazadas.size < 8 && !this.clasesRechazadas.has(k.slice(0, 32))) { // say what is allowed, once
      this.clasesRechazadas.add(k.slice(0, 32));
      this.log(`[sesiones] informe de clase «${k.replace(CONTROL, " ").slice(0, 32)}» rechazado: las clases que acepto son ${Object.keys(SHAPES).join(", ")}`);
    }
    if (v && shape && (k === "error" || k === "aviso") && raw.completo === true) { // full console mode: its own budget
      const kk = k as "error" | "aviso";
      if (v.consolaQA[kk] >= MAX_CONSOLA_QA || v.informes >= MAX_REPORTS_PER_SESSION) { this.stats.descartados++; return false; }
      if (v.informes === 0) this.stats.sesionesConInforme++;
      v.consolaQA[kk]++; v.informes++; this.stats.informes++;
      this.escribir({ t: new Date(this.now()).toISOString(), sesion: v.id, k, ...limpiar(shape, raw) });
      return true;
    }
    if (!v || !shape || k === "aviso" /* only in full mode, above */ || v.informes >= MAX_REPORTS_PER_SESSION || (k === "entrada" && v.entrada)) { this.stats.descartados++; return false; }
    const datos = limpiar(shape, raw);
    if (v.informes === 0) this.stats.sesionesConInforme++;
    v.informes++; this.stats.informes++;
    if (k === "entrada") v.entrada = datos;
    else if (k === "pulso") { v.pulso = datos; sumar(v.totales, datos); }
    else if (k === "xr") { if (v.xr.length < 20) v.xr.push(`${datos.modo ?? "?"}:${datos.accion ?? "?"}`); }
    else if (k === "error" && ++v.errores > MAX_ERRORS_WRITTEN) return true; // counted, not written
    this.escribir({ t: new Date(this.now()).toISOString(), sesion: v.id, k, ...datos });
    return true;
  }

  /** QA: a Graboso clip of this connection was kept (written by the server, never a client report: `clip` is not in SHAPES). `datos` are the
   *  server's own facts (file name, bytes, kind, the seconds the page claimed, where the player stood); the session id and the device class of
   *  its `entrada` are added here. An unknown connection (entity -1) still writes the line, with no session. */
  clip(entity: number, datos: Rec): void {
    const v = this.vivas.get(entity);
    this.escribir({ t: new Date(this.now()).toISOString(), ...(v ? { sesion: v.id } : {}), k: "clip", ...datos, ...(typeof v?.entrada?.clase === "string" ? { clase: v.entrada.clase } : {}), ...(typeof v?.entrada?.aparato === "string" ? { aparato: v.entrada.aparato } : {}) });
  }

  /** QA: a piece of the tester's voice of this connection was kept (written by the server, never a client report: `voz` is not in SHAPES).
   *  `datos` = file name, bytes, kind, the bounded start (UTC, ISO) and the seconds; the session id and the device class are added here. */
  voz(entity: number, datos: Rec): void {
    const v = this.vivas.get(entity);
    this.escribir({ t: new Date(this.now()).toISOString(), ...(v ? { sesion: v.id } : {}), k: "voz", ...datos, ...(typeof v?.entrada?.clase === "string" ? { clase: v.entrada.clase } : {}), ...(typeof v?.entrada?.aparato === "string" ? { aparato: v.entrada.aparato } : {}) });
  }

  /** The connection closed. Writes a closing line only for sessions that reported something. */
  cerrar(entity: number, servidor: Rec = {}): void {
    const v = this.vivas.get(entity);
    if (!v) return;
    this.vivas.delete(entity);
    if (v.informes === 0) return;
    this.escribir({ t: new Date(this.now()).toISOString(), sesion: v.id, k: "sale", duracionS: Math.round((this.now() - v.inicio) / 1000), informes: v.informes, ...(v.acciones ? { acciones: v.acciones } : {}), errores: v.errores + v.consolaQA.error, xr: v.xr, ...(v.totales.pulsos ? { cliente: { ...v.totales } } : {}), ...servidor });
  }

  /** Who is connected now and what they last said (GET /sesiones). */
  ahora(): Rec[] {
    const t = this.now(), out: Rec[] = [];
    for (const v of this.vivas.values()) if (v.informes > 0) out.push({ sesion: v.id, desdeS: Math.round((t - v.inicio) / 1000), entrada: v.entrada ?? null, pulso: v.pulso ?? null, xr: v.xr });
    return out;
  }

  /** Counts over the connected sessions that reported (by class, browser, backend, mode). */
  resumen(): Rec {
    const by = (f: (v: Viva) => unknown) => {
      const m: Record<string, number> = {};
      for (const v of this.vivas.values()) if (v.informes > 0) { const key = String(f(v) ?? "¿?"); m[key] = (m[key] ?? 0) + 1; }
      return m;
    };
    let sin = 0;
    const cliente = { ...totalesVacios(), sesionesConCongelacion: 0 };
    for (const v of this.vivas.values()) {
      if (v.informes === 0) { sin++; continue; }
      const t = v.totales;
      cliente.pulsos += t.pulsos; cliente.congelaciones += t.congelaciones; cliente.congeladoMs += t.congeladoMs; cliente.largos += t.largos;
      cliente.cambiosRes += t.cambiosRes; cliente.loaf += t.loaf;
      cliente.congeladoPeorMs = Math.max(cliente.congeladoPeorMs, t.congeladoPeorMs); cliente.programasMax = Math.max(cliente.programasMax, t.programasMax);
      if (t.congelaciones) cliente.sesionesConCongelacion++;
    }
    return {
      conInforme: this.vivas.size - sin, sinInforme: sin,
      porClase: by((v) => v.entrada?.clase), porNavegador: by((v) => String(v.entrada?.navegador ?? "¿?").split(" ")[0]),
      porBackend: by((v) => v.entrada?.backend), porModo: by((v) => v.pulso?.modo ?? "plano"),
      cliente, // B5: summed over the connected sessions since each one connected
      totales: { ...this.stats },
    };
  }

  private escribir(rec: Rec): void {
    if (!this.dir) return;
    this.buffer.push(JSON.stringify(rec));
    if (this.buffer.length >= 200) void this.vaciar();
  }

  /** Write what is waiting (the server calls it every second and on close). Never throws. */
  vaciar(): Promise<void> {
    if (!this.dir || this.buffer.length === 0) return this.writing;
    const lines = this.buffer; this.buffer = [];
    const dir = this.dir;
    this.writing = this.writing.then(async () => {
      try {
        const d = day(this.now());
        if (d !== this.hoy) { this.hoy = d; this.bytesHoy = 0; await mkdir(dir, { recursive: true }); await this.purgar(); }
        const text = lines.join("\n") + "\n";
        if (this.bytesHoy + text.length > MAX_DAY_BYTES) { if (!this.warned) { this.warned = true; this.log(`[sesiones] el fichero de hoy pasa de ${MAX_DAY_BYTES} bytes: dejo de escribir hasta mañana`); } return; }
        await appendFile(join(dir, `sesiones-${d}.jsonl`), text);
        this.bytesHoy += text.length; this.stats.lineas += lines.length;
      } catch (e) {
        this.stats.fallosDeEscritura++;
        if (!this.warned) { this.warned = true; this.log(`[sesiones] no puedo escribir en ${dir}: ${String((e as Error)?.message ?? e)} (sigo sin guardar)`); }
      }
    });
    return this.writing;
  }

  /** Delete day files older than KEEP_DAYS (by the date in their name). */
  async purgar(): Promise<number> {
    if (!this.dir) return 0;
    const limit = day(this.now() - KEEP_DAYS * 86_400_000);
    let n = 0;
    try {
      for (const f of await readdir(this.dir)) {
        const m = /^sesiones-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);
        if (m && m[1] < limit) { await unlink(join(this.dir, f)); n++; }
      }
    } catch { /* no folder yet */ }
    return n;
  }
}
