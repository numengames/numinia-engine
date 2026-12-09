// voz-cmd (IA2, Node only — the bridge itself never imports this; tools/mcp-mundo.ts plugs it in): a local speech command as the bridge's voice.
// The command is the owner's own program (a text-to-speech they installed). It runs through the shell, gets the PLAIN text on stdin (never in
// the command line: nothing a person wrote can become a shell word), and writes on stdout either raw s16le PCM at 16 kHz mono or a WAV;
// voz-ia.ts `pcmDeSalida` reads both and converts the easy rates (8 000 Hz, multiples of 16 000 Hz). Anything else is an error that says what to change.
import { spawn } from "node:child_process";
import { pcmDeSalida } from "./voz-ia.ts";
import type { VozTTS } from "./voz-ia.ts";

/** A speech command that takes longer than this is killed (a sentence is a few seconds of work). */
export const VOZ_CMD_TIMEOUT_MS = 30_000;
/** Largest output read (bytes): 20 s of 48 kHz stereo float is ~7.7 MB; more is a runaway program. */
export const VOZ_CMD_MAX_BYTES = 16 * 1024 * 1024;

export function vozDeComando(cmd: string, o: { timeoutMs?: number; maxBytes?: number } = {}): VozTTS {
  const timeoutMs = o.timeoutMs ?? VOZ_CMD_TIMEOUT_MS, maxBytes = o.maxBytes ?? VOZ_CMD_MAX_BYTES;
  return (texto) => new Promise((ok, mal) => {
    const hijo = spawn(cmd, { shell: true, stdio: ["pipe", "pipe", "pipe"] });
    const trozos: Buffer[] = []; let bytes = 0, errores = "", fin = false;
    const acabar = (f: () => void) => { if (fin) return; fin = true; clearTimeout(reloj); f(); };
    const reloj = setTimeout(() => { hijo.kill("SIGKILL"); acabar(() => mal(new Error(`el comando de voz tardó más de ${Math.round(timeoutMs / 1000)} s`))); }, timeoutMs);
    hijo.stdout.on("data", (d: Buffer) => {
      bytes += d.length;
      if (bytes > maxBytes) { hijo.kill("SIGKILL"); acabar(() => mal(new Error(`el comando de voz escribió más de ${maxBytes >> 20} MB`))); return; }
      trozos.push(d);
    });
    hijo.stderr.on("data", (d: Buffer) => { errores = (errores + d.toString("utf8")).slice(-300); });
    hijo.on("error", (e) => acabar(() => mal(new Error(`no pude lanzar el comando de voz: ${e.message}`))));
    hijo.stdin.on("error", () => { /* the program closed its input early: its exit tells why */ });
    hijo.on("close", (code) => acabar(() => {
      if (code !== 0) return mal(new Error(`el comando de voz terminó con código ${code}${errores.trim() ? `: ${errores.trim().replace(/\s+/g, " ")}` : ""}`));
      const r = pcmDeSalida(Buffer.concat(trozos));
      if ("error" in r) return mal(new Error(r.error));
      ok(r.pcm);
    }));
    hijo.stdin.end(`${texto}\n`);
  });
}
