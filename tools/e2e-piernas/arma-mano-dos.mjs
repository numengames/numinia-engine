// e2e leg (MIS-246 Y2 part 1, two pages): the carried weapon is in the avatar's hand on EVERY page. Starts its own server and page on
// spare ports with a COPY of the example world in which the quest «Primeros pasos» has one step — picking up the box — that hands over an
// objeto@1 weapon (aventura/objetos/espada-de-luz.json, its model the Farolillo .glb the server already holds). Then:
//  - page A (a guest) takes the quest from Alma and picks up the box: the weapon arrives in A's Bolsa (never in B's);
//  - nothing is in anyone's hand yet; A equips it (the server decides, shared state a:<entity>): A's page AND B's page (another guest, another
//    browser context) load and draw a weapon on A's avatar (A's page keys it `self#arma`, B's page `<A's entity>#arma`), none on B's own;
//  - B never receives A's inventory; A puts it back in the Reserva: it leaves the hand on both pages.
// Env: SHOTS=<folder> saves pictures; E2E_SERVER_PORT / E2E_VITE_PORT (default 8915 / 5315); CHROME. Exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8915), VP = Number(process.env.E2E_VITE_PORT ?? 5315);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const FAROLILLO = "911db167762103bbf472a72941f59c22f0c8953d631185b3225d89d87e89baaa";
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-arma2-"));
const aventura = join(tmp, "aventura");
cpSync(join(REPO, "aventuras/ejemplo"), aventura, { recursive: true });
mkdirSync(join(aventura, "objetos"), { recursive: true });
writeFileSync(join(aventura, "objetos/espada-de-luz.json"), JSON.stringify({ formato: "objeto@1", id: "espada-de-luz", tipo: "arma", clase: "espada", nombre: "Espada de luz", competencia: "Esgrima", modelo: FAROLILLO }));
const mpath = join(aventura, "misiones/primeros-pasos.json"), mision = JSON.parse(readFileSync(mpath, "utf8"));
mision.pasos = [{ id: "caja", tipo: "coge", texto: "Recupera la caja de herramientas de Bruno", cosa: "caja-de-bruno", otorga: "espada-de-luz" }];
writeFileSync(mpath, JSON.stringify(mision));

const procs = [];
const arrancar = (cmd, args, env, log) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre: log }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), AVENTURA_DIR: aventura, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones") }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/a/${FAROLILLO}.glb`).catch(() => null); if (r.ok && s) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { errors }, checks = {};
let ok = false;
const abrir = async () => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } }); // a fresh context = a fresh guest
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 40000 });
  return p;
};
const yo = (p) => p.evaluate(() => globalThis.__numinia.session.selfPosition(1));
/** Walk with the keyboard until within `cerca` metres of (x, z). */
async function caminar(p, x, z, cerca = 1.2, maxMs = 40000) {
  await p.bringToFront();
  const t = Date.now();
  let d = Infinity;
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z;
    d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
  return Math.round(d * 10) / 10;
}
const esperar = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms });
const puestos = (p) => p.evaluate(() => globalThis.__numinia.view.puestos());
const armas = async (p) => Object.fromEntries(Object.entries(await puestos(p)).filter(([k]) => k.endsWith("#arma")));

