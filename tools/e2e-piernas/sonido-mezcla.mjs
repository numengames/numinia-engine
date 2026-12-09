// e2e leg V6 (the sound mix in a real browser), chromium + firefox: the page exposes what the audio graph holds
// (`__numinia.audio.ganancias()`, read back from the Web Audio nodes) and the leg checks it. Keyboard only: O → «Ajustes» →
// «Sonido»; «Avisos» (the notices' own volume) moves with ArrowLeft and the effects' node does not follow; «Sonido mono» is
// switched with Space, the master folds to one channel and the status line says it; both are kept on reload (applied before
// anything sounds, read from the nodes after the first gesture); «Restablecer» puts everything back. No page errors.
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

const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.ajustes && !!globalThis.__numinia.audio && document.querySelectorAll("#ajustes-grupos .ajuste").length > 0, null, { timeout: 30000 });
/** A gesture (the context is built suspended until then), then the graph is built and read. */
const gesto = async (p) => { await p.mouse.click(240, 150); await p.waitForFunction(() => globalThis.__numinia.audio.preparar().grafo && globalThis.__numinia.audio.estado().contexto === "running", null, { timeout: 15000 }); };
const leer = (p) => p.evaluate(() => { const g = globalThis.__numinia.audio.ganancias(); return { grafo: g.grafo, salida: g.salida, canales: g.canales, avisos: g.volumen.interfaz, efectos: g.volumen.efectos, general: g.volumen.master, musica: g.volumen.musica }; });
/** The nodes move with a time constant (setTargetAtTime): wait until they read what we expect, within a small error. */
const hasta = (p, esperado) => p.waitForFunction((e) => {
  const g = globalThis.__numinia.audio.ganancias();
  const v = { avisos: g.volumen.interfaz, efectos: g.volumen.efectos, general: g.volumen.master };
  return Object.entries(e).every(([k, x]) => (k === "salida" ? g.salida === x : Math.abs(v[k] - x) < 0.01));
}, esperado, { timeout: 10000 }).then(() => true, () => false);
async function tabHasta(p, id, max = 120) {
  for (let i = 1; i <= max; i++) {
    await p.keyboard.press("Tab");
    if (await p.evaluate((x) => document.activeElement?.id === x, id)) return i;
  }
  return -1;
}
async function abrirCategoria(p, cat) {
  const tab = p.locator(`#ajustes nav button[data-cat="${cat}"]`);
  if (await tab.isVisible()) return tab.click();
  const cab = p.locator(`#ajustes .cat-cab[data-cat="${cat}"]`);
  if ((await cab.getAttribute("aria-expanded")) !== "true") await cab.click();
}
async function abrirMenu(p) {
  await p.keyboard.press("KeyO");
  await p.waitForFunction(() => !document.getElementById("menu-lista").hidden && document.activeElement?.id === "ajustes-abrir", null, { timeout: 10000 });
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.getElementById("ajustes").open, null, { timeout: 10000 });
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
    // 0. the page may have built the graph already (the world's own sounds): either way reading it builds nothing and has the shape
    r.sinGrafo = await p.evaluate(() => globalThis.__numinia.audio.ganancias());
    c.formaDeLaLectura = typeof r.sinGrafo.grafo === "boolean" && (r.sinGrafo.grafo ? Object.keys(r.sinGrafo.volumen).length === 8 : Object.keys(r.sinGrafo.volumen).length === 0);
    // 1. defaults, read from the nodes
    await gesto(p);
    await hasta(p, { avisos: 1, efectos: 0.8, general: 0.8, salida: "estereo" });
    r.defecto = await leer(p);
    c.defectos = r.defecto.avisos === 1 && Math.abs(r.defecto.efectos - 0.8) < 0.01 && r.defecto.salida === "estereo" && r.defecto.canales === 2;

    // 2. «Avisos» by keyboard: its node moves, the effects' node stays
    await abrirMenu(p);
    await abrirCategoria(p, "sonido");
    r.tabsHastaAvisos = await tabHasta(p, "ajuste-sonido.avisos");
    for (let i = 0; i < 12; i++) await p.keyboard.press("ArrowLeft"); // 100 → 40, steps of 5
    await p.waitForFunction(() => globalThis.__numinia.ajustes.get("sonido.avisos") === 40, null, { timeout: 10000 });
    c.avisosSeMueven = await hasta(p, { avisos: 0.4, efectos: 0.8 });
    r.avisos = await leer(p);
    await p.waitForTimeout(700); // the status waits 400 ms after a slider moves
    r.estadoAvisos = await p.evaluate(() => document.getElementById("ajustes-estado").textContent);
    c.lectorDiceAvisos = /Avisos/i.test(r.estadoAvisos) && /40/.test(r.estadoAvisos);

    // 3. «Sonido mono» by keyboard (Space on the checkbox)
    r.tabsHastaMono = await tabHasta(p, "ajuste-sonido.mono");
    c.monoTieneEtiqueta = await p.evaluate(() => { const e = document.getElementById("ajuste-sonido.mono"); return !!e?.labels?.length && !!e.getAttribute("aria-describedby"); });
    await p.keyboard.press("Space");
    await p.waitForFunction(() => globalThis.__numinia.ajustes.get("sonido.mono") === true, null, { timeout: 10000 });
    c.monoPlegaElMaster = await hasta(p, { salida: "mono" });
    r.mono = await leer(p);
    c.monoUnCanal = r.mono.salida === "mono" && r.mono.canales === 1;
    c.monoNoTocaVolumenes = Math.abs(r.mono.avisos - 0.4) < 0.01 && Math.abs(r.mono.efectos - 0.8) < 0.01;
    await p.waitForTimeout(700);
    r.estadoMono = await p.evaluate(() => document.getElementById("ajustes-estado").textContent);
    c.lectorDiceMono = /mono/i.test(r.estadoMono);
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => !document.getElementById("ajustes").open, null, { timeout: 10000 });

    // 4. kept per device: reload and read the nodes again
    r.guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("numinia.ajustes") ?? "{}").valores ?? {});
    c.seGuardan = r.guardado["sonido.avisos"] === 40 && r.guardado["sonido.mono"] === true;
    await p.reload();
    await listo(p);
    await gesto(p);
    c.recargadoAvisos = await hasta(p, { avisos: 0.4, efectos: 0.8, salida: "mono" });
    r.recargado = await leer(p);

    // 5. an agent asks for «Avisos» at 0: the node never goes under the accessibility floor; out of range is refused with the path
    r.agenteCero = await p.evaluate(() => globalThis.__numinia.ajustes.set("sonido.avisos", 0));
    c.avisosNoSeCallan = await hasta(p, { avisos: 0.2 });
    r.suelo = await leer(p);
    r.agenteFuera = await p.evaluate(() => globalThis.__numinia.ajustes.set("sonido.avisos", 400));
    c.fueraDeRangoSeRechaza = r.agenteFuera?.ok === false;

    // 6. «Restablecer» puts both back, on the nodes too
    await p.evaluate(() => globalThis.__numinia.ajustes.restablecer());
    c.restablecido = await hasta(p, { avisos: 1, efectos: 0.8, salida: "estereo" });
    r.final = await leer(p);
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
