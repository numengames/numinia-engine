// e2e leg «formato-distinto» (J2b): the server's WELCOME carries another wire format than this page (the first connection is rewritten in
// flight to say format 1). The page must show «The world was updated: reload the page» with a button (role=alert, assertive), must NOT
// join (no avatar), and the button reloads: the second connection is left alone, so the reloaded page joins normally.
// Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { resolveChrome } from "../e2e-chrome.mjs";
import { existsSync } from "node:fs";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const MSG_WELCOME = 5;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const out = { ok: false };
let p = null, consola = [], urls = [], conexiones = 0, reescrita = 0, vistos = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  p = await ctx.newPage();
  const errores = []; p.on("pageerror", (e) => errores.push(String(e))); p.on("console", (m) => consola.push(m.type() + ": " + m.text().slice(0, 200)));
  // Only the world server's socket: the dev server's own hot-reload socket (same host, another port) must not count as "the first connection".
  const puertoServidor = new URL(BASE).searchParams.get("server")?.match(/:(\d+)\/?$/)?.[1] ?? "\\d+";
  await p.routeWebSocket(new RegExp(`^wss?://127\\.0\\.0\\.1:${puertoServidor}/?(\\?.*)?$`), (ws) => {
    const quien = ++conexiones; urls.push(ws.url());
    const server = ws.connectToServer();
    ws.onMessage((m) => server.send(m));
    let primera = true;
    server.onMessage((m) => {
      if (vistos.length < 6) vistos.push(`${quien}:${typeof m === "string" ? "txt" : m.length + "b#" + m[0]}`);
      if (quien === 1 && primera && typeof m !== "string" && m[0] === MSG_WELCOME) { primera = false; const b = Buffer.from(m); b[b.length - 1] = 1; reescrita++; ws.send(b); return; }
      ws.send(m);
    });
    server.onClose(() => ws.close());
  });
  await p.goto(BASE);
  await p.waitForFunction(() => { const c = document.getElementById("formato-distinto"); return c && !c.hidden; }, null, { timeout: 100000 });
  out.aviso = await p.evaluate(() => {
    const c = document.getElementById("formato-distinto"), b = c.querySelector("button"), r = c.getBoundingClientRect();
    return { texto: c.querySelector("p").textContent, boton: b.textContent, rol: c.getAttribute("role"), vivo: c.getAttribute("aria-live"), servidor: c.dataset.servidor, pagina: c.dataset.pagina,
      enfocado: document.activeElement === b, visible: r.width > 100 && r.height > 40 && r.left >= 0 && r.right <= innerWidth, entidad: globalThis.__numinia?.session.entity ?? null };
  });
  out.reescrita = reescrita;
  const a = out.aviso;
  const bien1 = /(updated.*reload|actualizado.*recarga)/i.test(a.texto) && /(reload|recarga)/i.test(a.boton) && a.rol === "alert" && a.vivo === "assertive" && a.servidor === "1" && a.enfocado && a.visible && (a.entidad === -1 || a.entidad === null) && reescrita === 1;
  // the button reloads; the second connection is untouched, so this time the page joins
  // (a marker on the old document instead of waitForNavigation: the reload of a dev page can take longer than any navigation timeout under load)
  await p.evaluate(() => { globalThis.__antesDeRecargar = true; });
  out.fotograma = await p.evaluate(() => Promise.race([new Promise((r) => requestAnimationFrame(() => r("raf ok"))), new Promise((r) => setTimeout(() => r("no frame in 10 s"), 10000))]));
  // the button holds focus (checked above), so Enter is the whole path for a keyboard or screen-reader user
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => globalThis.__antesDeRecargar === undefined && globalThis.__numinia, null, { timeout: 100000 });
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 100000 });
  out.trasRecargar = await p.evaluate(() => ({ oculto: document.getElementById("formato-distinto").hidden, entidad: globalThis.__numinia.session.entity }));
  out.errores = errores;
  out.ok = bien1 && out.trasRecargar.oculto === true && out.trasRecargar.entidad >= 0 && errores.length === 0;
} catch (e) {
  out.error = String(e).split("\n").slice(0, 8).join(" | "); out.urls = urls; out.vistos = vistos; out.conexiones = conexiones; out.reescrita = reescrita; out.consola = consola.slice(-15);
  try { out.estado = await p.evaluate(() => ({ caja: (() => { const c = document.getElementById("formato-distinto"); return c ? { hidden: c.hidden, texto: c.textContent } : null; })(), entidad: globalThis.__numinia?.session?.entity ?? "sin __numinia", formato: globalThis.__numinia?.session?.formatoDistinto ?? null, hud: document.getElementById("hud")?.textContent?.slice(0, 120) })); } catch (e2) { out.estado = String(e2).slice(0, 100); }
}
await browser.close();
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);
