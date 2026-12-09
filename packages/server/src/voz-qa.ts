// voz-qa: the tester's voice, kept by the server while a QA session lasts (MOTOR_QA=1). The page records the microphone in pieces of
// about 30 s and sends each finished piece:
//   POST /qa/voz   the bytes of one finished audio piece (audio/webm, audio/ogg or audio/mp4) as the body;
//                  `x-voz-inicio` = epoch ms at which the page started the piece, `x-voz-segundos` = how long it thinks the piece lasts.
//                  Both are claims: the start is bounded here (never more than VOZ_QA_INICIO_MAX_MS before the arrival, never in the future;
//                  otherwise the arrival time minus the claimed seconds is used) and the seconds are clamped.
// The door follows clips-qa.ts (same rules, same shape):
//   - QA mode off → 404 as if the route did not exist (a normal world never keeps a voice);
//   - the page proves who it is with its guest token (401 without a valid one);
//   - only webm / ogg / mp4 audio (415), each up to VOZ_QA_MAX_MB (413), all pieces together up to VOZ_QA_TOTAL_MB (507), the first bytes must
//     look like a webm (EBML), an ogg (OggS) or an mp4 (ftyp) (422); VOZ_QA_A_LA_VEZ at once (503) and ONE at once per network address (429);
//   - the client chooses nothing but the bytes and its two claims: the file name is made here from the (bounded) UTC start time down to the
//     millisecond plus a random suffix, never a path from the client; it goes to <sesiones>/voz/ written under a temporary name and renamed;
//   - one telemetry line `k: "voz"` in sesiones-<day>.jsonl: file name, bytes, kind, the start (UTC, ISO), the seconds, the session id and the
//     device class of that session's entry. Never an IP, a name or a disk path.
// Layers: server only. Pure parts (`vozValida`, `tipoDeVoz`, `inicioAcotado`, `nombreDeVoz`) are exported for tests.
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { segundosDichos } from "./clips-qa.ts";

const MB = 1024 * 1024;
/** The biggest piece accepted (MB). A piece is ~30 s of speech (a few hundred kB); 8 MB leaves room for a very long piece or a fat codec. limits.json `qa_voz_trozo_max_mb`. */
export const VOZ_QA_MAX_MB = 8;
/** All the voice pieces of a world together (MB): hours of speech fit; past it the server says so instead of filling the disk. limits.json `qa_voz_total_mb`. */
export const VOZ_QA_TOTAL_MB = 1024;
/** Pieces being received at once, all addresses together (each is held whole in memory until checked). */
export const VOZ_QA_A_LA_VEZ = 4;
/** The page's claim of seconds is clamped to this (a piece is cut every 30 s). */
export const VOZ_QA_SEGUNDOS_MAX = 120;
/** A claimed start older than this (ms) before the arrival is not believed. */
export const VOZ_QA_INICIO_MAX_MS = 10 * 60 * 1000;
export const CARPETA_VOZ = "voz";

export type TipoVoz = "webm" | "ogg" | "mp4";

/** webm = EBML header (1A 45 DF A3); ogg = «OggS»; mp4 = «ftyp» box at byte 4. The content-type must agree. Pure. */
export function vozValida(tipo: TipoVoz, b: Uint8Array): boolean {
  if (tipo === "webm") return b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (tipo === "ogg") return b.length >= 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53;
  return b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}

/** `webm` / `ogg` / `mp4` from a Content-Type header (parameters such as codecs are ignored), or null. */
export function tipoDeVoz(ct: string | undefined): TipoVoz | null {
  const t = String(ct ?? "").split(";")[0]!.trim().toLowerCase();
  return t === "audio/webm" ? "webm" : t === "audio/ogg" ? "ogg" : t === "audio/mp4" ? "mp4" : null;
}

/** The start of a piece, as epoch ms: the page's claim when it is a number inside [arrival − VOZ_QA_INICIO_MAX_MS, arrival]; otherwise
 *  the arrival minus the (already clamped) seconds. Pure. */
export function inicioAcotado(dicho: unknown, recibidoMs: number, segundos: number): number {
  const n = Number(Array.isArray(dicho) ? dicho[0] : dicho);
  if (typeof dicho !== "undefined" && dicho !== "" && Number.isFinite(n) && n <= recibidoMs && n >= recibidoMs - VOZ_QA_INICIO_MAX_MS) return Math.round(n);
  return Math.round(recibidoMs - segundos * 1000);
}

/** voz-AAAA-MM-DD-HH-MM-SS-mmm-xxxx.webm in UTC, the time being the START of the piece; the suffix keeps two pieces of the same millisecond apart. */
export function nombreDeVoz(inicioMs: number, tipo: TipoVoz, sufijo: string): string {
  const f = new Date(inicioMs), p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `voz-${f.getUTCFullYear()}-${p(f.getUTCMonth() + 1)}-${p(f.getUTCDate())}-${p(f.getUTCHours())}-${p(f.getUTCMinutes())}-${p(f.getUTCSeconds())}-${p(f.getUTCMilliseconds(), 3)}-${sufijo}.${tipo}`;
}

export type QuienVoz = { id: string; entity: number };
export type OpcionesVozQA = {
  qa: boolean;                                            // the server allows QA mode (MOTOR_QA=1)
  dir: string | null;                                     // <sesiones folder>/voz; null = this server keeps no sessions (405)
  quien(token: string): QuienVoz | null;                  // the guest behind a ticket (entity -1 when not connected)
  ip(req: IncomingMessage): string | null;                // the address a connection counts under (null = local, never capped)
  apuntar(entity: number, datos: Record<string, unknown>): void; // the telemetry line (Sesiones.voz)
  topeMB?: number; totalMB?: number; alaVez?: number;     // tests: smaller caps
  ahora?: () => number;                                   // tests: the clock
  log?: (line: string) => void;
};

