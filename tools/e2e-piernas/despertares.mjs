// e2e leg HID1 (principle 2, phones stay cool): how many timer wake-ups does the page make per second while it is visible and idle, and while it
// is hidden? An init script wraps setInterval / setTimeout / requestAnimationFrame BEFORE the page's own code runs and counts every
// callback, by the place that scheduled it (the stack line of the call). Then: 5 s visible and idle, the page is made hidden (document.hidden
// and visibilityState overridden + a visibilitychange event, exactly what a real tab switch tells the page), a second to settle, and 5 s hidden.
// Checks: the page's repaint timers (those that moved to packages/client/src/cada-visible.ts) are silent hidden and come back visible; hidden is at least VISIBLE_MIN_DROP
// callbacks/s under visible (the rest keep running on purpose: sound, wheel, voice and connection clocks). Prints the JSON (per-place counts, both phases); exit 0 only when right.
// What headless can and cannot tell: it counts the CALLBACKS the page schedules (the thing cadaVisible removes). It does not measure battery or CPU
// time, and headless Chromium does not throttle hidden tabs the way a phone does: a real tab in the background is also throttled by the browser (1 Hz,
// then deeper), which makes the saving on a real phone smaller for timers but does not touch the ones that keep a connection alive.
// Receives BASE (tools/e2e-piernas/README.md). Optional: HID_SALIDA=<file> writes the JSON there (for the before/after comparison).
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync, writeFileSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);

const FASE_S = 5;            // seconds counted in each phase
const VISIBLE_MIN_DROP = 8;  // hidden must be at least this many callbacks/s under visible (the migrated timers add up to ~20/s)
// the repaint timers moved to cadaVisible, as `file period`: only THESE must be silent hidden (the same files keep other timers, e.g. the 40 ms hold tick
// of interactuar.ts or the 250 ms one of menu-ajustes-ui.ts, which were not migrated and are not judged here); + three in main.ts, checked as a group
const MIGRADOS = ["objetivo.ts 250ms", "interactuar.ts 200ms", "contadores.ts 500ms", "dados.ts 400ms", "hud-personaje.ts 1000ms", "gemelos.ts 1000ms", "menu-barra.ts 500ms", "ficha-mundo.ts 1000ms", "menu-ajustes-ui.ts 1000ms"];

