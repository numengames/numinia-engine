// e2e leg «avatar-selector»: «Cambiar avatar» in the sheet «Tú» opens the chooser as a house panel with the sheet's box; its cards sit
// inside the panel and the screen, are at least 44 px tall, the arrows move the focus, Enter picks (the card turns «pressed»),
// an invalid .vrm says why inside the panel, and Esc closes it. Desktop 1280×720 and a phone 390×844. Gets BASE from tools/auto.sh e2e.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const malo = join(mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "avsel-")), "no-es-un-vrm.vrm");
writeFileSync(malo, "hello, this is not a vrm");
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = { tamanos: {}, ok: true };
try {
  for (const [n, w, h, movil] of [["1280x720", 1280, 720, false], ["390x844", 390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(movil ? { hasTouch: true, isMobile: true } : {}) });
    const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(String(e).split("\n")[0]));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
    await sleep(1500);
    const fallos = [];
    await p.evaluate(() => globalThis.__numinia.ficha.abrir("personaje")); await sleep(500);
    const caja = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const a = e.getBoundingClientRect(); return [Math.round(a.x), Math.round(a.y), Math.round(a.width), Math.round(a.height)]; }, sel);
    const cajaFicha = await caja("#ficha");
    await p.click("#ficha .tu-cambiar"); await sleep(600);
    const abierto = await p.evaluate(() => !!document.querySelector("#avatar-panel[open]"));
    if (!abierto) fallos.push("the chooser did not open from «Cambiar avatar»");
    if (await p.evaluate(() => !!document.querySelector("#ficha[open]"))) fallos.push("the sheet stayed open under the chooser");
    const cajaSel = await caja("#avatar-panel");
    if (cajaFicha && cajaSel && cajaSel.join() !== cajaFicha.join()) fallos.push(`the chooser's box ${cajaSel} is not the sheet's ${cajaFicha}`);
    const tarjetas = await p.evaluate(() => [...document.querySelectorAll("#avatar-panel button.av-tarjeta, #avatar-panel button.av-subir")].map((b) => { const a = b.getBoundingClientRect(); return { n: (b.querySelector(".av-nombre")?.textContent ?? "").slice(0, 24), x: a.x, y: a.y, w: a.width, h: a.height, r: a.right, b: a.bottom }; }));
    const dentro = await p.evaluate(() => { const a = document.querySelector("#avatar-panel").getBoundingClientRect(); return [a.left, a.top, a.right, a.bottom]; });
    if (tarjetas.length < 3) fallos.push(`only ${tarjetas.length} cards`);
    for (const t of tarjetas) {
      if (t.h < 44 || t.w < 44) fallos.push(`card «${t.n}» is ${Math.round(t.w)}×${Math.round(t.h)} (< 44)`);
      if (t.x < dentro[0] - 1 || t.r > dentro[2] + 1) fallos.push(`card «${t.n}» leaves the panel sideways`);
    }
    const subir = tarjetas.find((t) => t.n.startsWith("Subir") || t.n.startsWith("Upload"));
    if (!subir) fallos.push("no «Subir tu .vrm» card");
    else if (subir.b > dentro[3] || subir.b > h) fallos.push("the upload card is out of the screen");
    // the focus lands on a card; the arrows move it; Enter picks
    const f0 = await p.evaluate(() => document.activeElement?.dataset?.clave ?? document.activeElement?.className ?? "");
    if (!/casa:|subido:|av-/.test(f0)) fallos.push(`focus did not land on a card (it is on «${f0}»)`);
    await p.keyboard.press("ArrowRight"); await sleep(100);
    const f1 = await p.evaluate(() => document.activeElement?.dataset?.clave ?? "");
    if (!f1 || f1 === f0) fallos.push(`ArrowRight did not move the focus («${f0}» → «${f1}»)`);
    await p.keyboard.press("Enter"); await sleep(500);
    const marcada = await p.evaluate(() => [...document.querySelectorAll("#avatar-panel button.av-tarjeta[aria-pressed=true]")].map((b) => b.dataset.clave));
    if (marcada.length !== 1 || marcada[0] !== f1) fallos.push(`after Enter the worn card is «${marcada}», not «${f1}»`);
    // an invalid file: the reason shows inside the panel
    await p.setInputFiles("#avatar-panel input[type=file]", malo); await sleep(800);
    const est = await p.evaluate(() => { const e = document.querySelector("#avatar-panel #avatar-estado"); if (!e) return null; const a = e.getBoundingClientRect(), d = document.querySelector("#avatar-panel").getBoundingClientRect(); return { t: e.textContent, dentro: a.top >= d.top && a.bottom <= d.bottom + 1 && a.bottom <= innerHeight, tipo: e.dataset.tipo }; });
    if (!est || est.tipo !== "error" || !/glTF/.test(est.t)) fallos.push(`no readable error for a non-VRM (${JSON.stringify(est)})`);
    else if (!est.dentro) fallos.push("the status line is out of the panel or the screen");
    await p.keyboard.press("Escape"); await sleep(400);
    if (await p.evaluate(() => !!document.querySelector("#avatar-panel[open]"))) fallos.push("Esc did not close the chooser");
    if (errs.length) fallos.push(`page errors: ${errs.join(" | ")}`);
    result.tamanos[n] = { tarjetas: tarjetas.length, caja: cajaSel, fallos };
    if (fallos.length) result.ok = false;
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);
