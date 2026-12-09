// e2e leg V7 part 1 (reduce motion + flash limiter), chromium + firefox. A browser that asks for reduced motion AND more contrast (emulated)
// starts with both settings on before the first frame (classes on <html>); then nothing moves by itself: no running CSS animation or
// transition anywhere in the page, a fire and a water next to the avatar draw the SAME picture twice 600 ms apart, and a beam standing at
// the avatar's feet never swells. The control (no reduce emulated) shows the leg can see motion: the same scene DOES change, and five beams
// at the avatar's feet swell at most 3 at a time (the screen's flash limiter, WCAG 2.3.1).
// Fresh world data comes from the caller. No page errors. Receives BASE. Prints JSON; exit 0 = right.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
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

const listo = (p) => p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.ajustes, null, { timeout: 15000 });
// the minimap is data (it redraws when positions arrive, once a few seconds after the page opens), not motion by itself: it is masked out of the pictures
const foto = async (p) => createHash("sha1").update(await p.screenshot({ mask: [p.locator("#minimapa")] })).digest("hex");

/** Fire and water at the avatar's side, a beam (or five) at its feet; returns what was placed. */
async function montar(p, rayos) {
  return p.evaluate(async (n) => {
    const g = globalThis.__numinia, e = g.elementos, h = e.aqui();
    e.poner("fuego", { x: h.x + 1.5, z: h.z + 1.5 });
    e.poner("agua", { x: h.x - 2.5, z: h.z + 1.5 });
    const yo = g.view.selfXZ?.() ?? h;
    for (let i = 0; i < n; i++) g.view.beacon(h.x, h.z, "v7", 20000);
    return { h, rayos: g.view.beaconCount() };
  }, rayos);
}

async function pierna(engine) {
  const r = { engine, errors: [] };
  const browser = await launchers[engine]();
  try {
    // --- reduced motion + more contrast, asked by the system
    const ctx = await browser.newContext({ viewport: { width: 480, height: 300 }, reducedMotion: "reduce", contrast: "more", locale: "es-ES" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => r.errors.push(String(e)));
    await p.goto(BASE);
    await listo(p);
    r.sistema = await p.evaluate(() => {
      const g = globalThis.__numinia, c = document.documentElement.classList;
      return { capMov: g.capacidades.menosMovimiento, capContraste: g.capacidades.masContraste, ajusteMov: g.ajustes.get("accesibilidad.menosMovimiento"), ajusteContraste: g.ajustes.get("accesibilidad.altoContraste"), claseMov: c.contains("menos-movimiento"), claseContraste: c.contains("alto-contraste") };
    });
    r.montado = await montar(p, 1);
    await p.waitForFunction(() => { const c = globalThis.__numinia.view.elementos.contar(); return c.agua > 0 && c.fuego > 0; }, null, { timeout: 10000 }).catch(() => {});
    // the page settles (late-loading pieces, the minimap's first redraws are not «motion by itself»): wait for two equal pictures in a row (at most 8 tries), THEN it must stay the same
    let previa = "";
    r.asentado = false;
    for (let i = 0; i < 8 && !r.asentado; i++) { await p.waitForTimeout(700); const f = await foto(p); r.asentado = f === previa; previa = f; }
    r.animaciones = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").map((a) => (a.animationName ?? a.transitionProperty ?? a.constructor.name) + " @ " + (a.effect?.target?.id || a.effect?.target?.tagName || "?")));
    r.quieto = [await foto(p), (await p.waitForTimeout(600), await foto(p)), (await p.waitForTimeout(600), await foto(p))];
    r.rayoQuieto = await p.evaluate(async () => { const v = globalThis.__numinia.view; const antes = v.rayos(); await new Promise((f) => setTimeout(f, 700)); return { antes, despues: v.rayos() }; });
    await ctx.close();

    // --- the control: the same scene with motion allowed does move, and the limiter holds
    const ctx2 = await browser.newContext({ viewport: { width: 480, height: 300 }, reducedMotion: "no-preference", locale: "es-ES" });
    const q = await ctx2.newPage();
    q.on("pageerror", (e) => r.errors.push(String(e)));
    await q.goto(BASE);
    await listo(q);
    r.control = { sistema: await q.evaluate(() => ({ ajusteMov: globalThis.__numinia.ajustes.get("accesibilidad.menosMovimiento"), claseMov: document.documentElement.classList.contains("menos-movimiento") })) };
    await montar(q, 0);
    await q.waitForFunction(() => { const c = globalThis.__numinia.view.elementos.contar(); return c.agua > 0 && c.fuego > 0; }, null, { timeout: 10000 }).catch(() => {});
    await q.waitForTimeout(1200);
    r.control.fotos = [await foto(q), (await q.waitForTimeout(600), await foto(q)), (await q.waitForTimeout(600), await foto(q))];
    // the swells of five beams made at the avatar's feet at once: sample every 40 ms for 1 s from the moment they exist; never more than 3 swell together
    r.control.rayos = await q.evaluate(async () => {
      const g = globalThis.__numinia, v = g.view, h = g.elementos.aqui(), muestras = [];
      for (let i = 0; i < 5; i++) v.beacon(h.x, h.z, "v7", 20000);
      for (let i = 0; i < 25; i++) { muestras.push(v.rayos().filter((x) => x.destello > 0).length); await new Promise((f) => setTimeout(f, 40)); }
      return { especial: v.rayos().every((x) => x.especial), total: v.rayos().length, muestras, max: Math.max(...muestras) };
    });
    await ctx2.close();
  } catch (e) { r.fallo = String(e).split("\n")[0]; }
  await browser.close();
  const distintas = (a) => new Set(a).size;
  r.ok = !r.fallo
    && r.sistema?.capMov === true && r.sistema?.capContraste === true && r.sistema?.ajusteMov === true && r.sistema?.ajusteContraste === true && r.sistema?.claseMov === true && r.sistema?.claseContraste === true
    && r.asentado === true && r.animaciones?.length === 0
    && distintas(r.quieto ?? []) === 1
    && r.rayoQuieto?.despues?.every((x) => x.destello === 0)
    && r.control?.sistema?.ajusteMov === false && r.control?.sistema?.claseMov === false
    && distintas(r.control?.fotos ?? []) > 1
    && r.control?.rayos?.especial === true && r.control.rayos.total === 5 && r.control.rayos.max >= 1 && r.control.rayos.max <= 3
    && r.errors.length === 0;
  return r;
}

const out = [];
for (const e of ENGINES) out.push(await pierna(e));
console.log(JSON.stringify(out, null, 1));
const ok = out.every((r) => r.ok);
console.log(ok ? "E2E MENOS-MOVIMIENTO OK" : "E2E MENOS-MOVIMIENTO FALLA");
process.exit(ok ? 0 : 1);