try {
  const a = await abrir(), b = await abrir();
  const entA = await a.evaluate(() => globalThis.__numinia.session.entity), entB = await b.evaluate(() => globalThis.__numinia.session.entity);
  checks.dosPersonas = entA !== entB;
  checks.servidorSinQuejas = !/objeto@1 inválido/.test(procs[0].log());
  // A takes the quest from Alma and picks up the box (the one step of the copy)
  await esperar(a, () => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"));
  const alma = await a.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma"));
  await caminar(a, alma.at.x, alma.at.z + 1.5);
  await esperar(a, () => /hablar con Alma/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 8000);
  await a.keyboard.press("KeyE");
  await esperar(a, () => !document.getElementById("dialogo").hidden, null, 5000);
  await a.keyboard.press("Digit1");
  await esperar(a, () => (globalThis.__numinia.misiones.dialogo()?.texto ?? "").length > 0, null, 5000);
  await a.keyboard.press("Digit1");
  await esperar(a, () => globalThis.__numinia.misiones.libro().some((m) => m.id === "primeros-pasos" && m.lista.length === 1), null, 5000);
  await a.keyboard.press("Digit1");
  await esperar(a, () => document.getElementById("dialogo").hidden, null, 5000);
  if (await a.evaluate(() => !document.getElementById("libro").hidden)) await a.keyboard.press("KeyJ");
  const caja = (await a.evaluate(() => globalThis.__numinia.misiones.objetivos()))[0];
  out.caja = { objetivo: caja, distancia: await caminar(a, caja.x, caja.z + 1) };
  await esperar(a, () => /coger la caja/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 8000);
  await a.keyboard.press("KeyE");
  await esperar(a, () => (globalThis.__numinia.inventario?.lista?.() ?? []).some((o) => o.clase === "espada"), null, 8000);
  const espada = await a.evaluate(() => globalThis.__numinia.inventario.lista().find((o) => o.clase === "espada"));
  checks.llegaAlaBolsaDeA = !!espada && espada.tipo === "arma" && espada.portado === false && espada.modelo === FAROLILLO;
  await b.waitForTimeout(600);
  checks.bNoRecibeElInventarioDeA = (await b.evaluate(() => globalThis.__numinia.inventario.lista())).length === 0;
  checks.nadaEnLaManoAntes = Object.keys(await armas(a)).length === 0 && Object.keys(await armas(b)).length === 0;
  // A equips it: the server shares it, both pages draw it on A's avatar
  const r = await a.evaluate((id) => globalThis.__numinia.inventario.equipar(id), espada.id);
  checks.equipa = r.ok === true;
  const alza = () => esperar(a, () => Object.values(globalThis.__numinia.view.puestos()).some((x) => x.cargado), null, 20000);
  await alza();
  await esperar(b, (ent) => { const v = globalThis.__numinia.view.puestos()[`${ent}#arma`]; return !!v && v.cargado; }, entA, 20000);
  await a.waitForTimeout(500); await b.waitForTimeout(500); // a few frames: the capsule or the hand bone moves it into place
  out.enA = await armas(a); out.enB = await armas(b);
  checks.bVeLaArmaEnA = !!out.enB[`${entA}#arma`] && out.enB[`${entA}#arma`].donde === "mano" && out.enB[`${entA}#arma`].dibujado === true && out.enB[`${entA}#arma`].model === FAROLILLO;
  checks.aTienePuestoPropio = Object.values(out.enA).length === 1 && Object.values(out.enA)[0].donde === "mano" && Object.values(out.enA)[0].cargado === true;
  checks.bSinArmaPropia = !Object.keys(out.enB).some((k) => k.startsWith("self") || k.startsWith(`${entB}#`));
  checks.bSabeQuienLaLleva = await b.evaluate((ent) => Object.keys(globalThis.__numinia.inventario.armasEnMano()).map(Number).includes(ent), entA);
  checks.bSigueSinInventarioDeA = (await b.evaluate(() => globalThis.__numinia.inventario.lista())).length === 0;
  if (SHOTS) { await a.screenshot({ path: `${SHOTS}/arma-mano-dos-a.png` }); await b.screenshot({ path: `${SHOTS}/arma-mano-dos-b.png` }); }
  // A puts it back in the Reserva: it leaves the hand on both pages
  const r2 = await a.evaluate((id) => globalThis.__numinia.inventario.desequipar(id), espada.id);
  checks.desequipa = r2.ok === true;
  await esperar(b, (ent) => !(`${ent}#arma` in globalThis.__numinia.view.puestos()), entA, 8000);
  await esperar(a, () => Object.keys(globalThis.__numinia.view.puestos()).filter((k) => k.endsWith("#arma")).length === 0, null, 8000);
  checks.sinArmaEnNinguna = Object.keys(await armas(a)).length === 0 && Object.keys(await armas(b)).length === 0;
  checks.sinErrores = errors.length === 0;
  out.checks = checks;
  ok = Object.values(checks).every(Boolean);
} catch (e) { errors.push(String(e?.stack ?? e)); }
finally {
  out.ok = ok; out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close().catch(() => {});
  for (const { p, log, nombre } of procs) { if (!ok) console.error(`--- ${nombre} ---\n${log().slice(-2500)}`); p.kill("SIGTERM"); }
  rmSync(tmp, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}
