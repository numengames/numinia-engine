// enjambre-ia: a repeatable recipe that puts N AI agents in ONE world and measures it (mission M-12, groundwork).
// The agents come in by the door every outside AI uses (ADR-080): `PuenteMundo` (packages/agent), the bridge's own
// tools `mirar`, `ir_a` and `decir`, an a2 ticket signed per connection, no browser. Each one runs a scripted echo
// brain — look → walk → say, forever — at a human pace (one action every 2–5 s, seeded, so a run repeats).
// Open loop: an agent never waits for the world to answer before its next pause. No model is ever called.
//
//   nice -n 19 taskset -c 7-9 node tools/enjambre-ia.ts --n 50 --secs 30 --puerto 9680 --cpus-servidor 6
//
// Starts its own server (packages/server/src/main.ts) on a throwaway world folder (seeded like a new world, plus one
// agente@1 file per agent), or points at one you started:
//   node tools/enjambre-ia.ts --n 200 --mundo /tmp/mundo-enj --preparar          (writes the world and the agents, stops)
//   MOTOR_MUNDO=/tmp/mundo-enj PORT=9680 node packages/server/src/main.ts &       (your server, on your port)
//   node tools/enjambre-ia.ts --n 200 --mundo /tmp/mundo-enj --url ws://127.0.0.1:9680 --metrics http://127.0.0.1:9680/metrics
// Options: --n <agents, default 50> · --secs <steady window, 1–30, default 30> · --calentamiento <s, default 8> ·
//   --semilla <int, default 1> · --puerto <own server's port; env PORT; default 8791> · --cpus-servidor <taskset list for the server> ·
//   --mundo <world folder, default a new one under TMPDIR> · --salida <file for the JSON report> · --lote <agents joining per half second, default 20>
// stdout = the JSON report (one line, shape `enjambre-ia@1`, tools/lib/enjambre-ia.ts); progress goes to stderr.
// Keys are derived from the seed and public by construction: use it on throwaway worlds only, never on a real one.
import { spawn, execFileSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { webSocketClient } from "../packages/net/src/index.ts";
import { firmarBillete } from "../packages/agent/src/llave.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { carpetaMundo, sembrar } from "../packages/server/src/mundo-carpeta.ts";
import { AGENTES_CARPETA, validarAgente } from "../packages/server/src/aventura.ts";
import { armarInforme, cerebroEco, claveDeAgente, ficheroDeAgente, idDeAgente, ritmoMs, rngSembrado, semillaDeAgente } from "./lib/enjambre-ia.ts";
import type { Muestra, VentanaServidor, Vista } from "./lib/enjambre-ia.ts";

const argv = process.argv.slice(2);
const arg = (k: string, d: string): string => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
const log = (l: string) => process.stderr.write(`[enjambre-ia] ${l}\n`);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const entero = (k: string, d: number, min: number, max: number): number => {
  const v = Number(arg(k, String(d)));
  if (!Number.isInteger(v) || v < min || v > max) { log(`--${k} must be a whole number from ${min} to ${max}`); process.exit(2); }
  return v;
};

const n = entero("n", 50, 1, 2000), secs = entero("secs", 30, 1, 30), calentamientoS = entero("calentamiento", 8, 0, 60), semilla = entero("semilla", 1, 0, 2 ** 31);
const lote = entero("lote", 20, 1, 200), puerto = entero("puerto", Number(process.env.PORT ?? 8791), 1, 65535);
const urlDada = arg("url", ""), metricsDada = arg("metrics", ""), cpusServidor = arg("cpus-servidor", ""), salida = arg("salida", "");
if (urlDada && !arg("mundo", "")) { log("--url needs --mundo <the folder your server runs>: the agents' public keys are read from its aventura/agentes/"); process.exit(2); }
const raiz = arg("mundo", "") || mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "enjambre-ia-"));
const url = urlDada || `ws://127.0.0.1:${puerto}`;
const metricsUrl = metricsDada || (urlDada ? "" : `http://127.0.0.1:${puerto}/metrics`);

