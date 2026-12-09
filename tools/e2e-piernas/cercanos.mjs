// e2e leg V4 (the HTML list of what is nearby, for screen readers and keyboards). Two people (one context each: tabs of one context are the
// same guest): A watches, B comes in and stands 6 m from A. Checks, as A:
//  1. B is in the list by name («Nombre (Persona), a 6 m, …») and the accessibility tree (`locator.ariaSnapshot()`) names B and gives B's
//     row its «Saludar» and «Marcar destino» buttons — while the list is invisible to sight (1 px, `.solo-lector`) and its buttons are out of the Tab order;
//  2. a still world writes nothing: no DOM mutation in the list for 3 s;
//  3. the key Y opens it as a panel (aria-expanded, focus on the first row), ↓ walks the rows, Enter on B's «Saludar» makes A wave
//     (the house gesture, seen by `gestos.deQuien`), Enter on «Marcar destino» marks B on the map (aria-pressed), again clears it;
//  4. Escape closes it and gives the focus back; the bar's button «Lo cercano» does the same as the key, both ways;
//  5. typing in the chat never opens it; B leaving takes B's row out of the list;
//  6. on a phone (390×844) the opened panel fits the screen and the buttons are at least 36 px tall.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/cercanos.mjs
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

// Both engines, one after the other (BROWSER=chromium|firefox runs one): the leg starts itself once per engine.
if (!process.env.BROWSER) {
  let rc = 0;
  for (const b of ["chromium", "firefox"]) { console.log(`--- ${b} ---`); const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname], { stdio: "inherit", env: { ...process.env, BROWSER: b } }); if (r.status !== 0) rc = 1; }
  process.exit(rc);
}
const ENGINE = process.env.BROWSER;

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || (ENGINE === "chromium" && !existsSync(CHROME))) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const browser = ENGINE === "firefox"
  ? await firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } })
  : await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const checks = {};
const T0 = Date.now();
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; console.error(`[t+${Math.round((Date.now() - T0) / 100) / 10}s] ${k} ${v ? "ok" : "FAIL"}`); }; // progress on stderr: where the 120 s go
const contexto = async (o = { viewport: { width: 1600, height: 900 } }) => {
  const c = await browser.newContext(o);
  await c.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  return c;
};
const open = async (ctx, url = BASE) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who && globalThis.__numinia.viajar.estado.recibido, null, { timeout: 60000 });
  return p;
};
const ent = (p) => p.evaluate(() => globalThis.__numinia.session.entity);
const espera = (p, f, arg, ms = 12000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true).catch(() => false);
const nombreDe = async (p, quien) => { await p.evaluate(() => globalThis.__numinia.viajar.pedirGente()); await p.waitForFunction((q) => globalThis.__numinia.viajar.estado.gente.some((g) => g.quien === q), quien, { timeout: 30000 }); return p.evaluate((q) => globalThis.__numinia.viajar.estado.gente.find((g) => g.quien === q).nombre, quien); };
const activo = (p) => p.evaluate(() => { const e = document.activeElement; return { id: e?.id ?? "", tag: e?.tagName ?? "", accion: e?.dataset?.accion ?? "", fila: e?.closest?.("li")?.dataset?.id ?? "", dentro: !!e?.closest?.("#cercanos") }; });

