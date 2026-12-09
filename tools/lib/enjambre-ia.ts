// enjambre-ia (pure parts): the recipe of «many AIs in one world», without any network or clock.
// tools/enjambre-ia.ts wires these to a real server; test/enjambre-ia.test.ts checks them alone.
//   - seeded randomness (a run repeats: same seed → same agents, same keys, same choices),
//   - the pace of a human-speed agent (one action every 2–5 s),
//   - the scripted echo brain: look → walk → say, in a loop,
//   - the keys of the throwaway agents (derived from the seed, so a world prepared once can be measured again),
//   - the shape of the JSON report.
// No `Math.random`, no `Date` here: everything that varies comes in as an argument.
import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import type { KeyObject } from "node:crypto";

export const RITMO_MIN_MS = 2000, RITMO_MAX_MS = 5000; // one action every 2–5 s: a person's pace, not a bot's
export const PASEO_MIN_M = 4, PASEO_MAX_M = 15;        // a walk stays well inside the bridge's 20 m per `ir_a`
export const FRASE_MAX = 60;                           // an echoed line is cut here (the world caps chat at 190)
export const PREFIJO_ID = "enjambre-";
export const PASOS = ["mirar", "ir_a", "decir"] as const;
export type Paso = (typeof PASOS)[number];

/** mulberry32: a small seeded generator, [0, 1). The same seed gives the same sequence on every machine. */
export function rngSembrado(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed of agent `i` in a run seeded `semilla`: a hash, so neighbouring agents do not move in step. */
export function semillaDeAgente(semilla: number, i: number): number {
  return createHash("sha256").update(`enjambre-ia:${semilla}:${i}`).digest().readUInt32BE(0);
}

/** `enjambre-0001`: 2–24 characters, a–z 0–9 and hyphen, as the world's door asks (AGENTE_ID). */
export const idDeAgente = (i: number): string => `${PREFIJO_ID}${String(i + 1).padStart(4, "0")}`;
export const nombreDeAgente = (i: number): string => `Enjambre ${String(i + 1).padStart(4, "0")}`;

/** The pause before the next action: whole milliseconds in [RITMO_MIN_MS, RITMO_MAX_MS]. */
export const ritmoMs = (rng: () => number): number => RITMO_MIN_MS + Math.floor(rng() * (RITMO_MAX_MS - RITMO_MIN_MS + 1));

// PKCS#8 prefix of an Ed25519 private key: the 32-byte seed follows it.
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");

/** A throwaway Ed25519 key for agent `i`, derived from the run's seed. Test worlds only: the key is public by construction. */
export function claveDeAgente(semilla: number, i: number): KeyObject {
  const seed = createHash("sha256").update(`enjambre-ia-clave:${semilla}:${i}`).digest();
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: "der", type: "pkcs8" });
}

/** What an agent perceives, as little as the brain needs. */
export type Vista = { x: number; z: number; oido: string | null };
/** One decision: the bridge's tool and its arguments. */
export type Decision = { herramienta: Paso; args: Record<string, unknown> };

const SALUDOS = ["hola", "qué tal", "por aquí todo bien", "voy a dar una vuelta", "me gusta este sitio", "alguien más por aquí"] as const;

/** The echo brain: look → walk → say, one step per call, round and round. Pure: the same seed and the same views give the same decisions. */
export function cerebroEco(rng: () => number): (v: Vista) => Decision {
  let n = 0;
  return (v) => {
    const paso = PASOS[n++ % PASOS.length];
    if (paso === "mirar") return { herramienta: "mirar", args: {} };
    if (paso === "ir_a") {
      const ang = rng() * 2 * Math.PI, d = PASEO_MIN_M + rng() * (PASEO_MAX_M - PASEO_MIN_M);
      return { herramienta: "ir_a", args: { x: Math.round((v.x + Math.sin(ang) * d) * 10) / 10, z: Math.round((v.z + Math.cos(ang) * d) * 10) / 10 } };
    }
    return { herramienta: "decir", args: { texto: eco(v.oido, rng), canal: "cerca" } };
  };
}

/** What it says: the last line it heard, cut and marked once as an echo (never «eco: eco: …»), or a greeting from a short list. */
export function eco(oido: string | null, rng: () => number): string {
  const limpio = (oido ?? "").replace(/^(eco:\s*)+/i, "").replace(/\s+/g, " ").trim();
  if (limpio.length >= 2 && !limpio.startsWith("/")) return `eco: ${limpio.slice(0, FRASE_MAX)}`;
  return SALUDOS[Math.floor(rng() * SALUDOS.length)];
}

export const redondea = (x: number, dec = 2): number => { const k = 10 ** dec; return Math.round(x * k) / k; };

/** What one metrics window of the server says (the subset the report reads; `GET /metrics`). */
export type VentanaServidor = {
  conectados: number; bytesEnviados: number; tickMs: { p50: number; p99: number; peor: number };
  respuestaTickMs?: { p99: number };
  proceso?: { cpuPct: number; anfitrion: { cpuPct: number; stealPct: number } | null; esperaCpu?: { pct: number } | null };
  memoriaMB: { rss: number };
};
export type Muestra = { t: number; m: VentanaServidor };

