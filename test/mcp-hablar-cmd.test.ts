// IA2, the launcher half: a local speech command as the bridge's voice (packages/agent/src/voz-cmd.ts, tools/mcp-mundo.ts --voz-cmd).
// A tiny fake «speech program» (a node script written to a temp folder) stands in for a real one. Proves: the text reaches the command on
// stdin and never in its command line, raw PCM and WAV are both read, errors/timeouts/runaway output come back as readable text, and the
// real launcher process with `--voz-cmd` makes `hablar` sound in a real server for a person within the radius.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fx } from "../packages/core/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { webSocketClient, VOZ_MULAW } from "../packages/net/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { vozDeComando } from "../packages/agent/src/voz-cmd.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const raiz = mkdtempSync(join(tmpdir(), "voz-cmd-"));
/** A fake speech program: reads stdin, writes `0.1 s` of PCM per word (s16le, 16 kHz) — or what `modo` says. */
const guion = join(raiz, "tts.mjs");
writeFileSync(guion, `
import { readFileSync, writeFileSync } from "node:fs";
const texto = readFileSync(0, "utf8").trim(), modo = process.argv[2] ?? "crudo";
if (process.argv[3]) writeFileSync(process.argv[3], texto);
if (modo === "falla") { process.stderr.write("modelo no encontrado\\n"); process.exit(3); }
if (modo === "cuelga") setTimeout(() => {}, 60000);
else {
  const palabras = Math.max(1, texto.split(/\\s+/).length), n = 1600 * palabras, b = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.05)), i * 2);
  if (modo === "ruidoso") process.stdout.write(Buffer.alloc(3_000_000));
  else if (modo === "wav") { const h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + b.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(b.length, 40); process.stdout.write(Buffer.concat([h, b])); }
  else process.stdout.write(b);
}
`);
const cmd = (modo: string, copia?: string) => `${JSON.stringify(process.execPath)} ${JSON.stringify(guion)} ${modo}${copia ? ` ${JSON.stringify(copia)}` : ""}`;

test("vozDeComando: the text goes in on stdin (never in the command line, so shell words stay words); raw and WAV output both give the same PCM", async () => {
  const copia = join(raiz, "entrada.txt"), peligro = "uno $(touch /tmp/no-debe-existir) dos; `id` tres";
  const crudo = await vozDeComando(cmd("crudo", copia))(peligro);
  assert.equal(crudo.length, 1600 * 6, "6 words → 0.6 s at 16 kHz");
  assert.equal(readFileSync(copia, "utf8"), peligro, "the command received the text byte for byte, as data");
  assert.equal(existsSync("/tmp/no-debe-existir"), false, "no shell expansion of what a person wrote");
  const wav = await vozDeComando(cmd("wav"))("hola mundo");
  assert.equal(wav.length, 3200);
  assert.deepEqual([...wav.subarray(0, 8)], [...(await vozDeComando(cmd("crudo"))("hola mundo")).subarray(0, 8)]);
});

test("vozDeComando: a failing command, a hung one and a runaway one come back as readable errors, never a hang", async () => {
  await assert.rejects(vozDeComando(cmd("falla"))("hola"), /terminó con código 3: modelo no encontrado/);
  await assert.rejects(vozDeComando(cmd("cuelga"), { timeoutMs: 300 })("hola"), /tardó más de/);
  await assert.rejects(vozDeComando(cmd("ruidoso"), { maxBytes: 1_000_000 })("hola"), /escribió más de/);
  await assert.rejects(vozDeComando("comando-que-no-existe-xyz")("hola"), /terminó con código 127/);
});

