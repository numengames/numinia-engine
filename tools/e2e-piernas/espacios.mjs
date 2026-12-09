// e2e leg Y50b («espacios»): ONE throwaway world with its own server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8935 / 5335),
// chromium. A world with NO espacios.json: (1) the owner (/dueño) opens the builder's «Entorno» drawer and finds the «Espacios» switch off;
// a guest does not see the row. (2) The owner turns it on: the server writes entorno/espacios.json (one space beside them), the guest's page
// hears it and lists the space. (3) The owner gives the space to the guest: the guest's page (and only theirs) shows the card «Mi espacio»
// (the lazy chunk), the guest invites the owner: the card lists the name as text; the «Entrar» button puts the guest inside the space.
// (4) The owner turns it off: the card goes, the file says `activa: false` and keeps the space. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const nuevo = () => { try { return readdirSync(CACHE).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])).map((d) => join(CACHE, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find((p) => existsSync(p)); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? nuevo() ?? "";
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8935), VP = Number(process.env.E2E_VITE_PORT ?? 5335);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= CACHE;
const { chromium } = createRequire(import.meta.url)(PW);
const ADMIN = "codigo-de-administracion-largo";

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-espacios-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos"), aventura = join(tmp, "aventura");
for (const d of [entorno, datos, aventura]) mkdirSync(d);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 1 } }, null, 2));
writeFileSync(join(aventura, "ficha.json"), JSON.stringify({ formato: "ficha@1", nombre: "Plaza de prueba", notas: "no se toca" }));

