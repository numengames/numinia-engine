// HUD overlap check (a browser, no GPU needed: it is NOT in `npm run gates`). Opens the plaza at several sizes and, for each one, lists
//   · HUD frames (fixed boxes under <body>) that overlap another,
//   · buttons that overlap another button (a map's own controls, drawn over it on purpose, are not counted),
//   · buttons that leave the screen,
//   · on touch sizes, buttons under 44 px.
// Exit code 1 when a frame or a button overlaps, leaves the screen or (touch) is under 44 px. Photos (JPEG q80) with --fotos <dir>.
// Use:  node tools/hud-solapes.mjs [--url <plaza url>] [--fotos <dir>] [--tag <name>] [--espera <ms>] [--solo <text of a size>,…]
// Needs a running plaza: `tools/plaza.sh`, or `npm run server` + `npm run dev`, then pass its page URL with ?server=ws://…
// Env: PW_CORE (path of playwright-core), CHROME (executable), CHROME_ARGS (space separated).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const URL_ = arg("url", "http://127.0.0.1:5173/?webgl2");
const FOTOS = arg("fotos", ""), TAG = arg("tag", "hud"), ESPERA = +arg("espera", "12000"), SOLO = arg("solo", "").split(",").filter(Boolean);
const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)(PW);

const TAMANOS = [
  { n: "1280x720", w: 1280, h: 720 }, { n: "1440x900", w: 1440, h: 900 }, { n: "1920x1080", w: 1920, h: 1080 }, { n: "2560x1440", w: 2560, h: 1440 },
  { n: "tablet-820x1180", w: 820, h: 1180, tactil: true }, { n: "movil-390x844", w: 390, h: 844, tactil: true }, { n: "movil-844x390", w: 844, h: 390, tactil: true },
  { n: "tactil-escritorio-1280x720", w: 1280, h: 720, tactil: true, extra: "&aparato=escritorio" }, // a touch screen with the desktop layout (a touch laptop, a tablet asked for the desktop page): the map's own buttons show here
  { n: "movil-320x568", w: 320, h: 568, tactil: true }, { n: "movil-568x320", w: 568, h: 320, tactil: true }, // the smallest phones still in use
];

// runs in the page
const sonda = (tactil) => {
  const visible = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0 || r.width < 2 || r.height < 2 ? null : r; };
  const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
  const cruce = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 1 && y > 1; };
  const marcos = [];
  for (const e of document.body.children) {
    if (["CANVAS", "SCRIPT", "STYLE"].includes(e.tagName) || e.classList.contains("solo-lector")) continue;
    if (["fundido", "carga", "joy"].includes(e.id)) continue; // the fade, the loading cover and the floating stick are not frames
    const cs = getComputedStyle(e); if (cs.position !== "fixed" && cs.position !== "absolute") continue;
    const r = visible(e); if (!r || (!e.textContent.trim() && !e.querySelector("canvas,svg,button,input"))) continue;
    marcos.push({ id: e.id || e.className || e.tagName, r });
  }
  const nombre = (e) => (e.id ? `#${e.id}` : e.tagName.toLowerCase()) + ":" + (e.getAttribute("aria-label") || e.textContent || e.title || "").trim().replace(/\s+/g, " ").slice(0, 18);
  const botones = [...document.querySelectorAll("button,a[href],input,select,[role=button]")].map((e) => ({ e, r: visible(e) })).filter((x) => x.r && !x.e.closest("dialog:not([open]),[hidden]"));
  const solapes = { marcos: [], botones: [] };
  for (let i = 0; i < marcos.length; i++) for (let j = i + 1; j < marcos.length; j++) if (cruce(marcos[i].r, marcos[j].r)) solapes.marcos.push(`${marcos[i].id} ${JSON.stringify(R(marcos[i].r))} × ${marcos[j].id} ${JSON.stringify(R(marcos[j].r))}`);
  for (let i = 0; i < botones.length; i++) for (let j = i + 1; j < botones.length; j++) {
    const a = botones[i].e, b = botones[j].e;
    if (a.contains(b) || b.contains(a) || (a.closest("#minimapa") && b.closest("#minimapa"))) continue; // the map's own controls sit over the map on purpose
    if (cruce(botones[i].r, botones[j].r)) solapes.botones.push(`${nombre(a)} × ${nombre(b)}`);
  }
  const W = innerWidth, H = innerHeight;
  const fuera = botones.filter((x) => x.r.left < -1 || x.r.top < -1 || x.r.right > W + 1 || x.r.bottom > H + 1).map((x) => `${nombre(x.e)} ${JSON.stringify(R(x.r))}`);
  const pequenos = botones.filter((x) => (x.r.width < 44 || x.r.height < 44) && (tactil || !x.e.closest("#minimapa"))).map((x) => `${nombre(x.e)} ${Math.round(x.r.width)}×${Math.round(x.r.height)}`);
  return { solapes, fuera, pequenos, marcos: marcos.map((m) => `${m.id} ${JSON.stringify(R(m.r))}`) };
};

const navegador = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: (process.env.CHROME_ARGS ?? "--enable-unsafe-swiftshader --use-angle=swiftshader").split(" ").filter(Boolean) });
if (FOTOS) mkdirSync(FOTOS, { recursive: true });
let mal = 0;
for (const t of TAMANOS) {
  if (SOLO.length && !SOLO.some((s) => t.n.includes(s))) continue;
  const ctx = await navegador.newContext({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: 1, hasTouch: !!t.tactil, isMobile: !!t.tactil });
  const p = await ctx.newPage();
  await p.goto(URL_ + (t.extra ?? ""), { waitUntil: "load" }); await p.waitForTimeout(ESPERA);
  // states: the page as it loads; on desktop also the chat open (Enter) and the dial at «Completo» (U)
  const estados = [["", async () => {}]];
  if (!t.tactil) estados.push(["-chat", async () => { await p.keyboard.press("Enter"); }], ["-completo", async () => { await p.keyboard.press("Escape"); await p.keyboard.press("u"); }]);
  for (const [sufijo, entrar] of estados) {
    await entrar(); await p.waitForTimeout(500);
    const r = await p.evaluate(sonda, !!t.tactil); // on touch the map's own buttons count too: a thumb has to hit them
    const bad = r.solapes.marcos.length + r.solapes.botones.length + r.fuera.length + (t.tactil ? r.pequenos.length : 0);
    mal += bad;
    console.log(`${bad ? "FAIL" : "ok  "} ${t.n}${sufijo}: ${r.solapes.marcos.length} frame overlaps, ${r.solapes.botones.length} button overlaps, ${r.fuera.length} off screen${t.tactil ? `, ${r.pequenos.length} under 44 px` : ""}`);
    for (const l of [...r.solapes.marcos, ...r.solapes.botones, ...r.fuera]) console.log(`     ${l}`);
    if (t.tactil) for (const l of r.pequenos) console.log(`     small: ${l}`);
    if (FOTOS) await p.screenshot({ path: `${FOTOS}/${TAG}-${t.n}${sufijo}.jpg`, type: "jpeg", quality: 80 });
  }
  await ctx.close();
}
await navegador.close();
console.log(mal ? `\n${mal} problem(s)` : "\nHUD clean at every size");
process.exit(mal ? 1 : 0);
