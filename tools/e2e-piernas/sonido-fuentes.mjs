// e2e leg V6 part 2 (the source cap, accessibility first, silence while the tab is hidden, in a real browser), chromium + firefox.
// The page's ONE voice pool is read back (`__numinia.audio.voces()`): the cap follows the device tier; with the simple beacon ON
// the beacon's ping is an accessibility source and keeps its place when many world sounds fill the cap; with the tab hidden
// nothing new starts and the audio core sleeps, and when the tab is back everything sounds again. No page errors.
// Receives BASE. Prints JSON; exit 0 = right.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const BASE = BASE0 + (BASE0.includes("?") ? "&" : "?") + "pulso=2000";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const launchers = {
  chromium: () => chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }),
  firefox: () => firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }),
};
const ENGINES = (process.env.BROWSERS ?? "chromium,firefox").split(",");
const TOPES = { A: 32, B: 16, C: 8, D: 4 };

const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.ajustes && !!globalThis.__numinia.audio?.voces, null, { timeout: 30000 });
const gesto = async (p) => { await p.mouse.click(240, 150); await p.waitForFunction(() => globalThis.__numinia.audio.preparar().grafo && globalThis.__numinia.audio.estado().contexto === "running", null, { timeout: 15000 }); };
const voces = (p) => p.evaluate(() => globalThis.__numinia.audio.voces());
/** The pool's state is read through a promise: poll it from here (a page predicate cannot await). */
async function esperarVoces(p, cumple, veces = 40) {
  for (let i = 0; i < veces; i++) { const v = await voces(p); if (cumple(v)) return v; await p.waitForTimeout(250); }
  return null;
}

async function pierna(engine) {
  const r = { engine, errors: [], checks: {} };
  const c = r.checks;
  const browser = await launchers[engine]();
  try {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 300 }, locale: "es-ES" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => r.errors.push(String(e)));
    await p.goto(BASE);
    await listo(p);
    await gesto(p);

    // 1. the cap is the device tier's
    r.inicio = await voces(p);
    c.topeDelAparato = r.inicio.tope === TOPES[r.inicio.nivel] && r.inicio.nivel === (await p.evaluate(() => globalThis.__numinia.capacidades.nivel));

    // 2. the simple beacon ON: a beacon of light pings at its destination, as an accessibility source
    await p.evaluate(() => globalThis.__numinia.ajustes.set("sonido.baliza", true));
    await p.evaluate(() => globalThis.__numinia.view.beacon(30, 0, "destino", 60000));
    r.baliza = await esperarVoces(p, (v) => v.sonando.some((s) => s.id === "moneda"));
    c.balizaSuena = r.baliza !== null;
    const b = r.baliza?.sonando.find((s) => s.id === "moneda");
    c.balizaEsAccesible = !!b && b.accesible === true && b.bus === "efectos";

    // 3. many world sounds fill the cap: nothing above it, and the beacon's ping keeps its place though it is far and worth less
    await p.evaluate(() => globalThis.__numinia.audio.silenciar());
    r.lleno = await p.evaluate(async () => {
      const a = globalThis.__numinia.audio;
      const tope = (await a.voces()).tope;
      for (let i = 0; i < tope + 12; i++) await a.fuente({ id: `lleno-${i}`, bus: "efectos", prioridad: 95, posicion: { x: 1 + (i % 5), y: 1.6, z: 1 }, bucle: true, segundos: 20 });
      await a.fuente({ id: "baliza-lejos", bus: "efectos", prioridad: 10, accesible: true, posicion: { x: 38, y: 1.5, z: 0 }, bucle: true, segundos: 20 });
      return a.voces();
    });
    c.nuncaPasaDelTope = r.lleno.reales === r.lleno.tope;
    c.laBalizaConservaSuSitio = r.lleno.sonando.some((s) => s.id === "baliza-lejos" && s.real === true && s.accesible === true);
    c.lasDemasEsperan = r.lleno.virtuales > 0;

    // 4. the tab is hidden: the core sleeps and nothing new starts; when it is back everything works again
    await p.evaluate(() => globalThis.__numinia.audio.silenciar());
    const antes = (await voces(p)).ocultas;
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await p.waitForFunction(() => globalThis.__numinia.audio.estado().contexto === "suspended", null, { timeout: 10000 });
    r.oculta = await p.evaluate(async () => {
      const a = globalThis.__numinia.audio;
      const arranco = await a.fuente({ id: "oculta-1", bus: "efectos", posicion: { x: 1, y: 0, z: 0 }, segundos: 1 });
      return { pausas: a.estado().pausas, arranco, voces: await a.voces() };
    });
    c.ocultaDuermeElNucleo = r.oculta.pausas.includes("pagina");
    c.ocultaNoEmpiezaNada = r.oculta.arranco === false && r.oculta.voces.ocultas === antes + 1 && r.oculta.voces.sonando.length === 0;
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
    await p.waitForFunction(() => globalThis.__numinia.audio.estado().contexto === "running", null, { timeout: 10000 });
    r.vuelta = await p.evaluate(async () => {
      const a = globalThis.__numinia.audio;
      return { pausas: a.estado().pausas, arranco: await a.fuente({ id: "vuelta-1", bus: "efectos", posicion: { x: 1, y: 0, z: 0 }, segundos: 1 }) };
    });
    c.alVolverSuena = !r.vuelta.pausas.includes("pagina") && r.vuelta.arranco === true;
    c.sinErrores = r.errors.length === 0;
  } catch (e) {
    r.errors.push(String(e?.stack ?? e));
  } finally {
    await browser.close();
  }
  r.ok = Object.keys(r.checks).length > 0 && Object.values(r.checks).every(Boolean) && r.errors.length === 0;
  return r;
}

const out = { legs: [] };
for (const e of ENGINES) out.legs.push(await pierna(e));
out.ok = out.legs.every((l) => l.ok);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
