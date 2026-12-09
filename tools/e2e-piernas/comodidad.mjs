// e2e leg V7 (comfort): (1) a browser that asks for reduced motion (`reducedMotion: "reduce"` emulated) starts with «Menos movimiento» on and
// the photo's white flash NEVER plays; (2) a normal browser taking photos in a burst sees at most 3 flashes start in any one-second window
// (the screen's single flash limiter) and at least one; (3) the seated-mode row exists in the settings, off by default (it needs a headset, so
// the tab shows the setting but nothing moves). Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const out = { ok: false, errors: [] };
const abrir = async (ctx) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => out.errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (globalThis.__numinia.carga?.estado ?? "listo") === "listo", null, { timeout: 100000 });
  return p;
};
/** The photo's flash element exists once the photo mode has been opened (one shot opens it): then count every time the page asks for the flash
 *  (`classList.add("ya")` restarts its animation), with the time, in window.__destellos. */
const vigilar = async (p) => {
  await p.evaluate(() => globalThis.__numinia.foto.disparar());
  await new Promise((r) => setTimeout(r, 1300)); // the opening shot's flash is out of the limiter's one-second window
  return p.evaluate(() => {
    const d = document.getElementById("foto-destello"); globalThis.__destellos = [];
    if (!d) return false;
    const add = d.classList.add.bind(d.classList);
    d.classList.add = (...c) => { if (c.includes("ya")) globalThis.__destellos.push(performance.now()); return add(...c); };
    return true;
  });
};
/** `n` shots at once (the flash is asked for at the start of each shot): returns the times the flash was asked for and played. */
const rafaga = async (p, n) => {
  await p.evaluate(async (n) => { await Promise.all(Array.from({ length: n }, () => globalThis.__numinia.foto.disparar())); }, n);
  return p.evaluate(() => globalThis.__destellos.slice());
};
try {
  // 1) reduced motion asked by the system
  const ctxR = await browser.newContext({ viewport: { width: 800, height: 500 }, reducedMotion: "reduce" });
  const r = await abrir(ctxR);
  out.reducido = await r.evaluate(() => ({ clase: document.documentElement.classList.contains("menos-movimiento"), ajuste: globalThis.__numinia.ajustes?.get("accesibilidad.menosMovimiento") ?? null, fila: globalThis.__numinia.ajustes?.get("controles.sentadoVR") ?? null }));
  out.reducido.vigila = await vigilar(r);
  const enReducido = await rafaga(r, 4);
  out.reducido.destellos = enReducido.length;
  await ctxR.close();
  // 2) a normal browser: a burst never goes over 3 flashes in any second
  const ctxN = await browser.newContext({ viewport: { width: 800, height: 500 } });
  const n = await abrir(ctxN);
  out.normal = { clase: await n.evaluate(() => document.documentElement.classList.contains("menos-movimiento")), vigila: await vigilar(n) };
  const t0 = Date.now();
  const marcas = await rafaga(n, 8);
  out.normal.disparos = 8; out.normal.ms = Date.now() - t0; out.normal.destellos = marcas.length;
  out.normal.maxPorSegundo = marcas.reduce((m, t, i) => Math.max(m, marcas.filter((u) => u >= t && u < t + 1000).length), 0);
  // 3) the seated-mode row is a real setting, off by default
  out.sentado = await n.evaluate(() => { const a = globalThis.__numinia.ajustes; const fila = a.lista?.().find?.((f) => f.id === "controles.sentadoVR") ?? null; return { valor: a.get("controles.sentadoVR"), enLista: fila ? { tipo: fila.tipo, defecto: fila.defecto } : "sin lista" }; });
  await ctxN.close();
  out.ok = out.reducido.clase === true && out.reducido.ajuste === true && out.reducido.vigila === true && out.reducido.destellos === 0
    && out.normal.clase === false && out.normal.vigila === true && out.normal.destellos >= 1 && out.normal.maxPorSegundo <= 3
    && out.sentado.valor === false && out.errors.length === 0;
} catch (e) { out.fallo = String(e).split("\n").slice(0, 4).join(" | "); }
await browser.close();
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);
