// e2e leg (U1R): the socket drops and the page comes back by itself. Starts its OWN server on a throwaway world with a FIXED secret (so a guest's
// token still means the same guest after a restart): port E2E_RECONEXION_PORT, else E2E_SERVER_PORT + 3 (the battery's own server stays up on
// E2E_SERVER_PORT), else 8925. The page comes from the battery's vite (`BASE`); run alone, it starts its own vite on E2E_VITE_PORT (default 5325).
// Two people (two browser contexts, so two guests):
//   A (default retries) and B (`?reintentos=2`: gives up after two failed attempts).
// 1) both join; the server process is killed (SIGKILL: the sockets drop at once).
// 2) both pages show the «Reconnecting…» notice (role=alert) and `__numinia.conexion()` says «reconectando»; B, after two failed attempts, shows «Retry»
//    (a button) and `caida`; A keeps trying.
// 3) the server comes back on the same port: A reconnects by itself, B after pressing «Retry». Same guest id as before, a live entity, the notice is gone,
//    and the server counts exactly two people (no ghost).
// Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = process.env.CHROME ?? "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell";
const SP = Number(process.env.E2E_RECONEXION_PORT ?? (process.env.E2E_SERVER_PORT ? Number(process.env.E2E_SERVER_PORT) + 3 : 8925)), VP = Number(process.env.E2E_VITE_PORT ?? 5325);
const ORIGEN = process.env.BASE ? new URL(process.env.BASE).origin : `http://127.0.0.1:${VP}`; // the page: the battery's vite, or our own
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-reconexion-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1" }, null, 2));

const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); const r = { p, log: () => t, nombre }; procs.push(r); return r; };
const envServidor = { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "", MOTOR_SECRET: "e2e-reconexion-clave-larga-0123456789abcdef" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esperarServidor = async () => { for (let i = 0; i < 80; i++) { const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (s?.ok) return; await sleep(250); } throw new Error("the server did not start"); };
let servidor = arrancar("node", ["packages/server/src/main.ts"], envServidor, "server");
if (!process.env.BASE) arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { const r = await fetch(`${ORIGEN}/`).catch(() => null); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r?.ok && s?.ok) break; await sleep(500); }
const BASE = `${ORIGEN}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], t0 = Date.now(), out = { pasos: [], errors };
const nota = (paso, extra = {}) => out.pasos.push({ paso, s: Math.round((Date.now() - t0) / 100) / 10, ...extra });
let ok = false;
try {
  const abrir = async (extra) => {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE + extra);
    await p.evaluate(() => { globalThis.__traza = []; const t0 = Date.now(); setInterval(() => { const c = globalThis.__numinia?.conexion?.(); const u = globalThis.__traza.at(-1); const x = c ? `${c.estado}/${c.intento}` : "?"; if (!u || u.x !== x) globalThis.__traza.push({ ms: Date.now() - t0, x }); }, 100); });
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.session.who, null, { timeout: 40000, polling: 200 });
    return p;
  };
  const A = await abrir(""), B = await abrir("&reintentos=2");
  globalThis.__A = A; globalThis.__B = B;
  const quien = (p) => p.evaluate(() => ({ id: globalThis.__numinia.session.who.id, entidad: globalThis.__numinia.session.entity, conexion: globalThis.__numinia.conexion(), aviso: { oculto: document.getElementById("mundo-lleno").hidden, texto: document.getElementById("mundo-lleno").textContent, boton: !!document.getElementById("reconectar") } }));
  const antesA = await quien(A), antesB = await quien(B);
  nota("1 ambos dentro", { antesA, antesB });
  if (antesA.id === antesB.id) throw new Error("two contexts should be two guests");
  if (antesA.conexion.estado !== "conectada" || !antesA.aviso.oculto) throw new Error(`a page that has not lost anything must say nothing: ${JSON.stringify(antesA)}`);
  const personas = async () => (await (await fetch(`http://127.0.0.1:${SP}/health`)).json()).conectados;
  if ((await personas()) !== 2) throw new Error(`the server should count two: ${await personas()}`);

  // 2) the server dies
  servidor.p.kill("SIGKILL");
  await A.waitForFunction(() => globalThis.__numinia.conexion().estado === "reconectando", null, { timeout: 10000, polling: 200 });
  await B.waitForFunction(() => globalThis.__numinia.conexion().estado === "caida", null, { timeout: 20000, polling: 200 });
  const durante = { A: await quien(A), B: await quien(B) };
  nota("2 el servidor cae: A reconecta, B se rinde y ofrece «Reintentar»", durante);
  if (durante.A.aviso.oculto || !/Reconect|Reconnect/.test(durante.A.aviso.texto)) throw new Error(`A shows no «reconnecting» notice: ${JSON.stringify(durante.A.aviso)}`);
  if (durante.A.conexion.intento < 1) throw new Error(`A should count its attempts: ${JSON.stringify(durante.A.conexion)}`);
  if (durante.B.aviso.oculto || !durante.B.aviso.boton || !/Reintentar|Retry/.test(durante.B.aviso.texto)) throw new Error(`B shows no «Retry» button: ${JSON.stringify(durante.B.aviso)}`);
  const alertaB = await B.evaluate(() => document.getElementById("mundo-lleno").getAttribute("role"));
  if (alertaB !== "alert") throw new Error(`the notice must be a live alert (role=${alertaB})`);
  const botonEnfocado = await B.evaluate(() => document.activeElement?.id);
  if (botonEnfocado !== "reconectar") throw new Error(`the Retry button should take the focus (${botonEnfocado})`);

  // 3) the server comes back on the same port, same secret, same data
  servidor = arrancar("node", ["packages/server/src/main.ts"], envServidor, "server");
  await esperarServidor();
  await A.waitForFunction(() => globalThis.__numinia.conexion().estado === "conectada" && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000, polling: 200 });
  await B.locator("#reconectar").click();
  await B.waitForFunction(() => globalThis.__numinia.conexion().estado === "conectada" && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000, polling: 200 });
  await sleep(500);
  const despuesA = await quien(A), despuesB = await quien(B);
  nota("3 vuelve el servidor: A solo, B con «Reintentar»", { despuesA, despuesB, personas: await personas() });
  if (despuesA.id !== antesA.id || despuesB.id !== antesB.id) throw new Error("they came back as other guests");
  if (!despuesA.aviso.oculto || !despuesB.aviso.oculto) throw new Error("the notice should be gone");
  if ((await personas()) !== 2) throw new Error(`the server should count exactly two people (no ghost): ${await personas()}`);
  // and the world is alive again: a snapshot arrives and the avatar answers input
  const vivo = await A.evaluate(async () => { const s = globalThis.__numinia.session; const n = s.stats.snapshots; await new Promise((r) => setTimeout(r, 800)); return s.stats.snapshots > n; });
  if (!vivo) throw new Error("no snapshots after reconnecting");
  ok = errors.length === 0;
} catch (e) {
  out.fallo = String(e?.stack ?? e);
  out.traza = {};
  for (const [n, pg] of Object.entries({ A: globalThis.__A, B: globalThis.__B })) out.traza[n] = await pg?.evaluate(() => globalThis.__traza).catch((x) => String(x));
  out.servidor = servidor.log().split("\n").slice(-12);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);
