// e2e-lenta
// e2e leg IA7: what an AI says WITH ITS VOICE (MCP tool `hablar`, IA2) reaches a person nearby in a REAL browser — and not one far away.
// Starts its OWN server and page (ports E2E_SERVER_PORT / E2E_VITE_PORT, default 8927 / 5327) on a throwaway world folder whose spawn area is 1 m
// wide (so everybody starts together) with ONE registered agent. The agent is the REAL launcher process `tools/mcp-mundo.ts --voz-cmd "<fake speech
// program>"` driven over MCP/stdio (no model, no real speech engine, nothing recorded): the fake program reads the text on stdin and writes `VOZ_MS`
// ms (default 800) of a sine wave as raw s16le/16 kHz, which is what the tool expects.
// Two pages of one browser, no microphone at all (nobody on the page speaks): A stays beside the AI, B teleports 45 m away (Mapa point).
//   1) both pages see the AI; A is within a few metres of it, B 45 m away (> the 30 m of a voice and the 20 m of «cerca» chat).
//   2) `hablar("…")` (chat channel «cerca»): A gets the written line in its chat AND all the voice frames (page counter `voz.estado.recibidas`
//      = the frames the page's onVoice received: 800 ms at 50 frames/s = 40); B gets neither the line nor a single frame.
//   3) `hablar("…", canal: "zona")`: the written line goes to the whole zone, so B reads it — but the VOICE is always «cerca»: B still has 0 frames, A 40 more.
//   4) control: B teleports back beside the AI and `hablar` again: now B receives the frames too (so the zero in 2–3 was the distance, not a deaf page).
//   5) no page error. The AI's own page-side nothing: the page code is untouched, this only reads `__numinia.voz.estado` and `__numinia.chat.lineas`.
// Env: CHROME / PW_CORE as in the other legs; VOZ_MS = length of the fake speech. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, globSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const CHROME = process.env.CHROME ?? globSync(`${CACHE}/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`).sort().at(-1) ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8927), VP = Number(process.env.E2E_VITE_PORT ?? 5327);
const VOZ_MS = Number(process.env.VOZ_MS ?? 800), TRAMAS = Math.round(VOZ_MS / 20);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= CACHE;
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-ia-habla-"));
const mundo = join(tmp, "mundo"), entorno = join(mundo, "entorno"), claves = join(tmp, "claves"), aventura = join(tmp, "aventura");
for (const d of [entorno, join(mundo, "datos"), join(aventura, "agentes")]) mkdirSync(d, { recursive: true });
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 3, z: 0, radio: 1 } }));
writeFileSync(join(entorno, "disparadores.json"), JSON.stringify({ disparadores: [] }));
// the fake speech program: text on stdin, VOZ_MS of a sine wave (raw s16le, 16 kHz, mono) on stdout
const tts = join(tmp, "tts.mjs");
writeFileSync(tts, [
  "import { readFileSync } from \"node:fs\";",
  "readFileSync(0, \"utf8\");",
  `const n = 16 * ${VOZ_MS}, b = Buffer.alloc(n * 2);`,
  "for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.05)), i * 2);",
  "process.stdout.write(b);",
  "",
].join("\n"));
const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { cwd: REPO, encoding: "utf8" });
if (nuevo.status !== 0) { console.error(nuevo.stderr || nuevo.stdout); process.exit(2); }
const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)?.[1];
writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));

const procs = [];
const arrancar = (cmd, args, env, nombre, stdin = "ignore") => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: [stdin, "pipe", "pipe"] }); let t = ""; p.stderr.on("data", (d) => { t += d; }); if (nombre !== "puente") p.stdout.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(mundo, "datos"), SESIONES_DIR: join(mundo, "sesiones"), AVENTURA_DIR: aventura, MOTOR_SECRET: "una-clave-de-prueba-larga-ia7", MOTOR_ADMIN: "codigo-de-administracion-largo-ia7" }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--port", String(VP), "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s1 = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s1?.ok) break; } catch { /* not yet */ }
  await new Promise((r) => setTimeout(r, 500));
}
const URL_MUNDO = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

