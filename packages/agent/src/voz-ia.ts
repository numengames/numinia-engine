// voz-ia (IA2): what an AI on the MCP bridge needs to be HEARD, not only read. Pure functions, no `node:` (the bridge also runs on
// hosts without Node): the speech engine (TTS) is injected by whoever builds the bridge (`VozTTS`, option `voz` of PuenteMundo);
// this file turns its audio into the frames the world already carries (net/voz.ts: type 11, codec 2 = µ-law 16 kHz mono, 20 ms frames).
//
// The contract of a `VozTTS`: it receives PLAIN text (no markup, one line) and returns the whole utterance as mono PCM at 16 000 Hz,
// either `Int16Array` (samples -32768..32767) or `Float32Array` (samples -1..1; clamped). Silence at the ends is fine. It may reject:
// the bridge then keeps the written line (the accessible twin is always sent) and tells the AI the voice failed.
import { aMulaw, VOZ_TRAMAS_S, VOZ_TRAMA_MAX } from "../../net/src/index.ts";

export type VozTTS = (texto: string) => Promise<Int16Array | Float32Array>;

/** The sample rate every voice frame of the world has (µ-law, mono). */
export const VOZ_HZ = 16_000;
/** One frame = 20 ms = 320 samples = 320 bytes of µ-law (net/voz.ts VOZ_TRAMA_MAX allows up to 700). */
export const TRAMA_MS = 20, TRAMA_MUESTRAS = (VOZ_HZ * TRAMA_MS) / 1000;
/** The bridge sends one frame per 20 ms: 50 a second, always below what the server accepts (VOZ_TRAMAS_S = 60). */
export const HABLAR_TRAMAS_S = 1000 / TRAMA_MS;
/** One `hablar` call speaks at most this many seconds (the rest is cut and the AI is told): a voice is a sentence, not a lecture. */
export const HABLAR_MAX_S = 20;
/** µ-law of a zero sample: the padding of the last frame. */
const SILENCIO = aMulaw(0);

if (HABLAR_TRAMAS_S > VOZ_TRAMAS_S || TRAMA_MUESTRAS > VOZ_TRAMA_MAX) throw new Error("voz-ia: the pacing or the frame size is outside what the world accepts (net/voz.ts)");

