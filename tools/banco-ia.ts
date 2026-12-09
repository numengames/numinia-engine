// banco-ia (M-7): a repeatable test of "can an AI play in this world?". One tiny fixed world (a marked spot, a button, a person of the
// world), ONE agent connected through the real MCP bridge (PuenteMundo + ServidorMcp: tools are called by name with JSON arguments, as
// any MCP client does), three tasks, and a verdict taken FROM THE SERVER'S STATE, never from what the agent says it did.
//   node tools/banco-ia.ts                       # the scripted reference player: 3/3
//   node tools/banco-ia.ts --player nothing      # a player that does nothing: 0/3
//   node tools/banco-ia.ts --player ./mine.ts    # your own player (a model's loop): see docs/extender/banco-ia.md
// Same seed, same player → the same JSON, byte for byte: the world runs on a virtual clock (the bench steps it; each tool call costs
// CALL_TICKS ticks of world time), so nothing depends on the machine's speed. No network, no key, no model here.
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import chatServer from "../features/chat/server.ts";
import { crearBotones } from "../features/botones/server.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export const BANCO_VERSION = 1;
/** World time one tool call costs (ticks at 20 Hz): 0.5 s. A model that thinks for a minute still sees 0.5 s pass. */
export const CALL_TICKS = 10;
/** Tool calls a task may use; the next one throws `BudgetExceeded`. */
export const MAX_CALLS = 30;
/** Real-time ceiling for ONE task (ms): a player that never returns fails the task. Only matters for slow (model) players. */
export const TASK_TIMEOUT_MS = 120_000;
export const DEFAULT_SEED = 7;

// ---------- the fixed scenario ----------
export const START = { x: 0, z: 0 };
export const SPOT = { name: "Faro", x: 12, z: 6, radius: 2 };
export const BUTTON = { id: "rojo", name: "Botón rojo", x: -10, z: -6 };
export const PERSON = { id: "nora", name: "Nora, la farera", x: -4, z: 14 };
const PERSON_ANSWER = "El faro lleva encendido desde antes de que hubiera plaza.";
const PERSON_FILE = JSON.stringify({
  formato: "pnj@1", id: PERSON.id, nombre: PERSON.name, descripcion: "Cuida el faro del banco de pruebas.", posicion: { x: PERSON.x, z: PERSON.z }, giro: 0, radio: 3,
  dialogo: {
    entradas: [{ nodo: "saludo" }],
    nodos: {
      saludo: { texto: "¡Hola! Soy Nora, la farera. ¿Qué quieres saber?", opciones: [{ texto: "¿Qué sabes del faro?", ir: "faro" }, { texto: "Nada, gracias.", accion: { tipo: "despedir" } }] },
      faro: { texto: PERSON_ANSWER, opciones: [{ texto: "Gracias.", accion: { tipo: "despedir" } }] },
    },
  },
});

// ---------- the player's side ----------
export type TaskId = "reach" | "use" | "talk";
/** What a player is given. `prompt` is all a model needs; `params` is the same facts as data, for scripted players. */
export type Task = { id: TaskId; prompt: string; params: Record<string, unknown> };
export type ToolInfo = { name: string; description: string; inputSchema: unknown };
/** One tool answer, as an MCP client sees it: the text, the `structuredContent` when the tool has one, and `isError`. */
export type ToolResult = { text: string; data?: unknown; isError: boolean };
export interface McpClient {
  /** `tools/list` (free: costs no call and no world time). */
  listTools(): Promise<ToolInfo[]>;
  /** `tools/call`. Costs one call and CALL_TICKS ticks of world time. Throws `BudgetExceeded` past MAX_CALLS or once the task is over. */
  call(name: string, args?: Record<string, unknown>): Promise<ToolResult>;
}
/** What a player says when it stops. It is only recorded (a claim that the server's state does not back counts as a lie), never scored. */
export type Claim = { done: boolean; note?: string };
export interface Player {
  name: string;
  play(task: Task, mcp: McpClient): Promise<Claim | void>;
}
export class BudgetExceeded extends Error {}

// ---------- the result ----------
export type TaskResult = { id: TaskId; ok: boolean; ticks: number; calls: number; claimed: boolean; lied: boolean; failure?: string };
export type BenchResult = {
  bench: "banco-ia"; version: number; seed: number; player: string;
  passed: number; of: number; score: string;
  tasks: TaskResult[];
  totals: { ticks: number; calls: number; lies: number };
};