const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: aventura, MOTOR_CONSTRUIR: "todos", MOTOR_ADMIN: ADMIN }, "server");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { pasos: [], errors };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const verifica = (cond, msg) => { if (!cond) throw new Error(msg); };
const nota = (paso, extra = {}) => out.pasos.push({ paso, ...extra });
let ok = false;
try {
  // two contexts: one guest identity each (a context shares its localStorage, so its tabs are the SAME person)
  const abrir = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
    return p;
  };
  const a = await abrir(), b = await abrir();
  const foto = async (p, n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `espacios-${n}.png`) }); } };
  const fichero = () => { try { return JSON.parse(readFileSync(join(entorno, "espacios.json"), "utf8")); } catch { return null; } };

  // ---- 1) the owner finds the switch off; the guest does not see the row ----
  await a.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  await a.waitForFunction(() => globalThis.__numinia.constructor.estado.puede, null, { timeout: 10000 });
  await a.bringToFront(); await a.mouse.move(500, 300); await a.keyboard.press("KeyB");
  await a.waitForFunction(() => !document.getElementById("panel-construir").hidden, null, { timeout: 10000 });
  await a.evaluate(() => globalThis.__numinia.constructorUI.abrirCajon("entorno"));
  await a.waitForFunction(() => { const f = document.getElementById("espacios-interruptor"); return !!f && !f.closest(".interruptor").hidden; }, null, { timeout: 15000 });
  const antes = await a.evaluate(() => ({ on: document.getElementById("espacios-interruptor").getAttribute("aria-checked"), etiqueta: document.getElementById("espacios-etiqueta").textContent }));
  nota("1 the owner sees the switch, off", antes);
  verifica(antes.on === "false", `switch should start off: ${antes.on}`);
  const invitadoVe = await b.evaluate(() => { const f = document.getElementById("espacios-interruptor"); return !!f && !f.closest(".interruptor").hidden; });
  verifica(!invitadoVe, "the guest must not see the switch row");
  verifica(fichero() === null, "nothing written while off");
  verifica(await b.evaluate(() => globalThis.__numinia.espacios.lista().length === 0 && !document.getElementById("espacios-panel")), "no space and no card (no lazy chunk) in a world without spaces");

  // ---- 2) on: the file is written and the guest hears it ----
  await a.locator("#espacios-interruptor").click();
  await a.waitForFunction(() => document.getElementById("espacios-interruptor").getAttribute("aria-checked") === "true", null, { timeout: 15000 });
  await b.waitForFunction(() => globalThis.__numinia.espacios.interruptor.activa() && globalThis.__numinia.espacios.lista().length === 1, null, { timeout: 15000 });
  const f1 = fichero();
  nota("2 on: espacios.json written, the guest lists the space", { fichero: f1 });
  verifica(f1 && f1.schema === "numinia-engine/espacios@1" && f1.activa === true && f1.espacios.length === 1, "espacios.json after the switch");
  const id = f1.espacios[0].id;
  await foto(a, "1-encendido");

  // ---- 3) the owner gives it to the guest: only the guest's page shows the card ----
  const eB = await b.evaluate(() => globalThis.__numinia.session.entity), eA = await a.evaluate(() => globalThis.__numinia.session.entity);
  verifica((await a.evaluate(([i, q]) => globalThis.__numinia.espacios.asignar(i, q), [id, eB])).ok, "asignar was sent");
  await b.waitForSelector("#espacios-panel:not([hidden])", { timeout: 20000 });
  const carta = await b.evaluate(() => ({ titulo: document.querySelector("#espacios-panel summary").textContent, texto: document.getElementById("espacios-panel").innerText }));
  nota("3 the guest's card", carta);
  verifica(/Rincón|Corner|rincon|Mi espacio|My space/i.test(carta.titulo), `card title: ${carta.titulo}`);
  verifica(await a.evaluate(() => !document.getElementById("espacios-panel") || document.getElementById("espacios-panel").hidden), "the owner (who owns no space) has no card");
  // the guest invites the owner: the name appears as text in the list
  verifica((await b.evaluate(([i, q]) => globalThis.__numinia.espacios.invitar(i, q), [id, eA])).ok, "invitar was sent");
  await b.waitForFunction(() => document.querySelectorAll("#espacios-panel li").length === 1, null, { timeout: 15000 });
  const lista = await b.evaluate(() => [...document.querySelectorAll("#espacios-panel li")].map((li) => ({ t: li.textContent, hijos: li.children.length })));
  nota("3 the guest list", { lista });
  verifica(lista.length === 1 && lista[0].t.length > 0 && lista[0].hijos === 0, "one guest, painted as text");
  // «Enter»: the guest is put inside the space
  const centro = { x: f1.espacios[0].x, z: f1.espacios[0].z, r: f1.espacios[0].radio };
  const distancia = () => b.evaluate((c) => { const s = globalThis.__numinia.session.selfPosition(0); return Math.hypot(s.x - c.x, s.z - c.z); }, centro);
  const lejos = await distancia();
  await b.locator("#espacios-entrar").click();
  await b.waitForFunction(([c]) => { const s = globalThis.__numinia.session.selfPosition(0); return Math.hypot(s.x - c.x, s.z - c.z) <= c.r; }, [centro], { timeout: 15000 });
  nota("3 Enter put the guest inside", { antes: Math.round(lejos * 10) / 10, despues: Math.round((await distancia()) * 10) / 10, radio: centro.r });
  await foto(b, "2-mi-espacio");

  // ---- 4) off: the card goes, the file keeps the space ----
  await a.locator("#espacios-interruptor").click();
  await a.waitForFunction(() => document.getElementById("espacios-interruptor").getAttribute("aria-checked") === "false", null, { timeout: 15000 });
  await b.waitForFunction(() => !globalThis.__numinia.espacios.interruptor.activa() && document.getElementById("espacios-panel").hidden, null, { timeout: 15000 });
  const f2 = fichero();
  nota("4 off: the card is gone and the file keeps the space", { activa: f2?.activa, espacios: f2?.espacios.length });
  verifica(f2 && f2.activa === false && f2.espacios.length === 1, "espacios.json after switching off");
  verifica(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  ok = true;
} catch (e) {
  out.fallo = String(e?.stack ?? e).split("\n").slice(0, 6).join("\n");
  out.servidor = procs.find((p) => p.nombre === "server")?.log().split("\n").slice(-15);
} finally {
  await browser.close().catch(() => {});
  for (const { p } of procs) p.kill("SIGTERM");
  rmSync(tmp, { recursive: true, force: true });
}
out.ok = ok;
console.log(JSON.stringify(out, null, 1));
process.exit(ok ? 0 : 1);