const contar = () => {
  const W = globalThis;
  const cuenta = { fase: "carga", fases: { carga: {}, visible: {}, ajuste: {}, oculto: {}, vuelta: {} } };
  const sitio = () => {
    const l = (new Error().stack ?? "").split("\n").map((x) => x.trim()).filter((x) => x.startsWith("at "));
    const x = l.find((s) => !s.includes("__contar") && !s.includes("cada-visible.ts")) ?? l[1] ?? "?";
    const m = /([\w.-]+\.(?:ts|js|mjs)):(\d+)(?::\d+)?\)?$/.exec(x);
    // a callback scheduled through cadaVisible is blamed on the page file that asked for it (the next frame down the stack)
    const caller = l.slice(1).find((s) => !s.includes("cada-visible.ts") && /([\w.-]+\.(?:ts|js|mjs)):\d+/.test(s)) ?? x;
    const mc = /([\w.-]+\.(?:ts|js|mjs)):(\d+)/.exec(caller);
    return (mc ?? m) ? `${(mc ?? m)[1]}:${(mc ?? m)[2]}` : "?";
  };
  const sumar = (clave) => { const f = cuenta.fases[cuenta.fase]; f[clave] = (f[clave] ?? 0) + 1; };
  const envolver = (nombre, tipo, conPeriodo) => {
    const orig = W[nombre].bind(W);
    W[nombre] = (fn, ms, ...resto) => {
      if (typeof fn !== "function") return orig(fn, ms, ...resto);
      const donde = sitio(), clave = `${tipo} ${conPeriodo ? `${ms ?? 0}ms ` : ""}${donde}`;
      if (tipo === "timeout") return orig((...a) => { sumar(clave); return fn(...a); }, ms, ...resto);
      return orig((...a) => { sumar(clave); return fn(...a); }, ms, ...resto);
    };
  };
  envolver("setInterval", "interval", true);
  envolver("setTimeout", "timeout", false);
  const raf = W.requestAnimationFrame?.bind(W);
  if (raf) W.requestAnimationFrame = (fn) => raf((t) => { sumar("raf (the draw loop: power.ts decides, out of scope)"); return fn(t); });
  W.__contar = { cuenta, fase(f) { cuenta.fase = f; }, leer: () => JSON.parse(JSON.stringify(cuenta.fases)) };
  // what a tab switch tells the page: hidden + visibilitychange
  const ocultar = (si) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => si });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (si ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  W.__contar.ocultar = ocultar;
};

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const out = { errors };
const checks = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
  await ctx.addInitScript(contar);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  await p.waitForTimeout(2000); // the first seconds are start-up work: not the idle rate
  await p.evaluate(() => globalThis.__contar.fase("visible"));
  await p.waitForTimeout(FASE_S * 1000);
  await p.evaluate(() => { globalThis.__contar.fase("ajuste"); globalThis.__contar.ocultar(true); });
  await p.waitForTimeout(1500); // settle: timers already queued fire once
  await p.evaluate(() => globalThis.__contar.fase("oculto"));
  await p.waitForTimeout(FASE_S * 1000);
  const fases = await p.evaluate(() => globalThis.__contar.leer());
  // and back: the migrated timers resume with one run each, then their own rhythm
  await p.evaluate(() => { globalThis.__contar.fase("vuelta"); globalThis.__contar.ocultar(false); });
  await p.waitForTimeout(1200);
  const vuelta = await p.evaluate(() => globalThis.__contar.leer().vuelta ?? {});
  const total = (f, filtro = () => true) => Object.entries(f).filter(([k]) => !k.startsWith("raf") && filtro(k)).reduce((n, [, v]) => n + v, 0);
  const porSeg = (n) => Math.round((n / FASE_S) * 10) / 10;
  const visible = fases.visible, oculto = fases.oculto;
  out.porSegundo = { visible: porSeg(total(visible)), oculto: porSeg(total(oculto)), rafVisible: porSeg(visible["raf (the draw loop: power.ts decides, out of scope)"] ?? 0), rafOculto: porSeg(oculto["raf (the draw loop: power.ts decides, out of scope)"] ?? 0) };
  const ordenado = (f) => Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith("raf")).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round((v / FASE_S) * 10) / 10]));
  out.visible = ordenado(visible);
  out.oculto = ordenado(oculto);
  out.vuelta = Object.fromEntries(Object.entries(vuelta).filter(([k]) => !k.startsWith("raf")));
  const sigue = (k, m) => { const [f, ms] = m.split(" "); return k.startsWith("interval " + ms + " " + f.split(":")[0]); };
  const quedan = Object.keys(oculto).filter((k) => k.startsWith("interval") && MIGRADOS.some((m) => sigue(k, m)));
  out.migradosQueSiguenOcultos = quedan;
  const enMain = (f) => total(f, (k) => k.startsWith("interval") && k.includes("main.ts"));
  checks.migradosCallan = quedan.length === 0;
  checks.visibleHaceAlgo = out.porSegundo.visible > VISIBLE_MIN_DROP;
  checks.ocultoMuchoMenos = out.porSegundo.visible - out.porSegundo.oculto >= VISIBLE_MIN_DROP;
  // restarted by cadaVisible from the visibilitychange event: no page file in the stack, so they read «?» (or cada-visible.ts)
  checks.vuelven = Object.entries(out.vuelta).filter(([k]) => k.startsWith("interval") && (k.endsWith(" ?") || k.includes("cada-visible.ts"))).reduce((n, [, v]) => n + v, 0) >= 3;
  out.mainVisibleHidden = [porSeg(enMain(visible)), porSeg(enMain(oculto))];
  if (process.env.HID_SALIDA) writeFileSync(process.env.HID_SALIDA, JSON.stringify(out, null, 1));
} catch (e) { out.error = String(e).split("\n")[0]; }
await browser.close();
out.checks = checks;
out.limites = { VISIBLE_MIN_DROP, FASE_S };
const ok = !out.error && errors.length === 0 && Object.keys(checks).length >= 4 && Object.values(checks).every(Boolean);
console.log(JSON.stringify(out, null, 1));
console.log(ok ? "E2E DESPERTARES OK" : "E2E DESPERTARES FALLA");
process.exit(ok ? 0 : 1);
