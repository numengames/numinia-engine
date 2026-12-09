// clips-qa: the clips a tester records with the Graboso inside a world running in QA mode (MOTOR_QA=1) are kept by the server.
//   POST /qa/clip   the bytes of one finished clip (video/webm or video/mp4) as the body; `x-clip-segundos` says how long the page
//   thinks it is (a claim: clamped, written as such). Nothing records by itself: the tester presses «Grabar» in the world.
// The door follows the other uploads (subidas.ts) with QA's own rules:
//   - QA mode off → 404 as if the route did not exist (a normal world never takes a clip);
//   - the page proves who it is with its guest token (401 without a valid one); no building permission is asked: a tester may not build;
//   - only webm / mp4 (415), each up to CLIP_QA_MAX_MB (413), all clips together up to CLIPS_QA_TOTAL_MB (507), the first bytes must
//     look like a webm (EBML) or an mp4 (ftyp) (422); CLIPS_QA_A_LA_VEZ at once (503) and ONE at once per network address (429);
//   - the client chooses nothing but the bytes: the file name is made here (UTC time + random suffix, never a path from the client);
//     it goes to <sesiones>/clips/ written under a temporary name and renamed (never half a file);
//   - one telemetry line `k: "clip"` in sesiones-<day>.jsonl: file name, bytes, kind, the seconds the page claimed, the session id,
//     the device class of that session's entry and where the player stood. Never an IP, a name or a disk path.
// Layers: server only. Pure parts (`clipValido`, `nombreDeClip`) are exported for tests.
import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

const MB = 1024 * 1024;
/** The biggest clip accepted (MB). The Graboso's cap is 60 s at 4 Mbit/s (~30 MB): twice that is room for a better encoder. limits.json `qa_clip_max_mb`. */
export const CLIP_QA_MAX_MB = 64;
/** All the clips of a world together (MB): a QA session of hours fits; past it the server says so instead of filling the disk. limits.json `qa_clips_total_mb`. */
export const CLIPS_QA_TOTAL_MB = 2048;
/** Clips being received at once, all addresses together (each is held whole in memory until checked). */
export const CLIPS_QA_A_LA_VEZ = 2;
/** The page's claim of seconds is clamped to this (the Graboso never goes over 60). */
export const CLIP_QA_SEGUNDOS_MAX = 120;
export const CARPETA_CLIPS = "clips";

export type TipoClip = "webm" | "mp4";

/** webm = EBML header (1A 45 DF A3); mp4 = «ftyp» box at byte 4. The content-type must agree. Pure. */
export function clipValido(tipo: TipoClip, b: Uint8Array): boolean {
  if (tipo === "webm") return b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  return b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}

/** `webm` / `mp4` from a Content-Type header (parameters such as codecs are ignored), or null. */
export function tipoDeContenido(ct: string | undefined): TipoClip | null {
  const t = String(ct ?? "").split(";")[0]!.trim().toLowerCase();
  return t === "video/webm" ? "webm" : t === "video/mp4" ? "mp4" : null;
}

/** clip-AAAA-MM-DD-HH-MM-SS-xxxx.webm in UTC; the suffix keeps two clips of the same second apart. */
export function nombreDeClip(fecha: Date, tipo: TipoClip, sufijo: string): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `clip-${fecha.getUTCFullYear()}-${p(fecha.getUTCMonth() + 1)}-${p(fecha.getUTCDate())}-${p(fecha.getUTCHours())}-${p(fecha.getUTCMinutes())}-${p(fecha.getUTCSeconds())}-${sufijo}.${tipo}`;
}

/** The seconds a page claims, as a number 0..CLIP_QA_SEGUNDOS_MAX with one decimal; 0 when it is not a number. */
export function segundosDichos(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) ? Math.round(Math.min(CLIP_QA_SEGUNDOS_MAX, Math.max(0, n)) * 10) / 10 : 0;
}

export type QuienClip = { id: string; entity: number };
export type OpcionesClipsQA = {
  qa: boolean;                                            // the server allows QA mode (MOTOR_QA=1)
  dir: string | null;                                     // <sesiones folder>/clips; null = this server keeps no sessions (405)
  quien(token: string): QuienClip | null;                 // the guest behind a ticket (entity -1 when not connected)
  ip(req: IncomingMessage): string | null;                // the address a connection counts under (null = local, never capped)
  apuntar(entity: number, datos: Record<string, unknown>): void; // the telemetry line (Sesiones.clip)
  topeMB?: number; totalMB?: number; alaVez?: number;     // tests: smaller caps
  log?: (line: string) => void;
};

export class ClipsQA {
  readonly dir: string | null;
  readonly stats = { guardados: 0, rechazados: 0, bytes: 0 };
  private readonly o: OpcionesClipsQA;
  private readonly log: (l: string) => void;
  private enCurso = 0;
  private readonly porIp = new Set<string>();
  private total = 0; // bytes already in the folder