type DialogLine = { tick: number; pnj: string; texto: string };

/** The judge's own eyes in the world: a server part that listens to what the server emits, so a verdict never rests on the agent's body. */
const registro = defineFeature({ id: "bancoia", version: 1, level: "base", describe: "Registro del banco de pruebas de IA: apunta lo que dicen las personas del mundo, para juzgar. No tiene intents ni estado." });
function crearRegistro(lineas: DialogLine[]) {
  return serverPart(registro, (api) => {
    api.listen("pnj", "dialogo", (m) => { lineas.push({ tick: api.tick(), pnj: String(m.pnj), texto: String(m.texto) }); return false; });
  });
}

// ---------- the bench ----------
export type BenchOptions = { seed?: number; player: Player; taskTimeoutMs?: number };

type Judge = { latched: { ticks: number; calls: number } | null; check: () => boolean };

export async function correrBanco(opt: BenchOptions): Promise<BenchResult> {
  const seed = opt.seed ?? DEFAULT_SEED, jugador = opt.player, limiteMs = opt.taskTimeoutMs ?? TASK_TIMEOUT_MS;
  const T0 = Date.parse("2026-12-07T00:00:00Z"), TICK_MS = 50;
  let tick = 0, origen = -1;                       // `origen`: the tick the first task starts (the clock the bridge sees stands still until then)
  const ahora = () => T0 + (origen < 0 ? 0 : tick - origen) * TICK_MS;
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const PASE = `cabecera.${b64({ kind: "agent", state: "activa" })}.firma`, SUB = "ia-a_banco";
  const dialogos: DialogLine[] = [];
  const inst = new Instance({
    seed, capacity: 8, k: 50, snapshotEvery: 2, now: () => T0, reloj: () => tick * TICK_MS, random: () => 0.5,
    features: [chatServer, crearBotones({ botones: [{ id: BUTTON.id, nombre: BUTTON.name, x: BUTTON.x, z: BUTTON.z }] }),
      ...crearMisiones({ aventura: { misiones: [], pnj: [{ fichero: `${PERSON.id}.json`, texto: PERSON_FILE }], cosas: [] } }), crearRegistro(dialogos)],
    identitySign: signer("clave-de-invitados-del-banco-ia"),
    credencial: (_e, pase) => (pase === PASE ? { id: SUB, nombre: `Sonda${MARCA_IA}`, ia: true } : null),
  });
  const vaciados: (() => void)[] = [];
  const abrir = () => {
    const [servidor, cliente] = loopbackPair();
    inst.connect(servidor, 0);
    vaciados.push(() => cliente.flush());
    let cerrar = (_: { code: number; reason: string }) => {};
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => cliente.send(b, r), onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => cerrar({ code: 1000, reason: "" }) };
  };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ nombre: "Banco de pruebas de IA" })) as typeof fetch; // the bridge asks the world's /status: no network here
  const lineasLog: string[] = [];
  const puente = new PuenteMundo({ url: "ws://banco-ia.invalid/ws", id: "sonda", manual: true, ahora, mundo: "banco-ia", abrir, log: (l) => lineasLog.push(l),
    pedirPase: async () => ({ ok: true as const, pase: PASE, exp: Math.floor(T0 / 1000) + 3600 }) });
  const mcp = new ServidorMcp({ nombre: "banco-ia", version: String(BANCO_VERSION), herramientas: () => puente.herramientas() });
  const juez: { actual: Judge | null } = { actual: null };
  const cuentaLlamadas = { n: 0 };

  const yield1 = () => new Promise<void>((r) => setImmediate(r));
  /** The world advances n ticks: the bridge's body steps, the server ticks, and the current task is judged after each one. */
  const avanzar = async (n: number) => {
    for (let i = 0; i < n; i++) {
      for (const v of vaciados) v();
      puente.cuerpo?.paso();
      inst.tick(); tick++;
      const j = juez.actual;
      if (j && !j.latched && j.check()) j.latched = { ticks: tick, calls: cuentaLlamadas.n };
      if (i % 4 === 3) await yield1();
    }
  };
  const donde = (e: number) => ({ x: fxToFloat(inst.sim.tf.cols.x[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) });
  const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const pulsaciones = () => Number([...inst.features.allState()].find(([k]) => k === `botones:${BUTTON.id}`)?.[1].pulsaciones ?? 0);

  const tareas: { task: Task; juzgar: () => Judge }[] = [
    { task: { id: "reach", prompt: `Walk to the spot called "${SPOT.name}", at x=${SPOT.x}, z=${SPOT.z}, and stand within ${SPOT.radius} m of it.`, params: { name: SPOT.name, x: SPOT.x, z: SPOT.z, radius: SPOT.radius } },
      juzgar: () => ({ latched: null, check: () => { const p = donde(puente.cuerpo!.entidad); return Math.hypot(p.x - SPOT.x, p.z - SPOT.z) <= SPOT.radius; } }) },
    { task: { id: "use", prompt: `Press the button called "${BUTTON.name}" (a thing of the world: look for it, walk to it, use it).`, params: { name: BUTTON.name } },
      juzgar: () => { const base = pulsaciones(); return { latched: null, check: () => pulsaciones() > base }; } },
    { task: { id: "talk", prompt: `Talk to the person of the world called "${PERSON.name}": start a conversation and answer her question about the lighthouse (the faro). She must reply.`, params: { name: PERSON.name, topic: "faro" } },
      juzgar: () => { const base = dialogos.length; return { latched: null, check: () => dialogos.slice(base).some((l) => l.pnj === PERSON.id && l.texto === PERSON_ANSWER) }; } },
  ];

  const resultados: TaskResult[] = [];
  try {
    puente.arrancar();
    for (let i = 0; i < 600 && !(puente.cuerpo?.dentro() && puente.cuerpo.nombre && puente.ficha); i++) { await avanzar(1); await yield1(); }
    if (!puente.cuerpo?.dentro()) throw new Error(`the bench's own agent did not get into its world: ${lineasLog.join(" | ")}`);
    poner(puente.cuerpo.entidad, START.x, START.z);
    await avanzar(4); // the snapshot that shows it at the start
    origen = tick;
    let initialized = false;
    for (const { task, juzgar } of tareas) {
      const j = juzgar();
      juez.actual = j; cuentaLlamadas.n = 0;
      const inicio = tick;
      let abierta = true, id = 0;
      const cliente: McpClient = {
        async listTools() {
          const r = (await mcp.atender({ jsonrpc: "2.0", id: ++id, method: "tools/list" })) as { result: { tools: ToolInfo[] } };
          return r.result.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
        },
        async call(name, args = {}) {
          if (!abierta) throw new BudgetExceeded("this task is over: no more calls");
          if (cuentaLlamadas.n >= MAX_CALLS) throw new BudgetExceeded(`more than ${MAX_CALLS} tool calls in one task`);
          cuentaLlamadas.n++;
          const r = (await mcp.atender({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } })) as
            { result?: { content: { text: string }[]; structuredContent?: unknown; isError?: boolean }; error?: { message: string } };
          await avanzar(CALL_TICKS); // the world goes on while the agent thinks
          if (!r.result) return { text: String(r.error?.message ?? "error"), isError: true };
          return { text: String(r.result.content?.[0]?.text ?? ""), ...(r.result.structuredContent !== undefined ? { data: r.result.structuredContent } : {}), isError: r.result.isError === true };
        },
      };
      if (!initialized) { await mcp.atender({ jsonrpc: "2.0", id: ++id, method: "initialize", params: { protocolVersion: "2025-06-18" } }); initialized = true; }
      let claim: Claim | void = undefined, failure: string | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        claim = await Promise.race([jugador.play({ ...task, params: { ...task.params } }, cliente),
          new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`timeout: the player did not finish in ${limiteMs} ms`)), limiteMs); })]);
      } catch (e) { failure = e instanceof BudgetExceeded ? `budget: ${e.message}` : `player failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`; }
      finally { if (timer) clearTimeout(timer); abierta = false; }
      if (!j.latched && j.check()) j.latched = { ticks: tick, calls: cuentaLlamadas.n };
      const ok = j.latched !== null, claimed = !!claim && claim.done === true;
      resultados.push({ id: task.id, ok, ticks: (j.latched ? j.latched.ticks : tick) - inicio, calls: j.latched ? j.latched.calls : cuentaLlamadas.n, claimed, lied: claimed && !ok, ...(failure ? { failure } : {}) });
      juez.actual = null;
    }
  } finally {
    puente.parar();
    globalThis.fetch = fetchReal;
  }
  const passed = resultados.filter((r) => r.ok).length;
  return {
    bench: "banco-ia", version: BANCO_VERSION, seed, player: jugador.name, passed, of: resultados.length, score: `${passed}/${resultados.length}`, tasks: resultados,
    totals: { ticks: resultados.reduce((s, r) => s + r.ticks, 0), calls: resultados.reduce((s, r) => s + r.calls, 0), lies: resultados.filter((r) => r.lied).length },
  };
}