try {
  // A needs room for the panel; B only has to be in the world: a small viewport keeps the software rasteriser's work (every open page draws) low
  const ctxA = await contexto({ viewport: { width: 1000, height: 600 } }), ctxB = await contexto({ viewport: { width: 480, height: 300 } });
  const a = await open(ctxA), b = await open(ctxB);
  console.error(`[t+${Math.round((Date.now() - T0) / 100) / 10}s] both pages open`);
  const A = await ent(a), B = await ent(b);
  const nB = await nombreDe(a, B);
  await b.evaluate(() => globalThis.__numinia.viajar.irAPunto(4, 2));
  await a.evaluate(() => globalThis.__numinia.viajar.irAPunto(4, 8));
  // wait for what the next line reads (B's position, both arrived) instead of a fixed 3.5 s: under load `remotePositions()` may not hold B yet
  await espera(a, (q) => { const n = globalThis.__numinia, r = n.session.remotePositions().find((x) => x.id === q), y = n.session.selfPosition(1); return !!r && Math.hypot(r.x - y.x, r.z - y.z) <= 8; }, B, 60000);
  await a.evaluate((q) => { const n = globalThis.__numinia, r = n.session.remotePositions().find((x) => x.id === q), y = n.session.selfPosition(1); if (r) n.view.cam.mirarHacia(Math.atan2(-(r.x - y.x), -(r.z - y.z))); }, B);
  const idB = `p${B}`;

  // ---- 1. in the list, in the accessibility tree, invisible and out of the Tab order ----
  const enLista = await espera(a, (id) => globalThis.__numinia.cercanos.lista().some((f) => f.id === id && f.d <= 8), idB, 60000); // B is in the list AND both have arrived (the order of the rows changes while someone walks)
  // both have settled: the rows say the same thing for 3 s in a row (a row is rewritten when its words change, e.g. «a 7 m» → «a 6 m»)
  { let antes = "", desde = Date.now(); for (let i = 0; i < 200 && Date.now() - desde < 3000; i++) { const t = await a.evaluate(() => globalThis.__numinia.cercanos.lista().map((f) => f.texto).join("|")); if (t !== antes) { antes = t; desde = Date.now(); } await a.waitForTimeout(250); } }
  const fila = enLista ? await a.evaluate((id) => globalThis.__numinia.cercanos.lista().find((f) => f.id === id), idB) : null;
  ok("enLista", enLista && fila.nombre === nB && fila.quien === B && fila.acciones.join() === "saludar,destino" && /^.+ \((Persona|Person)\), (a |about )?\d+ ?m/.test(fila.texto), { fila, nB, B });
  const arbol = await a.locator("#cercanos").ariaSnapshot().catch((e) => String(e));
  ok("arbolAccesible", arbol.includes(nB) && /button "(Saludar a|Wave at) /.test(arbol) && /button "(Marcar destino|Mark )/.test(arbol) && /heading "(Lo cercano|Nearby)"/.test(arbol), { arbol: arbol.slice(0, 600) });
  const oculto = await a.evaluate(() => { const r = document.getElementById("cercanos").getBoundingClientRect(); return { ancho: r.width, alto: r.height, tabs: [...document.querySelectorAll("#cercanos button")].map((x) => x.tabIndex) }; });
  ok("invisibleYFueraDelTab", oculto.ancho <= 2 && oculto.alto <= 2 && oculto.tabs.length >= 2 && oculto.tabs.every((t) => t === -1), { oculto });

  // ---- 2. a still world writes nothing ----
  await a.evaluate(() => { const n = { n: 0 }; globalThis.__muta = n; new MutationObserver((l) => { n.n += l.length; }).observe(document.getElementById("cercanos"), { subtree: true, childList: true, characterData: true, attributes: true }); });
  await a.waitForTimeout(3000);
  const muta = await a.evaluate(() => globalThis.__muta.n);
  ok("mundoQuietoNoEscribe", muta === 0, { mutaciones: muta });

  // ---- 3. the key opens it; arrows; «Saludar» and «Marcar destino» with the keyboard ----
  await a.evaluate(() => { document.activeElement?.blur?.(); });
  await a.keyboard.press("KeyY");
  const abierta = await espera(a, () => globalThis.__numinia.cercanos.abierto(), null, 12000);
  const geo = await a.evaluate(() => { const r = document.getElementById("cercanos").getBoundingClientRect(); return { x: r.x, y: r.y, ancho: r.width, alto: r.height, expandido: document.getElementById("cercanos-abrir")?.getAttribute("aria-expanded"), tabs: [...document.querySelectorAll("#cercanos li button")].map((x) => x.tabIndex) }; });
  const f0 = await activo(a);
  ok("teclaAbre", abierta && geo.ancho > 200 && geo.alto > 60 && geo.expandido === "true" && f0.dentro && f0.tag === "BUTTON" && geo.tabs.every((t) => t === 0), { geo, f0 });
  let llego = false;
  for (let i = 0; i < 60 && !llego; i++) {
    const f = await activo(a);
    if (f.fila === idB && f.accion === "saludar") llego = true; else await a.keyboard.press(f.fila === idB ? "ArrowLeft" : "ArrowDown");
  }
  ok("flechasLlegan", llego, { activo: await activo(a) });
  await a.keyboard.press("Enter");
  const saludo = await espera(a, (q) => globalThis.__numinia.gestos.deQuien(q) === "saludar", A, 12000);
  ok("saludarConTeclado", saludo, { activo: await activo(a), filas: await a.evaluate(() => [...document.querySelectorAll("#cercanos li")].map((l) => l.dataset.id + ":" + l.querySelectorAll("button").length)), deQuien: await a.evaluate((q) => globalThis.__numinia.gestos.deQuien(q), A), A });
  await a.keyboard.press("ArrowRight");
  const f1 = await activo(a);
  // Enter marks B on the map. A marker that blinks out of the map for a moment (a late snapshot on a loaded machine) is said «ya no está en el mapa»: press again, up to 3 times
  let marcado = false;
  for (let i = 0; i < 3 && !marcado; i++) { await a.keyboard.press("Enter"); marcado = await espera(a, (id) => globalThis.__numinia.mapa.destino()?.id === id, idB, 6000); }
  const pulsado = await a.evaluate((id) => document.querySelector(`#cercanos li[data-id="${id}"] button[data-accion="destino"]`)?.getAttribute("aria-pressed"), idB);
  ok("destinoConTeclado", f1.accion === "destino" && marcado && pulsado === "true", { f1, pulsado, destino: await a.evaluate(() => globalThis.__numinia.mapa.destino()) });
  let quitado = false;
  for (let i = 0; i < 3 && !quitado; i++) { await a.keyboard.press("Enter"); quitado = await espera(a, () => globalThis.__numinia.mapa.destino() === null, null, 6000); if (!quitado && !(await a.evaluate(() => globalThis.__numinia.mapa.destino()))) quitado = true; }
  ok("destinoSeQuita", quitado, {});

  // ---- 4. Escape closes and gives the focus back; the bar's button and the key are the same switch ----
  await a.keyboard.press("Escape");
  const cerrada = await espera(a, () => !globalThis.__numinia.cercanos.abierto(), null, 12000);
  const f2 = await activo(a);
  ok("escapeCierra", cerrada && !f2.dentro && (await a.evaluate(() => document.getElementById("cercanos-abrir").getAttribute("aria-expanded"))) === "false", { f2 });
  await a.click("#cercanos-abrir");
  const porBoton = await espera(a, () => globalThis.__numinia.cercanos.abierto(), null, 12000);
  await a.click("#cercanos-abrir");
  const porBoton2 = await espera(a, () => !globalThis.__numinia.cercanos.abierto(), null, 12000);
  ok("botonAbreYCierra", porBoton && porBoton2, { porBoton, porBoton2, caja: await a.evaluate(() => { const b = document.getElementById("cercanos-abrir"), r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, expandido: b.getAttribute("aria-expanded") }; }) });

  // ---- 5. typing in the chat never opens it; B leaving takes B's row away ----
  await a.keyboard.press("Enter");
  await a.keyboard.type("tt");
  const abiertaAlEscribir = await a.evaluate(() => globalThis.__numinia.cercanos.abierto());
  await a.keyboard.press("Escape");
  ok("escribirNoLaAbre", !abiertaAlEscribir, {});
  await ctxB.close();
  const sinB = await espera(a, (id) => !globalThis.__numinia.cercanos.lista().some((f) => f.id === id), idB, 15000);
  ok("seVaB", sinB, {});

  // ---- 6. a phone ----
  const ctxM = await contexto({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...(ENGINE === "chromium" ? { isMobile: true } : {}) });
  const m = await open(ctxM);
  await m.evaluate(() => globalThis.__numinia.cercanos.abrir());
  await m.waitForTimeout(500);
  const mv = await m.evaluate(() => { const r = document.getElementById("cercanos").getBoundingClientRect(), bs = [...document.querySelectorAll("#cercanos li button")]; return { dentro: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 200, botones: bs.length, minAlto: bs.length ? Math.min(...bs.map((x) => x.getBoundingClientRect().height)) : 99, boton: !!document.getElementById("cercanos-abrir") }; });
  ok("movil", mv.dentro && mv.boton && mv.minAlto >= 36, { mv });
  await ctxM.close();
  await ctxA.close();
} catch (e) { checks.excepcion = { ok: false, error: String(e).split("\n").slice(0, 24).join(" | ") }; }
await browser.close();

const allOk = Object.values(checks).every((c) => c.ok) && errors.length === 0 && Object.keys(checks).length >= 12;
console.log(JSON.stringify({ checks, errors }, null, 1));
console.log(ENGINE);
console.log(allOk ? "E2E CERCANOS OK" : "E2E CERCANOS FALLA");
process.exit(allOk ? 0 : 1);