const mediana = (xs: number[]): number => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const maximo = (xs: number[]): number => (xs.length ? Math.max(...xs) : 0);

export type EntradaInforme = {
  n: number; secs: number; calentamientoS: number; semilla: number;
  muestras: readonly Muestra[];          // server windows, t = seconds since the run began
  dentro: number;                        // agents that got in
  fallaron: number; primerError: string; // agents that never got in, and why (the first one)
  caidos: number;                        // agents that were let go after being in
  acciones: Record<string, number>;      // tool calls that went well, by tool
  errores: Record<string, number>;       // tool calls that failed, by tool
  bytesRx: number; bytesTx: number;      // what the agents received / sent during the steady window
  ventanaS: number;                      // length of that window
  bucleAgentesP99Ms: number;             // the agents' own event-loop delay: if it is high, the measurement is of the generator
  carga: string;                         // `uptime` text, or ""
};

/** The JSON report. Shape fixed on purpose: a number you cannot find twice is a number you cannot compare. */
export function armarInforme(e: EntradaInforme) {
  const estable = e.muestras.filter((s) => s.t >= e.calentamientoS).map((s) => s.m);
  const num = (f: (m: VentanaServidor) => number | undefined): number[] => estable.map(f).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  const tramo = e.muestras.filter((s) => s.t >= e.calentamientoS), primero = tramo[0], ultimo = tramo.at(-1);
  const segServidor = primero && ultimo ? ultimo.t - primero.t : 0; // the server's own counter is read between its first and last window
  const bytesServidor = primero && ultimo && segServidor > 0 ? Math.max(0, ultimo.m.bytesEnviados - primero.m.bytesEnviados) : null;
  const porAgenteS = (b: number, s = e.ventanaS) => (e.dentro > 0 && s > 0 ? redondea(b / e.dentro / s, 1) : 0);
  const acciones = Object.values(e.acciones).reduce((a, b) => a + b, 0), errores = Object.values(e.errores).reduce((a, b) => a + b, 0);
  const steal = maximo(num((m) => m.proceso?.anfitrion?.stealPct)), espera = num((m) => m.proceso?.esperaCpu?.pct);
  const avisos: string[] = [];
  if (steal > 2) avisos.push(`steal ${redondea(steal)} % > 2 %: the number is the neighbours', not the engine's`);
  if (espera.length && maximo(espera) > 2) avisos.push(`CPU wait ${redondea(maximo(espera))} % > 2 %: another process had the server's core`);
  if (e.bucleAgentesP99Ms > 20) avisos.push(`agents' event loop p99 ${redondea(e.bucleAgentesP99Ms)} ms > 20 ms: the generator is the bottleneck`);
  if (e.dentro < e.n) avisos.push(`only ${e.dentro} of ${e.n} agents got in`);
  if (estable.length === 0) avisos.push("no server window after the warm-up: no server numbers");
  return {
    esquema: "enjambre-ia@1",
    pedidos: e.n, dentro: e.dentro, fallaron: e.fallaron, caidos: e.caidos, primerError: e.primerError,
    semilla: e.semilla, segundos: e.secs, calentamientoS: e.calentamientoS, ventanaS: redondea(e.ventanaS, 1),
    servidor: {
      ventanas: estable.length,
      tickP50Ms: redondea(mediana(num((m) => m.tickMs.p50))),
      tickP99Ms: redondea(mediana(num((m) => m.tickMs.p99))),
      tickP99PeorMs: redondea(maximo(num((m) => m.tickMs.p99))),
      respuestaP99Ms: redondea(mediana(num((m) => m.respuestaTickMs?.p99))),
      cpuProcesoPct: redondea(mediana(num((m) => m.proceso?.cpuPct))),
      stealMaxPct: redondea(steal),
      rssMaxMB: redondea(maximo(num((m) => m.memoriaMB.rss))),
      bytesPorAgenteS: bytesServidor === null ? null : porAgenteS(bytesServidor, segServidor),
    },
    agentes: {
      bytesRecibidosPorAgenteS: porAgenteS(e.bytesRx), bytesEnviadosPorAgenteS: porAgenteS(e.bytesTx),
      accionesPorAgenteS: e.dentro > 0 && e.ventanaS > 0 ? redondea(acciones / e.dentro / e.ventanaS, 3) : 0,
      acciones: e.acciones, errores: e.errores, fallosTotal: errores + e.fallaron + e.caidos, bucleP99Ms: redondea(e.bucleAgentesP99Ms),
    },
    carga: e.carga,
    fiable: avisos.length === 0,
    avisos,
  };
}
export type Informe = ReturnType<typeof armarInforme>;

/** The agente@1 file of agent `i` (what aventura/agentes/<id>.json holds): the public key only. */
export function ficheroDeAgente(semilla: number, i: number): { formato: "agente@1"; id: string; nombre: string; responsable: string; clave: string; presencia: "a-demanda" } {
  const x = (createPublicKey(claveDeAgente(semilla, i)).export({ format: "jwk" }) as { x: string }).x;
  return { formato: "agente@1", id: idDeAgente(i), nombre: nombreDeAgente(i), responsable: "enjambre-ia (load test, throwaway)", clave: `ed25519:${x}`, presencia: "a-demanda" };
}