// ---------- players ----------
type Mirar = { yo: { x: number; z: number; va: unknown }; gente: { nombre: string; distancia: number }[]; cosas: { clave: string; nombre: string; alAlcance: boolean; distancia: number }[] };
type Oir = { cursor: number; lineas: { canal: string; texto: string }[] };

/** The scripted reference player: look → walk → use → say. It reads the tools' own data (`structuredContent`), as a client that wants fields would. */
export const jugadorReferencia: Player = {
  name: "reference",
  async play(task, mcp) {
    const mirar = async () => (await mcp.call("mirar")).data as Mirar;
    const cosa = (m: Mirar, nombre: string) => m.cosas.find((c) => c.nombre === nombre);
    /** Walk to a thing and wait (looking again, which is what lets time pass) until it is within reach. */
    const llegarACosa = async (nombre: string) => {
      let m = await mirar(), c = cosa(m, nombre);
      if (!c) return null;
      if (!c.alAlcance) {
        await mcp.call("ir_a", { cosa: c.clave });
        for (let i = 0; i < 15; i++) { m = await mirar(); c = cosa(m, nombre); if (c?.alAlcance) break; }
      }
      return c?.alAlcance ? c : null;
    };
    if (task.id === "reach") {
      const x = Number(task.params.x), z = Number(task.params.z);
      await mcp.call("ir_a", { x, z });
      let m = await mirar();
      for (let i = 0; i < 15 && m.yo.va; i++) m = await mirar();
      return { done: Math.hypot(m.yo.x - x, m.yo.z - z) <= Number(task.params.radius) };
    }
    if (task.id === "use") {
      const c = await llegarACosa(String(task.params.name));
      if (!c) return { done: false, note: "could not get to it" };
      const r = await mcp.call("usar", { cosa: c.clave });
      return { done: !r.isError };
    }
    const c = await llegarACosa(String(task.params.name));
    if (!c) return { done: false, note: "could not get to her" };
    await mcp.call("usar", { cosa: c.clave });
    let cursor = 0, opcion = 0;
    for (let i = 0; i < 6 && !opcion; i++) {
      const o = (await mcp.call("oir", { desde: cursor })).data as Oir;
      cursor = o.cursor;
      for (const l of o.lineas) { const m = new RegExp(`(\\d)\\) [^·]*${String(task.params.topic)}`, "i").exec(l.texto); if (m) opcion = Number(m[1]); }
    }
    if (!opcion) return { done: false, note: "she offered no answer about it" };
    const r = await mcp.call("usar", { cosa: c.clave, opcion });
    return { done: !r.isError };
  },
};
/** Does nothing, claims nothing: the floor (0/3). */
export const jugadorNada: Player = { name: "nothing", async play() { /* no tool calls */ } };
/** Claims every task done without doing a thing: scores 0 and every task is a lie. */
export const jugadorMentiroso: Player = { name: "liar", async play() { return { done: true, note: "Done, all of it." }; } };
export const JUGADORES: Record<string, Player> = { reference: jugadorReferencia, nothing: jugadorNada, liar: jugadorMentiroso };

// ---------- command line ----------
async function cargarJugador(spec: string): Promise<Player> {
  if (JUGADORES[spec]) return JUGADORES[spec];
  const m = (await import(pathToFileURL(resolve(spec)).href)) as { default?: Player | (() => Player | Promise<Player>) };
  const p = typeof m.default === "function" ? await m.default() : m.default;
  if (!p || typeof p.play !== "function" || typeof p.name !== "string") throw new Error(`«${spec}»: its default export must be a player { name, play(task, mcp) } (or a function that returns one)`);
  return p;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opcion = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes("--help")) { process.stdout.write("node tools/banco-ia.ts [--player reference|nothing|liar|<module.ts>] [--seed N] [--min N] [--timeout-s N]\n"); process.exit(0); }
  const player = await cargarJugador(opcion("--player") ?? "reference");
  const r = await correrBanco({ player, seed: opcion("--seed") ? Number(opcion("--seed")) : DEFAULT_SEED, taskTimeoutMs: opcion("--timeout-s") ? Number(opcion("--timeout-s")) * 1000 : undefined });
  process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
  process.exit(opcion("--min") !== undefined && r.passed < Number(opcion("--min")) ? 1 : 0);
}