/** The text as a voice should read it: no tags, no markdown marks, links as their label, one line. The written twin gets the same text. */
export function textoPlano(t: string): string {
  return t
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[A-Za-z][^>]*>/g, " ")        // tags only: «3 < 5» stays
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")      // image → its alt
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")       // link → its label
    .replace(/`{1,3}/g, "")
    .replace(/(^|\s)#{1,6}\s+/g, "$1")
    .replace(/(^|\s)>\s+/g, "$1")
    .replace(/[*_~]{1,3}(?=\S)([^*_~]*?\S)[*_~]{1,3}/g, "$1")
    .replace(/[*~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** PCM of any of the two accepted shapes as 16-bit integers (floats clamped to -1..1). */
export function aPcm16(pcm: Int16Array | Float32Array): Int16Array {
  if (pcm instanceof Int16Array) return pcm;
  const out = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) { const v = pcm[i]; out[i] = Number.isFinite(v) ? Math.round(Math.max(-1, Math.min(1, v)) * 32767) : 0; }
  return out;
}

/** The utterance as µ-law frames of 320 bytes (the last one padded with silence), at most `maxS` seconds; `cortada` says the rest was dropped. */
export function tramasMulaw(pcm: Int16Array | Float32Array, maxS = HABLAR_MAX_S): { tramas: Uint8Array[]; cortada: boolean; segundos: number } {
  const p = aPcm16(pcm), maxMuestras = Math.floor(maxS * VOZ_HZ), cortada = p.length > maxMuestras, n = Math.min(p.length, maxMuestras);
  const tramas: Uint8Array[] = [];
  for (let i = 0; i < n; i += TRAMA_MUESTRAS) {
    const t = new Uint8Array(TRAMA_MUESTRAS).fill(SILENCIO);
    for (let j = 0; j < TRAMA_MUESTRAS && i + j < n; j++) t[j] = aMulaw(p[i + j]);
    tramas.push(t);
  }
  return { tramas, cortada, segundos: n / VOZ_HZ };
}

/** What a local speech command writes → PCM at 16 kHz mono. Raw bytes are read as s16le 16 kHz mono; a WAV (RIFF) is read by its header:
 * 16-bit integer or 32-bit float, any number of channels (averaged), and a rate that is 8 000 Hz (doubled) or a multiple of 16 000 Hz
 * (averaged down): anything else is refused with a text that says what to change. Never throws: `{ error }` instead. */
export function pcmDeSalida(b: Uint8Array): { pcm: Int16Array } | { error: string } {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (o: number) => String.fromCharCode(...b.subarray(o, o + 4));
  if (b.length >= 12 && tag(0) === "RIFF" && tag(8) === "WAVE") {
    let fmt: { formato: number; canales: number; hz: number; bits: number } | null = null;
    let datos: { desde: number; hasta: number } | null = null;
    for (let o = 12; o + 8 <= b.length;) {
      const id = tag(o); let tam = dv.getUint32(o + 4, true); const ini = o + 8;
      if (id === "fmt " && ini + 16 <= b.length) fmt = { formato: dv.getUint16(ini, true), canales: dv.getUint16(ini + 2, true), hz: dv.getUint32(ini + 4, true), bits: dv.getUint16(ini + 14, true) };
      if (id === "data") { if (tam === 0 || tam === 0xffffffff || ini + tam > b.length) tam = b.length - ini; datos = { desde: ini, hasta: ini + tam }; break; } // a streamed WAV says 0 or 0xFFFFFFFF
      o = ini + tam + (tam & 1);
    }
    if (!fmt || !datos) return { error: "la salida es un WAV sin cabecera «fmt » o sin «data»: usa un WAV completo o PCM crudo s16le de 16 kHz mono" };
    const { formato, canales, hz, bits } = fmt;
    const entero = (formato === 1 || formato === 0xfffe) && bits === 16, flotante = formato === 3 && bits === 32;
    if (!entero && !flotante) return { error: `el WAV es de formato ${formato} a ${bits} bits: el puente lee 16 bits enteros o 32 bits flotantes (pídele al motor de voz s16le)` };
    if (canales < 1 || canales > 8) return { error: `el WAV tiene ${canales} canales: usa 1 (mono)` };
    const paso = bits / 8, marcos = Math.floor((datos.hasta - datos.desde) / (paso * canales));
    const mono = new Float32Array(marcos);
    for (let i = 0; i < marcos; i++) {
      let s = 0;
      for (let c = 0; c < canales; c++) { const p = datos.desde + (i * canales + c) * paso; s += entero ? dv.getInt16(p, true) / 32768 : dv.getFloat32(p, true); }
      mono[i] = s / canales;
    }
    let salida: Float32Array;
    if (hz === VOZ_HZ) salida = mono;
    else if (hz === VOZ_HZ / 2) { salida = new Float32Array(marcos * 2); for (let i = 0; i < marcos; i++) { const a = mono[i], z = i + 1 < marcos ? mono[i + 1] : a; salida[2 * i] = a; salida[2 * i + 1] = (a + z) / 2; } }
    else if (hz > VOZ_HZ && hz % VOZ_HZ === 0) { const k = hz / VOZ_HZ, n = Math.floor(marcos / k); salida = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += mono[i * k + j]; salida[i] = s / k; } }
    else return { error: `el WAV es de ${hz} Hz: el puente necesita 16 000 Hz (o 8 000, o un múltiplo de 16 000); configura el motor de voz a 16 kHz` };
    return { pcm: aPcm16(salida) };
  }
  const pares = b.length >> 1, pcm = new Int16Array(pares);
  for (let i = 0; i < pares; i++) pcm[i] = dv.getInt16(i * 2, true);
  return { pcm };
}
