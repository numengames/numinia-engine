// e2e leg QA3 (page console in the session log): a plain page sends an uncaught error as it always did (no stack, no warnings, no
// «completo»); the same page with ?qa=consola sends the error with its stack, a rejected promise and a console.warn as «aviso», each
// inside ONE report frame. The reports are read off the WebSocket the page really opens (frame byte 9 = REPORT).
// Usage (tools/auto.sh e2e runs it): BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/consola.mjs
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync } from "node:fs";
import { MSG, REPORT_MAX } from "../../packages/net/src/index.ts";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"] });
const checks = {};
const ok = (k, v, data) => { checks[k] = { ok: !!v, ...data }; };
const listo = () => globalThis.__numinia?.session?.entity >= 0 && (globalThis.__numinia.carga?.estado ?? "listo") === "listo";

/** Open the page (optionally with ?qa=consola), throw what a page can throw, and return the REPORT frames of kind error/aviso it sent. */
async function medir(extra) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const p = await ctx.newPage();
  const informes = [];
  p.on("websocket", (ws) => ws.on("framesent", ({ payload }) => {
    const b = typeof payload === "string" ? Buffer.from(payload, "binary") : payload;
    if (b.length && b[0] === MSG.REPORT) { try { informes.push({ bytes: b.length, ...JSON.parse(b.subarray(1).toString("utf8")) }); } catch { /* not ours */ } }
  }));
  const u = new URL(BASE); for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  await p.goto(u.toString());
  await p.waitForFunction(listo, null, { timeout: 90000 });
  await p.evaluate(() => {
    setTimeout(() => { throw new Error("qa-boom " + "x".repeat(300)); }, 0);
    Promise.reject(new Error("qa-rechazo"));
    console.warn("qa-aviso", "dos partes");
  });
  await p.waitForTimeout(1500);
  await ctx.close();
  return informes.filter((r) => r.k === "error" || r.k === "aviso");
}

try {
  const normal = await medir({});
  // the browser words an uncaught error as «Uncaught Error: <message>»: look for the message, not at its start
  const e = normal.find((r) => String(r.mensaje).includes("qa-boom "));
  ok("normal: el error llega como siempre (mensaje cortado a 160, sin pila, sin «completo»)", e && String(e.mensaje).length === 160 && !("pila" in e) && !("completo" in e), { e, recibidos: normal.map((r) => ({ k: r.k, donde: r.donde, mensaje: String(r.mensaje).slice(0, 60), largo: String(r.mensaje).length })) });
  ok("normal: la promesa rechazada llega", normal.some((r) => r.k === "error" && r.mensaje === "qa-rechazo" && r.donde === "promesa"), { n: normal.length });
  ok("normal: ningún aviso", !normal.some((r) => r.k === "aviso"), { normal: normal.map((r) => r.k) });

  const full = await medir({ qa: "consola" });
  const f = full.find((r) => r.k === "error" && String(r.mensaje).includes("qa-boom "));
  ok("completo: el error trae pila y «completo», con el mensaje entero", f && f.completo === true && typeof f.pila === "string" && f.pila.length > 0 && String(f.mensaje).length > 160, { f: f && { mensaje: String(f.mensaje).length, pila: String(f.pila).slice(0, 120), bytes: f.bytes }, recibidos: full.map((r) => ({ k: r.k, donde: r.donde, mensaje: String(r.mensaje).slice(0, 60), largo: String(r.mensaje).length, completo: r.completo, pila: typeof r.pila })) });
  ok("completo: la promesa rechazada trae su pila", full.some((r) => r.k === "error" && r.mensaje === "qa-rechazo" && typeof r.pila === "string"), {});
  ok("completo: console.warn llega como «aviso»", full.some((r) => r.k === "aviso" && r.mensaje === "qa-aviso dos partes" && r.completo === true), { avisos: full.filter((r) => r.k === "aviso").map((r) => r.mensaje) });
  ok("completo: cada informe cabe en un marco", full.every((r) => r.bytes <= REPORT_MAX), { bytes: full.map((r) => r.bytes) });
} catch (e) {
  ok("sin excepción", false, { error: String(e?.stack ?? e).slice(0, 600) });
}
await browser.close();
const todo = Object.values(checks).every((c) => c.ok);
console.log(JSON.stringify({ leg: "consola", ok: todo, checks }, null, 1));
process.exit(todo ? 0 : 1);
