// e2e leg Y48b («sucesos»): ONE throwaway world with its own server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8937 / 5337),
// chromium. A world with NO sucesos.json: (1) the owner (/dueño) opens the builder's «Entorno» drawer and finds the «Sucesos» switch
// off; a guest does not see the row; no card exists yet (a world without events never loads its chunk). (2) The owner turns it on: the
// server writes entorno/sucesos.json (one sleeping example event beside them), the guest's page lists it, the guest's card stays hidden
// (nothing is happening and a guest cannot launch) while the owner's card offers «Launch». (3) The owner launches it from the card:
// both cards show the countdown and then the progress bar running. (4) The owner turns it off: both cards go, the file says
// `activa: false` and keeps the event. Prints JSON; exit 0 only when all is right.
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
const SP = Number(process.env.E2E_SERVER_PORT ?? 8937), VP = Number(process.env.E2E_VITE_PORT ?? 5337);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= CACHE;
const { chromium } = createRequire(import.meta.url)(PW);
const ADMIN = "codigo-de-administracion-largo";

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-sucesos-"));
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
  const foto = async (p, n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `sucesos-${n}.png`) }); } };
  const fichero = () => { try { return JSON.parse(readFileSync(join(entorno, "sucesos.json"), "utf8")); } catch { return null; } };
  const oculta = (p) => p.evaluate(() => { const c = document.getElementById("sucesos-panel"); return !c || c.hidden; });

  // ---- 1) the owner finds the switch off; the guest does not see the row; no card, no chunk ----
  await a.evaluate((c) => globalThis.__numinia.chat.decir(`/dueño ${c}`), ADMIN);
  await a.waitForFunction(() => globalThis.__numinia.constructor.estado.puede, null, { timeout: 10000 });
  await a.bringToFront(); await a.mouse.move(500, 300); await a.keyboard.press("KeyB");
  await a.waitForFunction(() => !document.getElementById("panel-construir").hidden, null, { timeout: 10000 });
  await a.evaluate(() => globalThis.__numinia.constructorUI.abrirCajon("entorno"));
  await a.waitForFunction(() => { const f = document.getElementById("sucesos-interruptor"); return !!f && !f.closest(".interruptor").hidden; }, null, { timeout: 15000 });
  const antes = await a.evaluate(() => ({ on: document.getElementById("sucesos-interruptor").getAttribute("aria-checked"), etiqueta: document.getElementById("sucesos-etiqueta").textContent }));
  nota("1 the owner sees the switch, off", antes);
  verifica(antes.on === "false", `switch should start off: ${antes.on}`);
  const invitadoVe = await b.evaluate(() => { const f = document.getElementById("sucesos-interruptor"); return !!f && !f.closest(".interruptor").hidden; });
  verifica(!invitadoVe, "the guest must not see the switch row");
  verifica(fichero() === null, "nothing written while off");
  verifica(await b.evaluate(() => globalThis.__numinia.sucesos.lista().length === 0 && !document.getElementById("sucesos-panel")), "no event and no card (no lazy chunk) in a world without events");

  // ---- 2) on: the file is written, the guest lists the event, only the owner's card shows ----
  await a.locator("#sucesos-interruptor").click();
  await a.waitForFunction(() => document.getElementById("sucesos-interruptor").getAttribute("aria-checked") === "true", null, { timeout: 15000 });
  await b.waitForFunction(() => globalThis.__numinia.sucesos.interruptor.activa() && globalThis.__numinia.sucesos.lista().length === 1, null, { timeout: 15000 });
  const f1 = fichero();
  nota("2 on: sucesos.json written, the guest lists the event", { fichero: f1 });
  verifica(f1 && f1.schema === "numinia-engine/sucesos@1" && f1.activa === true && f1.sucesos.length === 1, "sucesos.json after the switch");
  await a.waitForSelector("#sucesos-panel:not([hidden])", { timeout: 20000 });
  const cartaA = await a.evaluate(() => ({ titulo: document.querySelector("#sucesos-panel h3").textContent, lanzar: !document.getElementById("sucesos-lanzar").hidden, barra: !document.querySelector("#sucesos-panel progress").hidden }));
  nota("2 the owner's card offers Launch", cartaA);
  verifica(cartaA.lanzar && !cartaA.barra, "an asleep event: Launch and no bar");
  verifica(await oculta(b), "the guest has no card while nothing happens");
  await foto(a, "1-encendido");

  // ---- 3) launch from the card: both cards count down, then show the bar running ----
  await a.locator("#sucesos-lanzar").click();
  await b.waitForSelector("#sucesos-panel:not([hidden])", { timeout: 20000 });
  const cuenta = await b.evaluate(() => document.getElementById("sucesos-panel").innerText);
  nota("3 the guest's card counts down", { cuenta });
  verifica(/\d+ s/.test(cuenta), `countdown text: ${cuenta}`);
  await b.waitForFunction(() => { const p = document.querySelector("#sucesos-panel progress"); return p && !p.hidden && /%/.test(document.getElementById("sucesos-panel").innerText); }, null, { timeout: 40000 });
  const marcha = await b.evaluate(() => ({ texto: document.getElementById("sucesos-panel").innerText, valor: document.querySelector("#sucesos-panel progress").value, boton: document.getElementById("sucesos-lanzar").hidden }));
  nota("3 the guest's card shows it running", marcha);
  verifica(marcha.boton, "no Launch while it runs");
  await foto(b, "2-en-marcha");
  // «Look»: the answer reaches only the asker
  await b.locator("#sucesos-mirar").click();
  await b.waitForFunction(() => /%/.test(document.querySelector("#sucesos-panel .estado").textContent), null, { timeout: 10000 });
  verifica(await a.evaluate(() => !/%/.test(document.querySelector("#sucesos-panel .estado").textContent)), "the answer is for who asked");

  // ---- 4) off: both cards go, the file keeps the event ----
  await a.locator("#sucesos-interruptor").click();
  await a.waitForFunction(() => document.getElementById("sucesos-interruptor").getAttribute("aria-checked") === "false", null, { timeout: 15000 });
  await b.waitForFunction(() => !globalThis.__numinia.sucesos.interruptor.activa() && document.getElementById("sucesos-panel").hidden, null, { timeout: 15000 });
  verifica(await oculta(a), "the owner's card goes too");
  const f2 = fichero();
  nota("4 off: the cards are gone and the file keeps the event", { activa: f2?.activa, sucesos: f2?.sucesos.length });
  verifica(f2 && f2.activa === false && f2.sucesos.length === 1, "sucesos.json after switching off");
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