// 1. The world: a new one seeded like any new world, plus one agente@1 file (public key only) per agent.
const mundo = carpetaMundo(raiz);
sembrar(mundo);
mkdirSync(join(mundo.aventura, AGENTES_CARPETA), { recursive: true });
for (let i = 0; i < n; i++) {
  const f = ficheroDeAgente(semilla, i), v = validarAgente(f, `agentes/${f.id}.json`);
  if (!v.ok) { log(`agent ${f.id} does not validate: ${v.issues.map((x) => `${x.path}: ${x.message}`).join("; ")}`); process.exit(1); }
  writeFileSync(join(mundo.aventura, AGENTES_CARPETA, `${f.id}.json`), `${JSON.stringify(f, null, 2)}\n`);
}
log(`world ${raiz} · ${n} agents listed`);
if (argv.includes("--preparar")) { log("prepared; start your server on this world and run again with --url"); process.exit(0); }

// 2. The server (unless one was given): the real composition root, on its own port and, if asked, its own core.
let servidor: ChildProcess | null = null;
const apagar = () => { if (servidor && servidor.exitCode === null) servidor.kill("SIGTERM"); };
process.on("exit", apagar);
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { apagar(); process.exit(130); });
if (!urlDada) {
  const main = fileURLToPath(new URL("../packages/server/src/main.ts", import.meta.url));
  const env = { ...process.env, MOTOR_MUNDO: raiz, PORT: String(puerto), HOST: "127.0.0.1", STATS_MS: "60000" };
  servidor = cpusServidor ? spawn("taskset", ["-c", cpusServidor, process.execPath, main], { env, stdio: ["ignore", "pipe", "pipe"] }) : spawn(process.execPath, [main], { env, stdio: ["ignore", "pipe", "pipe"] });
  const cola: string[] = [];
  for (const flujo of [servidor.stdout, servidor.stderr]) flujo?.on("data", (d: Buffer) => { cola.push(String(d)); if (cola.length > 40) cola.shift(); });
  servidor.once("exit", (c) => { if (c !== null && c !== 0 && c !== 143) log(`server exited with ${c}:\n${cola.join("").slice(-1500)}`); });
  const hasta = Date.now() + 40_000;
  for (;;) {
    if (servidor.exitCode !== null) process.exit(1);
    try { if ((await fetch(`http://127.0.0.1:${puerto}/health`, { signal: AbortSignal.timeout(1000) })).ok) break; } catch { /* not up yet */ }
    if (Date.now() > hasta) { log("the server did not answer /health in 40 s"); process.exit(1); }
    await sleep(250);
  }
  log(`server up on ${puerto}${cpusServidor ? ` (cores ${cpusServidor})` : ""}`);
}

// 3. The agents: one bridge each, counting the bytes of its own socket.
let rx = 0, tx = 0;
const abrir = (u: string) => {
  const t = webSocketClient(u);
  return {
    opened: t.opened, closed: t.closed, close: () => t.close(), buffered: () => t.buffered?.() ?? 0,
    send: (b: Uint8Array, r: boolean) => { tx += b.length; t.send(b, r); },
    onMessage: (f: (b: Uint8Array) => void) => t.onMessage((b) => { rx += b.length; f(b); }),
    get sentBytes() { return t.sentBytes; },
  };
};
const hubo = new Set<string>(), caidos = new Set<string>(), errores: Record<string, number> = {}, acciones: Record<string, number> = {};
let primerError = "";
const puentes: PuenteMundo[] = [];
for (let i = 0; i < n; i++) {
  const id = idDeAgente(i), privada = claveDeAgente(semilla, i);
  puentes.push(new PuenteMundo({
    url, id, firmar: ({ id: ident, mundo, ahora }) => firmarBillete({ id: ident, privada, mundo, ahora }), abrir,
    log: (l) => { if (/vuelvo a probar/.test(l) && hubo.has(id)) caidos.add(id); else if (!primerError && /no me reconoce|no llego/.test(l)) primerError = l.slice(0, 200); },
  }));
}
const dentro = (p: PuenteMundo) => !!(p.conectado && p.cuerpo?.nombre && p.cuerpo.dentro());
const bucle = monitorEventLoopDelay({ resolution: 10 });
bucle.enable();

