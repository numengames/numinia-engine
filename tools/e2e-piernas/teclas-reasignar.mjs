// e2e leg N4 (rebind keys): Settings → Controls is no longer view-only. In one browser (one guest):
//  1. J opens the book of adventures (the default); in Settings → Controls the row «Adventures» is clicked, L is pressed (a free key):
//     the Yours column says L, the book opens on L and no longer on J;
//  2. a key somebody else has (K, the director) says who has it and offers Swap / Cancel; Cancel changes nothing; a reserved key (F1: help) is refused and explained;
//  3. the choice survives a reload (saved per device, localStorage `numinia.teclas`);
//  4. «Reset all» puts J back: J opens the book, L does not.
// Usage: BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/teclas-reasignar.mjs
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const VERSION = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], checks = {};
const ok = (k, v, data = {}) => { checks[k] = { ok: !!v, ...data }; };
const espera = (p, f, arg, ms = 15000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true).catch(() => false);
const libroAbierto = (p) => p.evaluate(() => !document.getElementById("libro").hidden);
const entrar = async (ctx) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 60000 });
  return p;
};
const abrirControles = async (p) => {
  await p.evaluate(() => globalThis.__numinia.ajustes.abrir());
  await p.waitForFunction(() => document.getElementById("ajustes").open, null, { timeout: 15000 });
  const tab = p.locator('#ajustes nav button[data-cat="controles"]'); // a tab in a wide window, a folded section in a narrow one
  if (await tab.isVisible()) await tab.click();
  else { const cab = p.locator('#ajustes .cat-cab[data-cat="controles"]'); if ((await cab.getAttribute("aria-expanded")) !== "true") await cab.click(); }
  await p.waitForSelector('.controles-tabla tr[data-accion="misiones"] .suya-boton', { state: "visible", timeout: 15000 });
};
const cerrarAjustes = async (p) => { await p.evaluate(() => globalThis.__numinia.ajustes.cerrar?.() ?? document.getElementById("ajustes").close()); await p.waitForTimeout(250); await p.evaluate(() => document.activeElement?.blur?.()); };
const fila = (p, id) => p.evaluate((i) => { const r = document.querySelector(`.controles-tabla tr[data-accion="${i}"]`); return { defecto: r?.querySelector(".defecto")?.textContent?.trim(), suya: r?.querySelector(".suya-boton")?.textContent?.trim() }; }, id);

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch { /* */ } }, VERSION);
  let p = await entrar(ctx);

  // 0. the default: J opens, J closes
  await p.keyboard.press("KeyJ");
  const j0 = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press("KeyJ");
  const j1 = await espera(p, () => document.getElementById("libro").hidden);
  ok("porDefectoJ", j0 && j1);

  // 1. rebind J → L in Settings → Controls
  await abrirControles(p);
  const antes = await fila(p, "misiones");
  await p.click('.controles-tabla tr[data-accion="misiones"] .suya-boton');
  await p.keyboard.press("KeyL");
  await p.waitForFunction(() => document.querySelector('.controles-tabla tr[data-accion="misiones"] .suya-boton')?.textContent?.trim() === "L", null, { timeout: 15000 }).catch(() => null);
  const despues = await fila(p, "misiones");
  ok("columnaSuyaDiceL", /J/.test(antes.defecto ?? "") && antes.suya === "—" && despues.suya === "L", { antes, despues });
  await cerrarAjustes(p);
  await p.keyboard.press("KeyL");
  const lAbre = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press("KeyL");
  await espera(p, () => document.getElementById("libro").hidden);
  await p.keyboard.press("KeyJ");
  await p.waitForTimeout(500);
  ok("LAbreYJYaNo", lAbre && !(await libroAbierto(p)), { lAbre });

  // 2. a taken key says who; Cancel changes nothing; a reserved key is refused
  await abrirControles(p);
  await p.click('.controles-tabla tr[data-accion="misiones"] .suya-boton');
  await p.keyboard.press("KeyK");
  const aviso = await espera(p, () => /already does/.test(document.querySelector(".controles-aviso")?.textContent ?? "") && !!document.querySelector(".controles-aviso button"));
  const textoAviso = await p.evaluate(() => document.querySelector(".controles-aviso")?.textContent ?? "");
  ok("choqueDiceQuien", aviso && /Director/.test(textoAviso) && /Swap/.test(textoAviso) && /Cancel/.test(textoAviso), { textoAviso });
  await p.evaluate(() => { [...document.querySelectorAll(".controles-aviso button")].find((b) => b.textContent === "Cancel")?.click(); });
  const trasCancelar = await fila(p, "misiones");
  ok("cancelarNoCambia", trasCancelar.suya === "L", { trasCancelar });
  await p.click('.controles-tabla tr[data-accion="misiones"] .suya-boton');
  await p.keyboard.press("F1");
  const reservada = await espera(p, () => /reserved|cannot be used/.test(document.querySelector(".controles-aviso")?.textContent ?? ""));
  const trasReservada = await fila(p, "misiones");
  ok("reservadaSeRechaza", reservada && trasReservada.suya === "L", { aviso: await p.evaluate(() => document.querySelector(".controles-aviso")?.textContent ?? ""), trasReservada });
  await cerrarAjustes(p);

  // 3. saved per device: survives a reload
  await p.reload();
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  const guardado = await p.evaluate(() => localStorage.getItem("numinia.teclas"));
  await p.keyboard.press("KeyL");
  const lTrasRecargar = await espera(p, () => !document.getElementById("libro").hidden);
  await p.keyboard.press("KeyL");
  await espera(p, () => document.getElementById("libro").hidden);
  ok("sobreviveALaRecarga", lTrasRecargar && /"misiones":"KeyL"/.test(guardado ?? ""), { guardado });

  // 4. Reset all: J is back, L is not
  await abrirControles(p);
  await p.evaluate(() => document.querySelector(".controles-reset").click());
  await p.waitForTimeout(300);
  await cerrarAjustes(p);
  await p.keyboard.press("KeyL");
  await p.waitForTimeout(500);
  const lYaNo = !(await libroAbierto(p));
  await p.keyboard.press("KeyJ");
  const jVuelve = await espera(p, () => !document.getElementById("libro").hidden);
  ok("restablecerDevuelveJ", lYaNo && jVuelve && (await p.evaluate(() => localStorage.getItem("numinia.teclas") ?? "")).indexOf("KeyL") < 0, {});
  await ctx.close();
} catch (e) { checks.excepcion = { ok: false, error: String(e).split("\n").slice(0, 20).join(" | ") }; }
await browser.close();

const allOk = Object.values(checks).every((c) => c.ok) && errors.length === 0 && Object.keys(checks).length >= 8;
console.log(JSON.stringify({ checks, errors }, null, 1));
console.log(allOk ? "E2E TECLAS-REASIGNAR OK" : "E2E TECLAS-REASIGNAR FALLA");
process.exit(allOk ? 0 : 1);
