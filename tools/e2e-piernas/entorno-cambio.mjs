// e2e-lenta
// e2e leg entorno-cambio (H12c, slow): the world's environment changes live (tone curve, fog on/off, sky kind) and the player must not feel it.
// three keys every lit material by a few scene-wide facts (tone, fog node, environment light, shadow, background); when one changes, the next
// DRAWN frame used to link the programs of the whole world inside the frame (packages/render/src/claves-escena.ts decides it now and the
// page links them with compileAsync first, holding the last picture meanwhile). This leg measures that, with the pre-linking OFF and ON
// (`view.precompilarEntorno(bool)`), each in a FRESH page (a program linked once stays cached, so one page cannot compare both):
//   - `tardias`: pipelines linked by a draw after the loading screen (view.compiles(), compilaciones.ts) — must be 0 with it ON;
//   - the longest gap between two animation frames of the page (a stall of the main thread) in the 3 s after each change.
// Passes when ON has no late compile of a WORLD material (the sky's own bake for the light, `cielo-*`, and the output pass whose program is already linked are listed but not counted), spends less late-compile time than OFF, and no page error; prints OFF vs ON per change. On software GL the gaps are 0.1-1 s; real GPUs differ.
// Own server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8941 / 5441) on an empty data folder. Env: CHROME, MIDE=1 (print, exit 0).
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const nuevo = () => { try { return readdirSync(CACHE).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])).map((d) => join(CACHE, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find(existsSync); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? nuevo() ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8941), VP = Number(process.env.E2E_VITE_PORT ?? 5441);
const MIDE = process.env.MIDE === "1";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= CACHE;
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-entorno-cambio-"));
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); p.on("exit", (c) => { if (c) console.error(`[${nombre}] exit ${c}: ${t.slice(-400)}`); }); procs.push(p); };
mkdirSync(join(tmp, "datos"), { recursive: true });
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), HOST: "127.0.0.1", MOTOR_CONSTRUIR: "todos", DATOS_DIR: join(tmp, "datos") }, "servidor");
arrancar("node", ["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP), PLAZA_SERVER_PORT: String(SP) }, "vite");
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const URL_A = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { errors, modos: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const limpiar = async () => { try { await browser.close(); } catch { /* closing */ } for (const p of procs) { try { p.kill(); } catch { /* gone */ } } try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } };

// each change starts from the data the page has now
const CAMBIOS = [
  ["tone curve agx → aces", (d) => ({ ...d, tono: d.tono === "aces" ? "agx" : "aces" })],
  ["fog off", (d) => ({ ...d, nieblaLejos: 0 })],
  ["fog on", (d) => ({ ...d, nieblaLejos: 180, nieblaCerca: 20 })],
  ["sky: flat colour", (d) => ({ ...d, cielo: "color", cieloArriba: 0x6aa0d8 })],
  ["sky: gradient", (d) => ({ ...d, cielo: "degradado", cieloArriba: 0x3d6db5, cieloHorizonte: 0xd8e4ee })],
  ["sky: atmosphere", (d) => ({ ...d, cielo: "atmosfera" })],
];

async function medir(precompilar) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await p.goto(URL_A);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 120000 });
  await p.waitForFunction(() => globalThis.__numinia.view.compiles().cargaLista, null, { timeout: 180000, polling: 500 }).catch(() => {});
  await p.waitForFunction(() => globalThis.__numinia.view.shaders().enCola === 0 && !globalThis.__numinia.view.cargando(), null, { timeout: 120000, polling: 500 }).catch(() => {});
  await sleep(4000);
  await p.evaluate((si) => {
    const v = globalThis.__numinia.view; v.precompilarEntorno(si);
    // the longest stall of the page's main thread: gaps between animation frames
    globalThis.__huecos = { ultimo: performance.now(), peor: 0 };
    const t = () => { const n = performance.now(), g = n - globalThis.__huecos.ultimo; globalThis.__huecos.ultimo = n; if (g > globalThis.__huecos.peor) globalThis.__huecos.peor = g; requestAnimationFrame(t); };
    requestAnimationFrame(t);
  }, precompilar);
  const filas = [];
  for (const [nombre, hacer] of CAMBIOS) {
    await sleep(1500);
    const antes = await p.evaluate(() => { const c = globalThis.__numinia.view.compiles(); globalThis.__huecos.peor = 0; return { tardias: c.tardias, ms: c.tardiasMs, avisos: c.claves.avisos, previas: c.previas }; });
    const datos = await p.evaluate(() => ({ ...globalThis.__numinia.view.entorno.datos }));
    await p.evaluate((d) => globalThis.__numinia.view.entorno.aplicar(d), hacer(datos));
    await sleep(3000);
    const despues = await p.evaluate(() => { const c = globalThis.__numinia.view.compiles(); return { tardias: c.tardias, ms: c.tardiasMs, avisos: c.claves.avisos, previas: c.previas, motivo: c.claves.ultimoMotivo, huecoMs: Math.round(globalThis.__huecos.peor), recientes: c.recientes.map((r) => `${r.objeto} | ${r.material} | ${r.ms}`) }; });
    const nuevos = despues.tardias - antes.tardias;
    // the sky's own bake for the light (PMREM, its own pass) and the output pass (its program is already linked: ~1 ms) are not the world's materials
    const nuevas = nuevos ? despues.recientes.slice(-nuevos) : [];
    const delMundo = nuevas.filter((r) => !/^cielo-|^Output Color Transform/.test(r)).length;
    filas.push({ cambio: nombre, tardias: nuevos, delMundo, tardiasMs: Math.round((despues.ms - antes.ms) * 10) / 10, previas: despues.previas - antes.previas, avisos: despues.avisos - antes.avisos, huecoMaxMs: despues.huecoMs, motivo: despues.avisos - antes.avisos ? despues.motivo : [], ultimasTardias: nuevas });
  }
  await ctx.close();
  return filas;
}

let ok = false;
try {
  out.modos.sin_precompilar = await medir(false);
  out.modos.con_precompilar = await medir(true);
  const suma = (f, k) => f.reduce((a, x) => a + x[k], 0), peor = (f) => Math.max(...f.map((x) => x.huecoMaxMs));
  const off = out.modos.sin_precompilar, on = out.modos.con_precompilar;
  out.resumen = { tardias_off: suma(off, "tardias"), tardias_on: suma(on, "tardias"), tardiasMs_off: Math.round(suma(off, "tardiasMs")), tardiasMs_on: Math.round(suma(on, "tardiasMs")), huecoMax_off_ms: peor(off), huecoMax_on_ms: peor(on), delMundo_off: suma(off, "delMundo"), delMundo_on: suma(on, "delMundo"), avisos_on: suma(on, "avisos"), efectoMedido: suma(off, "delMundo") > 0 };
  ok = MIDE || (out.resumen.delMundo_on === 0 && out.resumen.tardiasMs_on < out.resumen.tardiasMs_off && out.resumen.avisos_on > 0 && errors.length === 0);
} catch (e) { out.error = String(e?.message ?? e); }
console.log(JSON.stringify(out, null, 1));
await limpiar();
process.exit(ok ? 0 : 1);