export class VozQA {
  readonly dir: string | null;
  readonly stats = { guardados: 0, rechazados: 0, bytes: 0 };
  private readonly o: OpcionesVozQA;
  private readonly log: (l: string) => void;
  private enCurso = 0;
  private readonly porIp = new Set<string>();
  private total = 0; // bytes already in the folder

  constructor(o: OpcionesVozQA) {
    this.o = o; this.dir = o.qa ? o.dir : null; this.log = o.log ?? (() => {});
    if (!this.dir) return;
    try { mkdirSync(this.dir, { recursive: true }); for (const f of readdirSync(this.dir)) if (/^voz-.*\.(webm|ogg|mp4)$/.test(f)) this.total += statSync(join(this.dir, f)).size; }
    catch (e) { this.log(`[qa] no puedo usar la carpeta de voz: ${String((e as Error)?.message ?? e)}`); }
  }

  /** `POST /qa/voz`: returns false when the route is not ours (the dispatcher goes on); true once it answers. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    if (path !== "/qa/voz" || method !== "POST" || !this.o.qa) return false; // QA off: the route does not exist
    const responder = (status: number, body: Record<string, unknown>, extra: Record<string, string> = {}) => {
      if (status >= 400) this.stats.rechazados++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra });
      res.end(JSON.stringify(body));
    };
    const cortar = (status: number, error: string) => { // answer without reading the rest of the body, then close
      this.stats.rechazados++;
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", connection: "close" });
      res.end(JSON.stringify({ error }), () => req.destroy());
    };
    if (!this.dir) { responder(405, { error: "This server keeps no sessions folder, so it cannot keep QA voice." }, { allow: "GET" }); return true; }
    const token = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ""))?.[1] ?? "";
    const q = token ? this.o.quien(token) : null;
    if (!q) { responder(401, { error: "Your guest ticket is missing: enter the world before sending voice." }, { "www-authenticate": "Bearer" }); return true; }
    const tipo = tipoDeVoz(req.headers["content-type"]);
    if (!tipo) { responder(415, { error: "Send the voice piece as audio/webm, audio/ogg or audio/mp4." }); return true; }
    const tope = (this.o.topeMB ?? VOZ_QA_MAX_MB) * MB, dicho = Number(req.headers["content-length"] ?? NaN);
    if (dicho > tope) { cortar(413, `A voice piece is at most ${tope / MB} MB.`); return true; }
    if (this.enCurso >= (this.o.alaVez ?? VOZ_QA_A_LA_VEZ)) { responder(503, { error: "Other voice pieces are arriving; try again in a few seconds." }, { "retry-after": "5" }); return true; }
    const ip = this.o.ip(req);
    if (ip !== null && this.porIp.has(ip)) { responder(429, { error: "One voice piece at a time from your address: wait for the one in flight." }, { "retry-after": "5" }); return true; }

    this.enCurso++; if (ip !== null) this.porIp.add(ip);
    let libre = false, cortado = false, n = 0;
    const soltar = () => { if (!libre) { libre = true; this.enCurso--; if (ip !== null) this.porIp.delete(ip); } };
    res.on("close", soltar); // answered, or the page went away
    const trozos: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      if (cortado) return;
      n += c.length;
      if (n > tope) { cortado = true; trozos.length = 0; cortar(413, `A voice piece is at most ${tope / MB} MB.`); return; }
      trozos.push(c);
    });
    req.on("error", () => { cortado = true; }); // the page went away mid-upload: nothing is kept
    req.on("end", () => {
      if (cortado) return;
      const recibido = (this.o.ahora ?? Date.now)(), segundos = segundosDichos(req.headers["x-voz-segundos"]);
      const inicio = inicioAcotado(req.headers["x-voz-inicio"], recibido, segundos);
      void this.guardar(tipo, Buffer.concat(trozos, n), segundos, inicio, q).then(([status, body]) => responder(status, body));
    });
    return true;
  }

  private async guardar(tipo: TipoVoz, bytes: Buffer, segundos: number, inicio: number, q: QuienVoz): Promise<[number, Record<string, unknown>]> {
    if (bytes.length === 0) return [422, { error: "The voice piece is empty." }];
    if (!vozValida(tipo, bytes)) return [422, { error: `The bytes do not look like a ${tipo} file.` }];
    const total = (this.o.totalMB ?? VOZ_QA_TOTAL_MB) * MB;
    if (this.total + bytes.length > total) return [507, { error: `The world already holds ${total / MB} MB of QA voice: take it out of the sessions folder first.` }];
    const dir = this.dir!, fichero = nombreDeVoz(inicio, tipo, randomBytes(2).toString("hex")), tmp = join(dir, `.subiendo-${randomBytes(6).toString("hex")}`);
    this.total += bytes.length; // reserved before writing: two at once never pass the total
    try { await writeFile(tmp, bytes); await rename(tmp, join(dir, fichero)); }
    catch (e) {
      this.total -= bytes.length; await unlink(tmp).catch(() => {});
      this.log(`[qa] no puedo guardar un trozo de voz: ${String((e as Error)?.message ?? e)}`);
      return [500, { error: "The server could not keep the voice piece; tell whoever runs it." }];
    }
    this.stats.guardados++; this.stats.bytes += bytes.length;
    const iso = new Date(inicio).toISOString();
    try { this.o.apuntar(q.entity, { fichero, tipo, bytes: bytes.length, inicio: iso, segundos }); } catch { /* the piece is safe; the line is a nicety */ }
    this.log(`[qa] voz guardada: ${fichero} (${bytes.length} bytes)`);
    return [201, { fichero, tipo, bytes: bytes.length, inicio: iso, segundos }];
  }
}
