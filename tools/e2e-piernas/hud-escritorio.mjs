// e2e leg «hud-escritorio»: on a computer, at the five usual window sizes, nothing of the HUD is cut off by an edge (the action
// bar's second row used to be clipped at 1600×900), every chip of both bottom bars sits inside its bar, the skills bar and the
// action bar share one axis and width, and no two HUD pieces overlap. Gets BASE (?webgl2&server=…) from tools/auto.sh e2e.
// Prints JSON; exit 0 only when nothing is found.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = { tamanos: {}, ok: true };
try {
  for (const [w, h] of [[1280, 720], [1440, 900], [1600, 900], [1920, 1080], [2560, 1440]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
    await sleep(3500);
    const r = await p.evaluate(() => {
      const visible = (e) => { const s = getComputedStyle(e), a = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0 && a.width > 0 && a.height > 0; };
      const box = (e) => { const a = e.getBoundingClientRect(); return { l: a.left, t: a.top, r: a.right, b: a.bottom }; };
      const pieces = [];
      for (const id of ["hud-personaje", "misiones", "reloj", "minimapa", "acciones", "habilidades", "interactuar", "mision-seguida", "objetivo"]) { const e = document.getElementById(id); if (e && visible(e)) pieces.push([`#${id}`, e]); }
      for (const b of document.querySelectorAll("#barra-arriba > button")) if (visible(b)) pieces.push([`#barra-arriba > #${b.id || "?"}`, b]);
      const problemas = [];
      for (const [n, e] of pieces) { const a = box(e); if (a.l < 8 - 0.5 || a.t < 8 - 0.5 || a.r > innerWidth - 8 + 0.5 || a.b > innerHeight - 8 + 0.5) problemas.push(`${n} touches or leaves the edge (${[a.l, a.t, a.r, a.b].map(Math.round)})`); }
      for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
        const x = box(pieces[i][1]), y = box(pieces[j][1]);
        if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 1 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 1) problemas.push(`${pieces[i][0]} overlaps ${pieces[j][0]}`);
      }
      const acc = document.getElementById("acciones"), hab = document.getElementById("habilidades");
      if (acc && visible(acc)) {
        const a = box(acc);
        for (const b of acc.querySelectorAll("button")) if (visible(b)) { const c = box(b); if (c.l < a.l - 0.5 || c.r > a.r + 0.5 || c.t < a.t - 0.5 || c.b > a.b + 0.5) problemas.push(`action chip «${b.textContent.trim().slice(0, 14)}» sticks out of its bar`); }
        if (hab && visible(hab)) { const k = box(hab); if (Math.abs(k.l - a.l) > 1 || Math.abs(k.r - a.r) > 1) problemas.push("skills bar and action bar do not share axis and width"); }
        if (innerHeight - a.b < 12) problemas.push(`action bar is ${Math.round(innerHeight - a.b)} px from the bottom edge (needs ≥ 12)`);
      }
      return { piezas: pieces.length, problemas };
    });
    result.tamanos[`${w}x${h}`] = r;
    if (r.problemas.length || r.piezas < 8) result.ok = false;
    await ctx.close();
  }
} catch (e) { result.error = String(e).split("\n")[0]; result.ok = false; }
await browser.close();
console.log(JSON.stringify(result));
process.exit(result.ok ? 0 : 1);