let parar = false;
async function vivir(i: number): Promise<void> {
  const p = puentes[i], rng = rngSembrado(semillaDeAgente(semilla, i)), pensar = cerebroEco(rng);
  const herramientas = new Map(p.herramientas().map((h) => [h.name, h]));
  await sleep(Math.floor(rng() * 5000)); // out of step with the others from the first action on
  while (!parar) {
    if (dentro(p)) {
      const c = p.cuerpo!, pos = c.posicion(), oida = [...p.oidas].reverse().find((o) => o.canal === "cerca" || o.canal === "zona");
      const vista: Vista = { x: pos.x, z: pos.z, oido: oida ? oida.texto : null };
      const d = pensar(vista);
      try { await herramientas.get(d.herramienta)!.ejecutar(d.args); acciones[d.herramienta] = (acciones[d.herramienta] ?? 0) + 1; }
      catch (e) { errores[d.herramienta] = (errores[d.herramienta] ?? 0) + 1; if (!primerError) primerError = `${d.herramienta}: ${(e as Error).message}`.slice(0, 200); }
    }
    await sleep(ritmoMs(rng));
  }
}

log(`joining ${n} agents (${lote} per half second)`);
for (let i = 0; i < n; i += lote) {
  for (let j = i; j < Math.min(n, i + lote); j++) puentes[j].arrancar();
  await sleep(500);
}
const limite = Date.now() + 30_000;
while (Date.now() < limite && puentes.some((p) => !dentro(p))) await sleep(250);
for (let i = 0; i < n; i++) if (dentro(puentes[i])) hubo.add(idDeAgente(i));
log(`${hubo.size} of ${n} agents are in`);
const vivos = puentes.map((_, i) => vivir(i));

// 4. Measure: poll /metrics every 2 s; the agents' bytes count from the end of the warm-up on.
const muestras: Muestra[] = [], t0 = performance.now();
const leer = async () => {
  if (!metricsUrl) return;
  try { muestras.push({ t: (performance.now() - t0) / 1000, m: (await (await fetch(metricsUrl, { signal: AbortSignal.timeout(3000) })).json()) as VentanaServidor }); }
  catch (e) { log(`no metrics: ${(e as Error).message}`); }
};
await leer();
const reloj = setInterval(() => void leer(), 2000);
await sleep(calentamientoS * 1000);
bucle.reset();
const rx0 = rx, tx0 = tx, inicio = performance.now(), acciones0 = { ...acciones }, errores0 = { ...errores };
await sleep(secs * 1000);
await leer();
const ventanaS = (performance.now() - inicio) / 1000, rxVentana = rx - rx0, txVentana = tx - tx0;
const diferencia = (ahora: Record<string, number>, antes: Record<string, number>) => Object.fromEntries(Object.entries(ahora).map(([k, v]) => [k, v - (antes[k] ?? 0)]).filter(([, v]) => (v as number) > 0));
clearInterval(reloj);
const bucleP99 = Math.max(0, bucle.percentile(99) / 1e6 - 10); // the monitor's own 10 ms resolution is not delay
bucle.disable();
for (let i = 0; i < n; i++) if (hubo.has(idDeAgente(i)) && !dentro(puentes[i])) caidos.add(idDeAgente(i));
parar = true;
for (const p of puentes) p.parar();
await Promise.race([Promise.all(vivos), sleep(6000)]);

let carga = "";
try { carga = execFileSync("uptime", { encoding: "utf8" }).trim(); } catch { /* no uptime on this machine */ }
const informe = armarInforme({
  n, secs, calentamientoS, semilla, muestras: muestras.map((s) => ({ ...s, t: s.t })), dentro: hubo.size, fallaron: n - hubo.size, primerError, caidos: caidos.size,
  acciones: diferencia(acciones, acciones0), errores: diferencia(errores, errores0), bytesRx: rxVentana, bytesTx: txVentana, ventanaS, bucleAgentesP99Ms: bucleP99, carga,
});
const texto = JSON.stringify(informe);
if (salida) writeFileSync(salida, `${JSON.stringify(informe, null, 2)}\n`);
process.stdout.write(`${texto}\n`);
apagar();
await sleep(300);
process.exit(0);
