// e2e leg (MIS-246 Y2 part 2, two pages): a relic shows as a card and can be read. Starts its own server and page on spare ports with a COPY
// of the example world in which the quest «Primeros pasos» has one step — picking up the box — that hands over the relic the example already
// defines (aventura/objetos/lira-de-nyx.json: Competencia, property, Factor de Riesgo). Then:
//  - page A (a guest) takes the quest from Alma and picks up the box: the relic arrives in A's Bolsa, and B (another guest) sees no card yet;
//  - A opens the Bolsa and reads the relic WITH THE KEYBOARD ONLY: Enter on its slot shows the detail card (description, Competencia,
//    property, Factor de Riesgo and its consequence), Tab reaches the card itself (a labelled region), Tab again the «Equip» button, Enter equips;
//  - the server shares the carried relic: B's page lists it among `cards()` (what screen readers and agents read: role objeto, its name and one
//    line with the Competencia, property and risk) and in the inventory controller's `reliquiasALaVista()`; B never gets A's Bolsa;
//  - A puts it back: the card leaves B's page.
// Env: SHOTS=<folder> saves pictures; E2E_SERVER_PORT / E2E_VITE_PORT (default 8935 / 5335); CHROME. Exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8935), VP = Number(process.env.E2E_VITE_PORT ?? 5335);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-reliquia-"));
const aventura = join(tmp, "aventura");
cpSync(join(REPO, "aventuras/ejemplo"), aventura, { recursive: true });
const lira = JSON.parse(readFileSync(join(aventura, "objetos/lira-de-nyx.json"), "utf8"));
const mpath = join(aventura, "misiones/primeros-pasos.json"), mision = JSON.parse(readFileSync(mpath, "utf8"));
mision.pasos = [{ id: "caja", tipo: "coge", texto: "Recupera la caja de herramientas de Bruno", cosa: "caja-de-bruno", otorga: lira.id }];
writeFileSync(mpath, JSON.stringify(mision));

const procs = [];
const arrancar = (cmd, args, env, log) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre: log }); return p; };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), AVENTURA_DIR: aventura, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones") }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { errors }, checks = {};
let ok = false;
const abrir = async () => {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } }); // a fresh context = a fresh guest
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
const fichasDe = (p) => p.evaluate(() => globalThis.__numinia.session.features.cards().filter((c) => c.feature === "inventario"));

try {
  const a = await abrir(), b = await abrir();
  const entA = await a.evaluate(() => globalThis.__numinia.session.entity);
  checks.dosPersonas = entA !== await b.evaluate(() => globalThis.__numinia.session.entity);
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
  await esperar(a, (c) => (globalThis.__numinia.inventario?.lista?.() ?? []).some((o) => o.clase === c), lira.clase, 8000);
  const reliquia = await a.evaluate((c) => globalThis.__numinia.inventario.lista().find((o) => o.clase === c), lira.clase);
  checks.llegaAlaBolsaDeA = !!reliquia && reliquia.tipo === "reliquia" && reliquia.portado === false && reliquia.competencia === lira.competencia && reliquia.propiedad === lira.propiedad && reliquia.consecuencia === lira.factorRiesgo.consecuencia;
  await b.waitForTimeout(600);
  checks.bSinFichaAun = (await fichasDe(b)).length === 0;
  checks.bNoRecibeLaBolsaDeA = (await b.evaluate(() => globalThis.__numinia.inventario.lista())).length === 0;

  // A opens the Bolsa and reads the relic with the keyboard only
  await a.keyboard.press("KeyI");
  await esperar(a, () => document.getElementById("inventario")?.open === true || !document.getElementById("inventario")?.hidden, null, 8000);
  await esperar(a, () => document.activeElement?.classList?.contains("hueco"), null, 5000);
  await a.keyboard.press("Enter"); // the first slot of the Bolsa holds the relic
  await esperar(a, () => !!document.querySelector("#inventario .ficha-objeto dl.detalle"), null, 5000);
  const detalle = await a.evaluate(() => [...document.querySelectorAll("#inventario .ficha-objeto dl.detalle dt")].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]));
  out.detalle = detalle;
  const texto = JSON.stringify(detalle);
  checks.fichaDiceDescripcion = texto.includes(lira.descripcion);
  checks.fichaDiceCompetencia = texto.includes(lira.competencia);
  checks.fichaDicePropiedad = texto.includes(lira.propiedad);
  checks.fichaDiceElRiesgoYSuConsecuencia = texto.includes(lira.factorRiesgo.nombre) && texto.includes(lira.factorRiesgo.consecuencia);
  await a.keyboard.press("Tab");
  checks.tabLlegaALaFicha = await a.evaluate(() => { const e = document.activeElement; return !!e && e.classList.contains("ficha-objeto") && e.getAttribute("role") === "region" && (e.getAttribute("aria-label") ?? "").length > 0; });
  await a.keyboard.press("Tab");
  checks.tabLlegaAlBotonLlevar = await a.evaluate(() => /equip|llevar/i.test(document.activeElement?.textContent ?? ""));
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/reliquia-ficha-a.png` });
  await a.keyboard.press("Enter"); // «Equip»
  await esperar(a, () => globalThis.__numinia.inventario.lista().some((o) => o.portado), null, 8000);
  checks.equipaConElTeclado = true;

  // B reads the carried relic as a card (screen readers and agents) and from the controller
  await esperar(b, (ent) => globalThis.__numinia.session.features.cards().some((c) => c.feature === "inventario" && c.key.startsWith(`r:${ent}:`)), entA, 10000);
  const fichaB = (await fichasDe(b)).find((c) => c.key.startsWith(`r:${entA}:`));
  out.fichaEnB = fichaB;
  checks.bLeeLaFicha = !!fichaB && fichaB.role === "objeto" && fichaB.name === lira.nombre && fichaB.description.includes(lira.competencia) && fichaB.description.includes(lira.propiedad) && fichaB.description.includes(lira.factorRiesgo.nombre);
  const aLaVista = await b.evaluate(() => globalThis.__numinia.inventario.reliquiasALaVista());
  checks.bSabeQuienLaLleva = aLaVista.length === 1 && aLaVista[0].ent === entA && aLaVista[0].nombre === lira.nombre;
  checks.bSigueSinLaBolsaDeA = (await b.evaluate(() => globalThis.__numinia.inventario.lista())).length === 0;
  if (SHOTS) await b.screenshot({ path: `${SHOTS}/reliquia-ficha-b.png` });

  // A puts it back: the card leaves B's page
  const r = await a.evaluate((id) => globalThis.__numinia.inventario.desequipar(id), reliquia.id);
  checks.guarda = r.ok === true;
  await esperar(b, () => !globalThis.__numinia.session.features.cards().some((c) => c.feature === "inventario"), null, 8000);
  checks.laFichaSeVa = (await fichasDe(b)).length === 0 && (await b.evaluate(() => globalThis.__numinia.inventario.reliquiasALaVista())).length === 0;
  checks.sinErrores = errors.length === 0;
  out.checks = checks;
  ok = Object.values(checks).every(Boolean);
} catch (e) { errors.push(String(e?.stack ?? e)); out.checks = checks; }
finally {
  out.ok = ok; out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close().catch(() => {});
  for (const { p, log, nombre } of procs) { if (!ok) console.error(`--- ${nombre} ---\n${log().slice(-2500)}`); p.kill("SIGTERM"); }
  rmSync(tmp, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}