// the AI: the real launcher over MCP/stdio, with the fake speech command
const comando = `${JSON.stringify(process.execPath)} ${JSON.stringify(tts)}`;
const hijo = arrancar("node", ["tools/mcp-mundo.ts", "--voz-cmd", comando], { MUNDO_URL: `ws://127.0.0.1:${SP}/ws`, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, "puente", "pipe");
const pendientes = new Map(); let resto = "", idMcp = 0;
hijo.stdout.setEncoding("utf8").on("data", (t) => { resto += t; for (let i; (i = resto.indexOf("\n")) >= 0;) { let m = null; try { m = JSON.parse(resto.slice(0, i)); } catch { /* not JSON-RPC */ } resto = resto.slice(i + 1); if (m) { pendientes.get(m.id)?.(m); pendientes.delete(m.id); } } });
const pedir = (method, params) => new Promise((ok) => { const id = ++idMcp; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const usar = async (name, args = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r?.content?.[0]?.text ?? ""), error: r?.isError === true }; };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors, tramasEsperadas: TRAMAS }, t0 = Date.now();
const nota = (paso, extra = {}) => out.pasos.push({ paso, s: Math.round((Date.now() - t0) / 100) / 10, ...extra });
const verifica = (cond, msg, extra = {}) => { if (!cond) throw new Error(`${msg} ${JSON.stringify(extra)}`); };
let ok = false;
try {
  const abrir = async (nombre) => {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${nombre} console: ${m.text()}`); });
    await p.goto(URL_MUNDO);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
    return p;
  };
  const a = await abrir("A"), b = await abrir("B");
  const yo = (p) => p.evaluate(() => { const s = globalThis.__numinia.session, q = s.selfPosition(1); return { id: s.entity, x: q.x, z: q.z }; });
  const A = await yo(a), B = await yo(b);

  // the AI joins (the first tool call connects it; `mirar` answers an error while it is still connecting)
  await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "ia-habla", version: "0" } });
  verifica((await pedir("tools/list")).result.tools.some((x) => x.name === "hablar"), "the bridge lists hablar");
  let mira = await usar("mirar");
  for (let i = 0; i < 40 && mira.error; i++) { await sleep(500); mira = await usar("mirar"); }
  verifica(!mira.error, "the AI is in the world", { mira: mira.texto.slice(0, 200), log: procs.find((x) => x.nombre === "puente")?.log().slice(-300) });

  // both pages see the AI (the one remote that is neither of them)
  const ver = (p, otro) => p.evaluate((n) => globalThis.__numinia.session.remotePositions().filter((r) => r.id !== n).map((r) => ({ id: r.id, x: r.x, z: r.z })), otro);
  await a.waitForFunction((n) => globalThis.__numinia.session.remotePositions().some((r) => r.id !== n), B.id, { timeout: 15000 });
  const ia = (await ver(a, B.id))[0];
  const dist = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  nota("1 todos juntos al entrar", { A, B, ia, aIa: Math.round(dist(A, ia) * 10) / 10 });
  verifica(dist(A, ia) < 15, "A starts near the AI", { A, ia });

  // B goes 45 m away from the AI (teleport to a map point), and its page confirms where it stands
  const lejos = { x: ia.x + 45, z: ia.z };
  const viaje = await b.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), lejos);
  verifica(viaje?.ok !== false, "B may teleport to a point", viaje);
  await b.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, lejos, { timeout: 40000 });
  const B2 = await yo(b), A2 = await yo(a), ia2 = (await ver(a, B2.id))[0];
  nota("1b B está lejos de la IA, A a su lado", { aIa: Math.round(dist(A2, ia2) * 10) / 10, bIa: Math.round(dist(B2, ia2) * 10) / 10 });
  verifica(dist(B2, ia2) > 40, "B stands > 40 m from the AI", { B2, ia2 });
  verifica(dist(A2, ia2) < 15, "A still stands beside the AI", { A2, ia2 });

  const contadores = (p) => p.evaluate(() => ({ rec: globalThis.__numinia.voz.estado.recibidas, enc: globalThis.__numinia.voz.estado.encendido, lineas: globalThis.__numinia.chat.lineas.map((l) => l.texto) }));
  const a0 = await contadores(a), b0 = await contadores(b);
  verifica(!a0.enc && !b0.enc, "nobody has a microphone open", { a0: a0.enc, b0: b0.enc });

  // ---- 2) hablar, channel «cerca»
  const FRASE1 = "hola a quien me oiga", FRASE2 = "mensaje para toda la zona";
  const r1 = await usar("hablar", { texto: FRASE1 });
  verifica(!r1.error && /con voz/.test(r1.texto), "hablar answers that it spoke with voice", r1);
  await sleep(1200);
  const a1 = await contadores(a), b1 = await contadores(b);
  nota("2 hablar «cerca»", { respuesta: r1.texto, A: { tramas: a1.rec - a0.rec, linea: a1.lineas.includes(FRASE1) }, B: { tramas: b1.rec - b0.rec, linea: b1.lineas.includes(FRASE1) } });
  verifica(a1.lineas.includes(FRASE1), "A reads the AI's line in its chat", a1.lineas.slice(-5));
  verifica(a1.rec - a0.rec === TRAMAS, `A receives all ${TRAMAS} voice frames`, { recibidas: a1.rec - a0.rec });
  verifica(!b1.lineas.includes(FRASE1), "B (45 m) does not get the «cerca» line", b1.lineas.slice(-5));
  verifica(b1.rec - b0.rec === 0, "B receives no voice frame", { recibidas: b1.rec - b0.rec });

  // ---- 3) hablar, channel «zona»: the line reaches everybody, the voice stays near
  const r2 = await usar("hablar", { texto: FRASE2, canal: "zona" });
  verifica(!r2.error && /con voz/.test(r2.texto), "hablar (zona) answers that it spoke with voice", r2);
  await sleep(1200);
  const a2 = await contadores(a), b2 = await contadores(b);
  nota("3 hablar «zona»", { respuesta: r2.texto, A: { tramas: a2.rec - a1.rec, linea: a2.lineas.includes(FRASE2) }, B: { tramas: b2.rec - b1.rec, linea: b2.lineas.includes(FRASE2) } });
  verifica(b2.lineas.includes(FRASE2), "B reads the zone line", b2.lineas.slice(-5));
  verifica(b2.rec - b1.rec === 0, "B still receives no voice frame (voice is always near)", { recibidas: b2.rec - b1.rec });
  verifica(a2.lineas.includes(FRASE2) && a2.rec - a1.rec === TRAMAS, `A reads the line and gets ${TRAMAS} more frames`, { recibidas: a2.rec - a1.rec });

  // ---- 4) control: B comes back beside the AI and now hears it
  const cerca = { x: ia2.x + 2, z: ia2.z };
  let volvio = false;
  for (let i = 0; i < 6 && !volvio; i++) { // «Espera…»: the teleport has a pause between trips
    await b.evaluate((p) => globalThis.__numinia.viajar.irAPunto(p.x, p.z), cerca);
    volvio = await b.waitForFunction((p) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - p.x, s.z - p.z) < 6; }, cerca, { timeout: 8000 }).then(() => true, () => false);
  }
  verifica(volvio, "B teleports back beside the AI");
  await sleep(800);
  const b3 = await contadores(b), a3 = await contadores(a);
  const r3 = await usar("hablar", { texto: "y ahora me oyes" });
  verifica(!r3.error && /con voz/.test(r3.texto), "third hablar", r3);
  await sleep(1200);
  const a4 = await contadores(a), b4 = await contadores(b);
  nota("4 control: B otra vez cerca", { A: { tramas: a4.rec - a3.rec }, B: { tramas: b4.rec - b3.rec, linea: b4.lineas.includes("y ahora me oyes") } });
  verifica(b4.rec - b3.rec === TRAMAS, `B now receives all ${TRAMAS} frames`, { recibidas: b4.rec - b3.rec });
  verifica(a4.rec - a3.rec === TRAMAS, `A receives them too`, { recibidas: a4.rec - a3.rec });

  ok = errors.length === 0;
  if (!ok) out.error = "errores de página";
} catch (e) {
  out.error = String(e).split("\n")[0].slice(0, 800);
} finally {
  out.ok = ok;
  await browser.close().catch(() => {});
  try { hijo.stdin.end(); } catch { /* gone */ }
  for (const x of procs) { try { x.p.kill("SIGTERM"); } catch { /* gone */ } }
  if (!ok) for (const x of procs) out[`log-${x.nombre}`] = x.log().slice(-600);
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ok */ }
  console.log(JSON.stringify(out, null, 1));
  console.log(ok ? "E2E IA-HABLA OK" : "E2E IA-HABLA FALLA");
  process.exit(ok ? 0 : 1);
}
