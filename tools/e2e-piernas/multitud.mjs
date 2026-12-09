// e2e leg multitud (A4 part 1): with `?multitud` the people who are not full avatars are drawn BAKED, one instanced call for all.
// Sixty people are laid out client-side beyond the full-avatar distance (wrapping view.sync, as tools/medir-gente.mjs does), the
// crowd loads (the house robot is baked into a texture), and the census must not grow with the crowd: the page with the baked
// crowd draws no more than ONE call over the page that draws the same sixty as capsules (itself one instanced call). The page
// that was not given `?multitud` must stay asleep (nothing loaded, nobody baked). No console, page or shader error in either.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/multitud.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const N = 60;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], checks = {};
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; };
const url = (extra) => BASE + (BASE.includes("?") ? "&" : "?") + extra;
async function abrir(extra) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 200 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await p.goto(url(extra));
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 30000 });
  return p;
}
// sixty people on an arc in front of the camera, 33–45 m away (beyond the full distance of every device class), pacing a little
const poblar = (p) => p.evaluate((n) => {
  const v = globalThis.__numinia.view, orig = v.sync.bind(v), t0 = performance.now();
  v.sync = (self, list) => {
    if (!self) return orig(self, list);
    const t = (performance.now() - t0) / 1000, d = v.camera.getWorldDirection(new v.camera.position.constructor()), centro = Math.atan2(d.z, d.x);
    return orig(self, [...list, ...Array.from({ length: n }, (_, i) => {
      const r = 33 + (i % 12), th = centro + ((i * 0.618034) % 1 - 0.5) * 0.9 + 1.2 * Math.sin(1.1 * t + i) / r;
      return { id: 100000 + i, x: self.x + r * Math.cos(th), z: self.z + r * Math.sin(th), y: 0 };
    })]);
  };
}, N);
/** The draw-call census of the live meter: the first call asks for it, the frame after fills it. */
async function censo(p) {
  await p.evaluate(() => globalThis.__numinia.medidorVivo.censo());
  await p.waitForTimeout(1500);
  return p.evaluate(() => { const c = globalThis.__numinia.medidorVivo.censo(); return c ? { llamadas: c.llamadas, personas: c.porCategoria.personas.llamadas, lotes: c.porCategoria.lotes.llamadas } : null; });
}

try {
  // 1. off (no ?multitud): asleep, nothing baked, nothing loaded; the sixty are capsules (the reference census)
  const b = await abrir("medidor");
  await poblar(b);
  await b.waitForTimeout(3000);
  const off = await b.evaluate(() => globalThis.__numinia.view.multitud());
  ok("apagada: dormida y sin horneados", off.activa === false && off.estado === "dormida" && off.horneados === 0, off);
  const cOff = await censo(b);
  await b.context().close();

  // 2. on
  const a = await abrir("multitud&medidor");
  await a.waitForTimeout(1500);
  ok("encendida con ?multitud", (await a.evaluate(() => globalThis.__numinia.view.multitud())).activa === true);
  await poblar(a);
  await a.waitForFunction(() => globalThis.__numinia.view.multitud().estado === "lista", null, { timeout: 30000 }).catch(() => {});
  await a.waitForTimeout(2500);
  const m = await a.evaluate(() => globalThis.__numinia.view.multitud());
  ok("lista", m.estado === "lista", m);
  ok("horneados casi todos", m.horneados >= N - 2 && m.dibujados === m.horneados, { horneados: m.horneados, dibujados: m.dibujados });
  ok("el horneado cuesta algo medible", m.bytes > 0 && m.triangulos > 0 && m.horneadoMs >= 0, { bytes: m.bytes, tris: m.triangulos, ms: m.horneadoMs });
  const cOn = await censo(a);
  ok("la multitud no cuesta una llamada por persona", cOff && cOn && cOn.llamadas <= cOff.llamadas + 1, { apagada: cOff, encendida: cOn });
  // nobody vanishes: the baked count never drops for the people who stay in the arc (2 s of samples, pacing people)
  const muestras = [];
  for (let i = 0; i < 8; i++) { muestras.push(await a.evaluate(() => globalThis.__numinia.view.multitud().horneados)); await a.waitForTimeout(250); }
  ok("nadie desaparece al andar", Math.min(...muestras) >= N - 2, { muestras });
  await a.context().close();
} catch (e) { ok("sin excepción", false, { error: String(e.message ?? e) }); }
ok("sin errores de consola ni de shader", errors.length === 0, { errors: errors.slice(0, 5) });
await browser.close();
console.log(JSON.stringify(checks, null, 1));
const mal = Object.entries(checks).filter(([, v]) => !v.ok).map(([k]) => k);
if (mal.length) { console.error("FALLA:", mal.join(", ")); process.exit(1); }
console.log("OK multitud");
