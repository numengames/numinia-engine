// e2e leg «accesibilidad-nombres»: every control the page offers can be named by a screen reader.
// Opens the plaza at 1280x720 (mouse) and at 390x844 (touch phone) and, in three states (just loaded; settings dialog
// open; the panels the bar's buttons open: build, bag, adventures, the «…» menu), walks Chromium's accessibility tree
// (CDP `Accessibility.getFullAXTree`) and FAILS when:
//   - a node that is not ignored (so not `aria-hidden`, not `display:none`) with role button, link, checkbox, slider,
//     combobox, textbox, tab or menuitem has an empty accessible name,
//   - an element has `tabindex` > 0 (it breaks the natural focus order),
//   - two elements share the same `id`,
//   - an `<img>` has no `alt` attribute (a decorative one says `alt=""`).
// Offenders are printed as `selector · role · outerHTML (≤120 chars)`. No dependency: DOM + the browser's own tree.
// Reads BASE (?webgl2&server=…) like the other legs; prints JSON; exit 0 only when no offender is found.
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Roles that must have a name (the ones a person acts on). */
const ROLES = new Set(["button", "link", "checkbox", "slider", "combobox", "textbox", "tab", "menuitem"]);

/** Runs in the page: a short selector and the start of the outerHTML of `this`. */
function describir() {
  const el = this;
  const css = (e) => {
    if (e.id) return `#${CSS.escape(e.id)}`;
    const partes = [];
    for (let n = e, i = 0; n && n.nodeType === 1 && i < 4; n = n.parentElement, i++) {
      if (n.id) { partes.unshift(`#${CSS.escape(n.id)}`); break; }
      const hermanos = n.parentElement ? [...n.parentElement.children].filter((x) => x.tagName === n.tagName) : [n];
      const cls = [...n.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("");
      partes.unshift(`${n.tagName.toLowerCase()}${cls}${hermanos.length > 1 ? `:nth-of-type(${hermanos.indexOf(n) + 1})` : ""}`);
    }
    return partes.join(" > ");
  };
  return { selector: css(el), html: el.outerHTML.replace(/\s+/g, " ").slice(0, 120) };
}

/** The DOM-only checks (tabindex, duplicate ids, img alt), run in the page. */
function revisarDom() {
  const css = (e) => (e.id ? `#${CSS.escape(e.id)}` : `${e.tagName.toLowerCase()}${[...e.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("")}`);
  const fila = (e, que) => ({ selector: css(e), rol: que, html: e.outerHTML.replace(/\s+/g, " ").slice(0, 120) });
  const out = [];
  for (const e of document.querySelectorAll("[tabindex]")) if (Number(e.getAttribute("tabindex")) > 0) out.push(fila(e, "tabindex>0"));
  const vistos = new Map();
  for (const e of document.querySelectorAll("[id]")) { const l = vistos.get(e.id) ?? []; l.push(e); vistos.set(e.id, l); }
  for (const [id, l] of vistos) if (l.length > 1) out.push({ ...fila(l[1], `id duplicado ×${l.length}`), selector: `#${CSS.escape(id)}` });
  for (const e of document.querySelectorAll("img:not([alt])")) out.push(fila(e, "img sin alt"));
  return out;
}

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const result = { ok: true, errors: [], pasadas: {}, offenders: [] };
const vistos = new Set();

/** Audits one state of one page; adds new offenders to the report. */
async function auditar(page, cdp, nombre) {
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const sinNombre = [];
  let revisados = 0;
  for (const n of nodes) {
    const rol = n.role?.value;
    if (n.ignored || !ROLES.has(rol) || n.backendDOMNodeId === undefined) continue;
    revisados++;
    if (String(n.name?.value ?? "").trim() !== "") continue;
    try {
      const { object } = await cdp.send("DOM.resolveNode", { backendNodeId: n.backendDOMNodeId });
      const r = await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: describir.toString(), returnByValue: true });
      sinNombre.push({ ...r.result.value, rol });
    } catch (e) { sinNombre.push({ selector: `backendNode ${n.backendDOMNodeId}`, rol, html: String(e).slice(0, 80) }); }
  }
  const dom = await page.evaluate(revisarDom);
  const todos = [...sinNombre, ...dom];
  const nuevos = [];
  for (const o of todos) { const k = `${o.selector}|${o.rol}`; if (!vistos.has(k)) { vistos.add(k); nuevos.push(o); } }
  result.pasadas[nombre] = { revisados, sinNombre: sinNombre.length, dom: dom.length, nuevos: nuevos.length };
  for (const o of nuevos) result.offenders.push(`${o.selector} · ${o.rol} · ${o.html}  [${nombre}]`);
  if (todos.length) result.ok = false;
}