  constructor(o: OpcionesClipsQA) {
    this.o = o; this.dir = o.qa ? o.dir : null; this.log = o.log ?? (() => {});
    if (!this.dir) return;
    try { mkdirSync(this.dir, { recursive: true }); for (const f of readdirSync(this.dir)) if (/^clip-.*\.(webm|mp4)$/.test(f)) this.total += statSync(join(this.dir, f)).size; }
    catch (e) { this.log(`[qa] no puedo usar la carpeta de clips: ${String((e as Error)?.message ?? e)}`); }
  }

  /** `POST /qa/clip`: returns false when the route is not ours (the dispatcher goes on); true once it answers. */
  atender(method: string, path: string, req: IncomingMessage, res: ServerResponse): boolean {
    if (path !== "/qa/clip" || method !== "POST" || !this.o.qa) return false; // QA off: the route does not exist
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
    if (!this.dir) { responder(405, { error: "This server keeps no sessions folder, so it cannot keep QA clips." }, { allow: "GET" }); return true; }
    const token = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization ?? ""))?.[1] ?? "";
    const q = token ? this.o.quien(token) : null;
    if (!q) { responder(401, { error: "Your guest ticket is missing: enter the world before sending a clip." }, { "www-authenticate": "Bearer" }); return true; }
    const tipo = tipoDeContenido(req.headers["content-type"]);
    if (!tipo) { responder(415, { error: "Send the clip as video/webm or video/mp4." }); return true; }
    const tope = (this.o.topeMB ?? CLIP_QA_MAX_MB) * MB, dicho = Number(req.headers["content-length"] ?? NaN);
    if (dicho > tope) { cortar(413, `A clip is at most ${tope / MB} MB.`); return true; }
    if (this.enCurso >= (this.o.alaVez ?? CLIPS_QA_A_LA_VEZ)) { responder(503, { error: "Other clips are arriving; try again in a few seconds." }, { "retry-after": "5" }); return true; }
    const ip = this.o.ip(req);
    if (ip !== null && this.porIp.has(ip)) { responder(429, { error: "One clip at a time from your address: wait for the one in flight." }, { "retry-after": "5" }); return true; }

    this.enCurso++; if (ip !== null) this.porIp.add(ip);
    let libre = false, cortado = false, n = 0;
    const soltar = () => { if (!libre) { libre = true; this.enCurso--; if (ip !== null) this.porIp.delete(ip); } };
    res.on("close", soltar); // answered, or the page went away
    const trozos: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      if (cortado) return;
      n += c.length;
      if (n > tope) { cortado = true; trozos.length = 0; cortar(413, `A clip is at most ${tope / MB} MB.`); return; }
      trozos.push(c);
    });
    req.on("error", () => { cortado = true; }); // the page went away mid-upload: nothing is kept
    req.on("end", () => {
      if (cortado) return;
      const segundos = segundosDichos(req.headers["x-clip-segundos"]);
      void this.guardar(tipo, Buffer.concat(trozos, n), segundos, q).then(([status, body]) => responder(status, body));
    });
    return true;
  }

  private async guardar(tipo: TipoClip, bytes: Buffer, segundos: number, q: QuienClip): Promise<[number, Record<string, unknown>]> {
    if (bytes.length === 0) return [422, { error: "The clip is empty." }];
    if (!clipValido(tipo, bytes)) return [422, { error: `The bytes do not look like a ${tipo} file.` }];
    const total = (this.o.totalMB ?? CLIPS_QA_TOTAL_MB) * MB;
    if (this.total + bytes.length > total) return [507, { error: `The world already holds ${total / MB} MB of QA clips: take them out of the sessions folder first.` }];
    const dir = this.dir!, fichero = nombreDeClip(new Date(), tipo, randomBytes(2).toString("hex")), tmp = join(dir, `.subiendo-${randomBytes(6).toString("hex")}`);
    this.total += bytes.length; // reserved before writing: two at once never pass the total
    try { await writeFile(tmp, bytes); await rename(tmp, join(dir, fichero)); }
    catch (e) {
      this.total -= bytes.length; await unlink(tmp).catch(() => {});
      this.log(`[qa] no puedo guardar un clip: ${String((e as Error)?.message ?? e)}`);
      return [500, { error: "The server could not keep the clip; tell whoever runs it." }];
    }
    this.stats.guardados++; this.stats.bytes += bytes.length;
    try { this.o.apuntar(q.entity, { fichero, tipo, bytes: bytes.length, segundos }); } catch { /* the clip is safe; the line is a nicety */ }
    this.log(`[qa] clip guardado: ${fichero} (${bytes.length} bytes)`);
    return [201, { fichero, tipo, bytes: bytes.length, segundos }];
  }
}