test("the launcher `--voz-cmd`: in a real world, `hablar` written in the chat AND heard by a person within 30 m (frames of the speech command, codec 2)", { timeout: 60_000 }, async () => {
  const claves = join(raiz, "claves"), aventura = join(raiz, "aventura");
  const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { encoding: "utf8" });
  assert.equal(nuevo.status, 0, nuevo.stderr);
  const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)![1];
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer], aventura, admin: "codigo-de-administracion-largo", secret: "una-clave-de-prueba-larga", log: () => {}, version: "prueba" });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const sin = (extra: string[]) => spawn(process.execPath, ["tools/mcp-mundo.ts", ...extra], { env: { ...process.env, MUNDO_URL: url, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, stdio: ["pipe", "pipe", "pipe"] });
  const hijo = sin(["--voz-cmd", cmd("crudo")]);
  let errores = "", resto = "", n = 0;
  const pendientes = new Map<number, (r: Record<string, any>) => void>();
  hijo.stderr.setEncoding("utf8").on("data", (t: string) => { errores += t; });
  hijo.stdout.setEncoding("utf8").on("data", (t: string) => {
    resto += t;
    for (let i; (i = resto.indexOf("\n")) >= 0;) { const m = JSON.parse(resto.slice(0, i)); resto = resto.slice(i + 1); pendientes.get(m.id)?.(m); pendientes.delete(m.id); }
  });
  const pedir = (method: string, params?: unknown) => new Promise<Record<string, any>>((ok) => { const id = ++n; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  const usar = async (name: string, args: Record<string, unknown> = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r.content[0].text), error: r.isError === true }; };
  const t = webSocketClient(url), chat = crearCliente();
  const s = new ClientSession(t, { features: [chat.part], identity: keeper(), view: { label() {}, bounce() {} } });
  const tramas: { codec: number; n: number; seq: number }[] = [];
  s.onVoice = (v) => tramas.push({ codec: v.codec, n: v.trama.length, seq: v.seq });
  try {
    await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "prueba", version: "0" } });
    assert.ok((await pedir("tools/list")).result.tools.some((x: { name: string }) => x.name === "hablar"));
    await t.opened;
    for (let i = 0; i < 100 && !s.who; i++) await espera(50);
    let mira = await usar("mirar");
    for (let i = 0; i < 20 && mira.error; i++) { await espera(500); mira = await usar("mirar"); } // still connecting
    const yo = srv.inst.conns.find((c) => c.who?.id === "ia-hermes")!;
    assert.ok(yo && s.entity >= 0, "both are in the world");
    for (const [e, x] of [[yo.entity, 0], [s.entity, 6]] as const) { srv.inst.sim.tf.cols.x[e] = fx(x); srv.inst.sim.tf.cols.z[e] = fx(0); } // the spawn is random: stand them 6 m apart
    for (let i = 0; i < 100 && !s.remotePositions().some((r) => r.id === yo.entity && Math.abs(r.x) < 1); i++) await espera(50); // the person sees the AI there
    await espera(400);
    const r = await usar("hablar", { texto: "hola a todos ustedes" });
    assert.equal(r.error, false, `${r.texto}\n${errores}`);
    assert.match(r.texto, /con voz \(0\.4 s\)/);
    await espera(500);
    assert.ok(chat.chat.lineas.some((l) => l.texto === "hola a todos ustedes"), `the written twin reached the person's chat: ${JSON.stringify(chat.chat.lineas)} frames ${tramas.length}\n${errores}`);
    // the guest and the AI spawn close to each other in the same world: the person hears it (0.4 s at 50 frames/s = 20 frames)
    assert.equal(tramas.length, 20, `heard ${tramas.length} frames\n${errores}`);
    assert.ok(tramas.every((x) => x.codec === VOZ_MULAW && x.n === 320));
    assert.ok(srv.inst.vozStats.descartadas === 0, "none dropped by the server's cap");
  } finally {
    t.close(); hijo.stdin.end();
    await new Promise((r) => hijo.once("exit", r));
    await srv.close();
  }
  // the same launcher without `--voz-cmd`: the tool exists and answers it has no voice
  const mudo = sin([]);
  let salida = "";
  mudo.stdout.setEncoding("utf8").on("data", (d: string) => { salida += d; });
  mudo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n");
  for (let i = 0; i < 100 && !salida.includes("\n"); i++) await espera(50);
  mudo.stdin.end(); await new Promise((r) => mudo.once("exit", r));
  assert.match(salida, /"name":"hablar"/);
});