const pulsar = async (page, selector, tactil) => {
  const el = await page.$(selector);
  if (!el || !(await el.isVisible())) return false;
  await (tactil ? el.tap() : el.click()).catch(() => {});
  await sleep(600);
  return true;
};

try {
  for (const [vista, cfg] of [
    ["escritorio 1280x720", { viewport: { width: 1280, height: 720 } }],
    ["movil 390x844", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }],
  ]) {
    const tactil = !!cfg.hasTouch;
    const ctx = await browser.newContext(cfg);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => result.errors.push(String(e)));
    await page.goto(BASE);
    await page.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
    await sleep(2500);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("DOM.enable"); await cdp.send("Accessibility.enable");

    await auditar(page, cdp, `${vista} · recien cargada`);

    // the settings dialog: «Ajustes» sits inside the bar's «Menú» list now (O opens it), not on the page itself
    await page.keyboard.press("KeyO");
    await page.waitForFunction(() => { const b = document.getElementById("ajustes-abrir"); return !!b && b.getClientRects().length > 0; }, null, { timeout: 4000 }).catch(() => {});
    if (await pulsar(page, "#ajustes-abrir", tactil)) {
      await auditar(page, cdp, `${vista} · ajustes abiertos`);
      await pulsar(page, "#ajustes-cerrar", tactil);
      await page.keyboard.press("Escape");
      await sleep(300);
    } else result.errors.push(`${vista}: no encuentro el botón de ajustes (#ajustes-abrir)`);

    // the panels the bar's buttons open, one at a time, and the drop-down menus of the bar
    for (const [id, nombre] of [["#construir", "construir"], ["#inventario-abrir", "bolsa"], ["#misiones", "aventuras"], ["#chat-boton", "chat"], ["#hud-personaje-abrir", "personaje"], ["#mas", "menu movil"]]) {
      if (!(await pulsar(page, id, tactil))) continue;
      await auditar(page, cdp, `${vista} · ${nombre}`);
      await pulsar(page, id, tactil); // the same button folds it again
      await page.keyboard.press("Escape");
      await sleep(300);
    }
    for (const b of await page.$$("#barra-arriba > button[aria-haspopup=menu]")) {
      if (!(await b.isVisible())) continue;
      const nombre = (await b.getAttribute("aria-label")) ?? (await b.innerText()) ?? "menu";
      await (tactil ? b.tap() : b.click()).catch(() => {});
      await sleep(500);
      await auditar(page, cdp, `${vista} · menu «${String(nombre).trim().slice(0, 20)}»`);
      await page.keyboard.press("Escape");
      await sleep(300);
    }
    // the big map (M on a keyboard)
    if (!tactil) { await page.keyboard.press("KeyM"); await sleep(800); await auditar(page, cdp, `${vista} · mapa`); await page.keyboard.press("KeyM"); await sleep(300); }
    await ctx.close();
  }
} catch (e) { result.errors.push(String(e).split("\n")[0]); result.ok = false; }
await browser.close();
if (result.errors.length) result.ok = false;
console.log(JSON.stringify(result, null, 1));
process.exit(result.ok ? 0 : 1);
