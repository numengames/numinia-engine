// e2e of the crowd test page (apps/plaza/crowd.html, A1): headless, no server of ours needed, only vite on its own port.
// Checks, in chromium and firefox (software WebGL2, so frame times are NOT GPU numbers):
//   - n=50 in modes full / vat / mix loads, measures and leaves no console, page or shader error;
//   - vat with 1,000 robots uses <= 10 draw calls, and with 50 full robots the same page uses many more.
// Usage: E2E_VITE_PORT=5174 node tools/e2e-crowd.mjs     (BROWSERS=chromium,firefox  CHROME=<headless shell>  ONLY=chromium)
import { createRequire } from "node:module";
import { existsSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.E2E_VITE_PORT ?? 5174);
const PW = process.env.PW_CORE ?? join(root, "node_modules/playwright-core");
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const newestShell = () => {
  const d = existsSync(CACHE) ? readdirSync(CACHE).filter((x) => x.startsWith("chromium_headless_shell-")).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])) : [];
  return d.length ? join(CACHE, d[0], "chrome-headless-shell-linux64/chrome-headless-shell") : "";
};
const CHROME = process.env.CHROME ?? newestShell();
if (!existsSync(PW)) { console.error("playwright-core not found; set PW_CORE"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= CACHE;
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const launchers = {
  chromium: () => chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }),
  firefox: () => firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }),
};
const engines = (process.env.BROWSERS ?? "chromium,firefox").split(",").filter((e) => launchers[e]);

// our own vite, on our own port, nothing else
const vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--config", "apps/plaza/vite.config.mjs"], {
  cwd: root, env: { ...process.env, PLAZA_PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"],
});
let viteLog = "";
vite.stdout.on("data", (d) => { viteLog += d; });
vite.stderr.on("data", (d) => { viteLog += d; });
const stop = () => { try { vite.kill("SIGTERM"); } catch { /* already gone */ } };
process.on("exit", stop);
for (let i = 0; i < 100 && !/Local:/.test(viteLog); i++) await new Promise((r) => setTimeout(r, 100));
if (!/Local:/.test(viteLog)) { console.error("vite did not start:\n" + viteLog); stop(); process.exit(2); }

const fails = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) fails.push(what); };

async function run(engine) {
  const browser = await launchers[engine]();
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
  const visit = async (query) => {
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e));
    page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${PORT}/crowd.html?backend=webgl2&calentar=0.5&medida=1.5&${query}`);
    let result = null, pageErrs = [], hud = "";
    try {
      await page.waitForFunction(() => globalThis.__crowd?.result || globalThis.__crowd?.estado.error, null, { timeout: 90000 });
      ({ result, pageErrs, hud } = await page.evaluate(() => ({ result: globalThis.__crowd.result, pageErrs: globalThis.__crowd.errores, hud: document.getElementById("hud").textContent })));
    } catch (e) { errs.push("timeout: " + e.message.split("\n")[0]); }
    await page.close();
    return { result, errs: [...errs, ...pageErrs], hud };
  };
  for (const modo of ["full", "vat", "mix"]) {
    const r = await visit(`n=50&modo=${modo}`);
    check(!!r.result && r.errs.length === 0, `${engine} n=50 ${modo}: loads, measures, no errors${r.errs.length ? " — " + r.errs.join(" | ") : ""}`);
    if (r.result) console.log(`     ${engine} ${modo} 50: ${r.result.drawCalls} calls, ${r.result.triangulos} tris, ${r.result.fps.toFixed(1)} fps, ${r.result.backend}, software=${r.result.software} (${r.result.nota})`);
    if (modo === "full") globalThis.fullCalls = r.result?.drawCalls ?? 0;
  }
  const big = await visit("n=1000&modo=vat");
  check(!!big.result && big.errs.length === 0, `${engine} n=1000 vat: loads, measures, no errors${big.errs.length ? " — " + big.errs.join(" | ") : ""}`);
  if (big.result) {
    console.log(`     ${engine} vat 1000: ${big.result.drawCalls} calls, ${big.result.triangulos} tris, ${big.result.fps.toFixed(1)} fps, software=${big.result.software}`);
    check(big.result.drawCalls >= 1 && big.result.drawCalls <= 10, `${engine} vat with 1,000 robots uses <= 10 draw calls (got ${big.result.drawCalls})`);
    check(globalThis.fullCalls > 10 * big.result.drawCalls || globalThis.fullCalls > 10, `${engine} 50 full robots use more draw calls than 1,000 baked (${globalThis.fullCalls} vs ${big.result.drawCalls})`);
  }
  await browser.close();
}

try { for (const e of engines) await run(e); }
catch (e) { fails.push(String(e.stack ?? e)); console.error(e); }
stop();
console.log(fails.length ? `\n${fails.length} FAILED` : "\nall ok");
process.exit(fails.length ? 1 : 0);
