// e2e leg N13 (photo mode): a PC tab (1280×720) and, in Chromium, a phone tab (390×844, touch). PC: P hides the whole
// interface (only the world and the photo bar), the avatar stands still while W moves the camera (on its leash), a
// drag turns it, the «Verdemar» filter and the frame go live, Enter makes the picture: a PNG at 2× (device pixel ratio
// 2) whose foot band has the frame's colour and whose pixels lie on the filter's line; «Guardar» downloads it,
// «Copiar enlace» copies `#foto=…`; Esc gives everything back (play camera, keys walk again). The link opened in a
// new tab leaves the address bar, marks the place as the waypoint and turns the camera toward it. Phone: the camera
// button, one finger on the LEFT half turns the camera (no joystick in a photo), the round button shoots and
// «Compartir» hands the PNG file and the link to the Web Share API (stubbed: a headless browser has no share sheet).
// Usage (tools/auto.sh e2e runs it): BASE=http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792 node tools/e2e-piernas/foto.mjs
import { createRequire } from "node:module";
import { existsSync, statSync, readFileSync } from "node:fs";
import { resolveChrome } from "../e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const ENGINE = process.env.BROWSER ?? "chromium";
const browser = await (ENGINE === "firefox" ? firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }) : chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }));
const errors = [];
const open = async (ctx, url = BASE) => {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (() => { const c = document.getElementById("carga"); return !c || c.hidden; })(), null, { timeout: 60000 });
  // The live frame is drawn at a quarter of the pixel ratio: a software renderer would otherwise spend most of this leg
  // drawing 2560×1440 frames nobody looks at. The picture is NOT affected: `capturar()` draws it again at the device
  // ratio (2×) by itself, and the size/pixel checks below still read that full-size picture.
  await p.evaluate(() => { const v = globalThis.__numinia.view; v.power.setResolucion(0.25); v.applyPixelRatio(); });
  return p;
};
const checks = {};
const ok = (k, v, data) => { checks[k] = { ok: !!v, ...data }; };
const R = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const cam = (p) => p.evaluate(() => globalThis.__numinia.view.cam.estado());
const me = (p) => p.evaluate(() => globalThis.__numinia.session.selfPosition(1));
const settle = (p) => p.waitForFunction(() => globalThis.__numinia.view.cam.estado().quieta, null, { timeout: 20000 });
/** What is on screen: elements of the page that a person sees (visible and not hidden by visibility). */
const visibles = (p) => p.evaluate(() => ["hud", "barra-arriba", "chat", "misiones", "help", "minimapa", "foto"].filter((id) => {
  const e = document.getElementById(id); if (!e) return false;
  const s = getComputedStyle(e), r = e.getBoundingClientRect();
  return s.visibility !== "hidden" && s.display !== "none" && r.width > 0 && r.height > 0;
}));
/** Pixels of the last photo: the foot band's middle and a sample of the picture (to check the filter's line). */
const pixeles = (p) => p.evaluate(async () => {
  const url = await globalThis.__numinia.foto.datos();
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const banda = Array.from(x.getImageData(Math.round(img.width / 2), img.height - 4, 1, 1).data);
  const d = x.getImageData(0, 0, img.width, Math.round(img.height * 0.8)).data, muestra = [];
  for (let i = 0; i < d.length; i += 4 * 4099) muestra.push([d[i], d[i + 1], d[i + 2]]);
  const distintos = new Set(muestra.map((m) => m.join(","))).size;
  return { w: img.width, h: img.height, banda, muestra, distintos };
});

try {
  // ---------------- PC ----------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("numinia.ajustes", JSON.stringify({ v: 1, valores: { "graficos.resolucion": 50 } })); } catch { /* storage blocked: the page starts at full ratio */ } }); // the PC tab's first frames are cheap too
  if (ENGINE === "chromium") await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const p = await open(ctx);
  await p.bringToFront();
  // the minimap mounts after the first frame (0.78.0): wait for it before taking the picture of what is on screen
  await p.waitForFunction(() => { const e = document.getElementById("minimapa"); return !!e && e.getBoundingClientRect().width > 0; }, null, { timeout: 20000 });
  const antes = await visibles(p);
  await p.mouse.click(640, 400); // focus the page (a click on the world, no drag)
  // ux2-barra: P opens the bar's «Cámara» menu with the focus on «Foto»; Enter takes the photo mode
  await p.keyboard.press("KeyP");
  await p.waitForFunction(() => document.activeElement?.id === "foto-abrir", null, { timeout: 3000 });
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => globalThis.__numinia.foto.activo());
  const enFoto = await visibles(p), c0 = await cam(p), m0 = await me(p);
  // #hud (the statistics line) is off by default since U23: the interface that must go and come back is the bar and the minimap
  ok("abrir", c0.modo === "foto" && enFoto.length === 1 && enFoto[0] === "foto" && antes.includes("minimapa") && antes.includes("barra-arriba"), { antes, enFoto, modo: c0.modo });

  // W walks the camera, not you; Space does not jump. Hold it until it has actually covered a
  // fixed distance (not a fixed wall-clock time): under a loaded machine a real-time hold can
  // render too few frames and fall short even though the camera works fine — it just needs more
  // wall-clock time to cover the same ground. The timeout below is a generous safety net for a
  // genuinely broken camera, not the measurement itself.
  const OBJETIVO_M = 1; // metres the free camera must cover before we let go of W
  await p.keyboard.down("KeyW");
  await p.waitForFunction(({ x0, z0, objetivo }) => {
    const e = globalThis.__numinia.view.cam.estado();
    return Math.hypot(e.pivote.x - x0, e.pivote.z - z0) >= objetivo;
  }, { x0: c0.pivote.x, z0: c0.pivote.z, objetivo: OBJETIVO_M }, { timeout: 60000 });
  await p.keyboard.up("KeyW");
  await p.keyboard.press("Space"); // the focused round button: makes a picture (no jump)
  await p.waitForFunction(() => !!globalThis.__numinia.foto.ultima(), null, { timeout: 15000 });
  await p.keyboard.press("Escape"); // back to framing
  await settle(p);
  const c1 = await cam(p), m1 = await me(p);
  const avance = Math.hypot(c1.pivote.x - c0.pivote.x, c1.pivote.z - c0.pivote.z);
  ok("quieto", Math.hypot(m1.x - m0.x, m1.z - m0.z) < 0.01 && Math.abs(m1.y - m0.y) < 0.01 && avance >= OBJETIVO_M && avance <= 12.01, { avatarSeMueve: R(Math.hypot(m1.x - m0.x, m1.z - m0.z), 3), camaraAvanza: R(avance) });

  // a left drag turns the camera (in play mode a plain left drag also orbits; here it must too, no click)
  await p.mouse.move(500, 400); await p.mouse.down(); await p.mouse.move(700, 380, { steps: 10 }); await p.mouse.up(); await settle(p);
  const c2 = await cam(p);
  ok("girar", Math.abs(c2.yaw - c1.yaw) > 0.5, { giro: R(c2.yaw - c1.yaw) });

  // filter + frame live, then Enter
  await p.keyboard.press("Digit3"); await p.keyboard.press("KeyF");
  const vivo = await p.evaluate(() => ({ filtro: globalThis.__numinia.view.renderer.domElement.style.filter, marco: !document.getElementById("foto-marco").hidden, nombre: document.querySelector("#foto-marco .nombre").textContent }));
  await p.evaluate(() => document.activeElement?.blur?.());
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => !document.querySelector("#foto .foto-hecha").hidden && globalThis.__numinia.foto.ultima()?.nombre, null, { timeout: 15000 });
  const u = await p.evaluate(() => globalThis.__numinia.foto.ultima());
  const px = await pixeles(p);
  const fondo = [0x14, 0x11, 0x0f], verdemar = [0xa6, 0xda, 0xd5];
  // Verdemar = 85 % duotone night → verdemar + 15 % original: every pixel near that line (generous: the 15 % original)
  const enLinea = px.muestra.every(([r, g, b]) => { const t = (g - fondo[1]) / (verdemar[1] - fondo[1]); return Math.abs(r - (fondo[0] + t * (verdemar[0] - fondo[0]))) < 45 && Math.abs(b - (fondo[2] + t * (verdemar[2] - fondo[2]))) < 45; });
  ok("foto", vivo.filtro.includes("foto-f-verdemar") && vivo.marco && vivo.nombre.length > 0 && u.ancho === 2560 && u.alto === 1440 && u.bytes > 20000 && /\.png$/.test(u.nombre)
    && px.w === 2560 && Math.abs(px.banda[0] - fondo[0]) <= 2 && Math.abs(px.banda[1] - fondo[1]) <= 2 && px.distintos > 5 && enLinea,
    { vivo, ultima: u, banda: px.banda, distintos: px.distintos, enLinea, ejemplo: px.muestra.slice(0, 3) });

  // Guardar → a download; Copiar enlace → the clipboard
  const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 10000 }), p.click("#foto .foto-guardar")]);
  const ruta = await descarga.path(), bytes = ruta ? statSync(ruta).size : 0, cabecera = ruta ? readFileSync(ruta).subarray(1, 4).toString() : "";
  ok("guardar", descarga.suggestedFilename() === u.nombre && bytes === u.bytes && cabecera === "PNG", { archivo: descarga.suggestedFilename(), bytes, cabecera });
  let enlace = u.enlace;
  if (ENGINE === "chromium") {
    await p.click("#foto .foto-copiar-enlace");
    await p.waitForFunction(() => /copiado/i.test(document.querySelector("#foto .foto-hecha .estado").textContent), null, { timeout: 5000 });
    enlace = await p.evaluate(() => navigator.clipboard.readText());
  }
  ok("enlace", /#foto=-?\d+(\.\d)?,-?\d+(\.\d)?,-?\d+(\.\d)?,-?\d+,-?\d+,\d+(\.\d)?$/.test(enlace) && enlace.startsWith(BASE.split("#")[0]) && enlace === u.enlace, { enlace });

  // Esc twice: the picture closes, then the photo mode; everything back, and W walks you again
  await p.keyboard.press("Escape"); await p.keyboard.press("Escape");
  await p.waitForFunction(() => !globalThis.__numinia.foto.activo());
  const fuera = await visibles(p), c3 = await cam(p);
  await p.mouse.click(640, 400);
  // hold W until the avatar has covered a fixed distance (not a fixed wall-clock time: on a loaded machine a timed hold
  // renders too few frames); the timeout is only the safety net for a genuinely stuck avatar
  await p.keyboard.down("KeyW");
  await p.waitForFunction(({ x0, z0 }) => { const s = globalThis.__numinia.session.selfPosition(1); return Math.hypot(s.x - x0, s.z - z0) >= 0.7; }, { x0: m1.x, z0: m1.z }, { timeout: 60000 });
  await p.keyboard.up("KeyW"); await p.waitForTimeout(300);
  const m3 = await me(p);
  ok("cerrar", c3.modo === "juego" && fuera.includes("minimapa") && fuera.includes("barra-arriba") && !fuera.includes("foto") && Math.hypot(m3.x - m1.x, m3.z - m1.z) > 0.5
    && (await p.evaluate(() => globalThis.__numinia.view.renderer.domElement.style.filter)) === "", { fuera, modo: c3.modo, anda: R(Math.hypot(m3.x - m1.x, m3.z - m1.z)) });

  // the link opened in a new tab: hash taken out, the place is the waypoint, the camera turns toward it.
  // The first tab is closed first: a headless browser keeps every tab «visible» and drawing, so with two software-rendered
  // worlds (the first one at 2× pixel ratio) the new tab's loading screen needs 60 s+ (measured: the same URL, with no
  // hash at all, is just as slow with a second tab open; with the first tab closed the link tab is ready in ~5 s). A real
  // browser hides the other tab and the engine draws nothing in a hidden one (power.shouldDraw).
  await p.goto("about:blank"); // stops the first world (closing the last tab of a headless context closes the browser)
  const q = await open(ctx, enlace);
  await q.waitForFunction(() => globalThis.__numinia.foto.guia()?.estado !== "esperando", null, { timeout: 20000 });
  // the destination is handed to the map, which lands after the first frame (0.78.0): wait for the marker
  await q.waitForFunction(() => !!globalThis.__numinia.mapa.destino(), null, { timeout: 20000 }).catch(() => {}); // «llegar» below says what it saw
  const g = await q.evaluate(() => ({ guia: globalThis.__numinia.foto.guia(), destino: globalThis.__numinia.mapa.destino(), hash: location.hash, yo: globalThis.__numinia.session.selfPosition(1) }));
  await settle(q);
  const cq = await cam(q);
  const quiere = Math.atan2(-(g.guia.x - g.yo.x), -(g.guia.z - g.yo.z)), dif = Math.abs(Math.atan2(Math.sin(cq.yaw - quiere), Math.cos(cq.yaw - quiere)));
  const lejos = Math.hypot(g.guia.x - g.yo.x, g.guia.z - g.yo.z);
  ok("llegar", g.hash === "" && g.destino?.id === "foto" && Math.abs(g.destino.x - g.guia.x) < 1e-6 && (lejos <= 3 ? g.guia.estado === "llegado" : dif < 0.05), { guia: g.guia, destino: g.destino, hash: g.hash, rumboError: R(dif, 3), lejos: R(lejos) });
  await q.close();
  await ctx.close();

  // ---------------- phone (Chromium: touch through CDP) ----------------
  if (ENGINE === "chromium") {
    const W = 390, H = 844;
    const mctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await mctx.addInitScript(() => { // a share sheet that records what it was handed
      globalThis.__compartido = [];
      navigator.canShare = (d) => !!d?.files?.length && d.files.every((f) => f.type === "image/png");
      navigator.share = async (d) => { globalThis.__compartido.push({ files: (d.files ?? []).map((f) => ({ name: f.name, type: f.type, size: f.size })), url: d.url, title: d.title, text: d.text }); };
    });
    const t = await open(mctx);
    // the phone's touch layer («…» menu, joystick) mounts after the first frame (movil.ts is imported lazily)
    // and the loading screen fades for 0.7 s after «listo», taking the taps until it is hidden
    await t.waitForFunction(() => !!document.getElementById("mas") && !!document.getElementById("carga")?.hidden, null, { timeout: 20000 });
    const cdp = await mctx.newCDPSession(t);
    const touch = async (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const swipe = async (a, b, steps = 8) => { await touch("touchStart", [a]); for (let i = 1; i <= steps; i++) await touch("touchMove", [[a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps]]); await touch("touchEnd", []); };
    // ux2-barra: on a phone the top bar shows only «Menú»; «Foto» is in the «Más» menu (#mas): its unfolding entry
    // (the one with no data-id) shows the rest, «Foto» among them. On a wider screen: «Cámara» › «Foto».
    const centro = (sel) => t.evaluate((sel) => { const b = document.querySelector(sel); if (!b) return { visible: false }; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, visible: r.width > 0 && getComputedStyle(b).visibility !== "hidden" }; }, sel);
    const tocar = async (sel) => { const c = await centro(sel); if (c.visible) { await t.touchscreen.tap(c.x, c.y); await t.waitForTimeout(250); } return c.visible; };
    if (!(await tocar("#camara-abrir"))) { await tocar("#mas"); if (!(await centro('#mas-menu button[data-id="foto-abrir"]')).visible) await tocar("#mas-menu button:not([data-id])"); }
    const sel = (await centro("#foto-abrir")).visible ? "#foto-abrir" : '#mas-menu button[data-id="foto-abrir"]';
    const boton = await centro(sel);
    await t.touchscreen.tap(boton.x, boton.y);
    await t.waitForFunction(() => globalThis.__numinia.foto.activo());
    const v = await visibles(t), mm0 = await me(t), tc0 = await cam(t);
    // one finger on the LEFT half (the joystick's half in play): in a photo it turns the camera and you stay
    await swipe([W * 0.25, 420], [W * 0.25 + 120, 420]); await settle(t);
    const tc1 = await cam(t), mm1 = await me(t);
    const joy = await t.evaluate(() => getComputedStyle(document.getElementById("joy")).display);
    const disparo = await t.evaluate(() => { const r = document.querySelector("#foto .foto-disparar").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, dentro: r.right <= innerWidth && r.bottom <= innerHeight && r.x >= 0 }; });
    await t.touchscreen.tap(disparo.x, disparo.y);
    await t.waitForFunction(() => !document.querySelector("#foto .foto-hecha").hidden && globalThis.__numinia.foto.ultima(), null, { timeout: 15000 });
    const mu = await t.evaluate(() => ({ u: globalThis.__numinia.foto.ultima(), compartirVisible: !document.querySelector("#foto .foto-compartir").hidden, copiarImagen: !document.querySelector("#foto .foto-copiar-imagen").hidden }));
    const share = await t.evaluate(() => { const r = document.querySelector("#foto .foto-compartir").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await t.touchscreen.tap(share.x, share.y);
    await t.waitForFunction(() => globalThis.__compartido.length > 0, null, { timeout: 5000 });
    const comp = await t.evaluate(() => globalThis.__compartido[0]);
    ok("movil", boton.visible && v.length === 1 && v[0] === "foto" && Math.abs(tc1.yaw - tc0.yaw) > 0.3 && Math.hypot(mm1.x - mm0.x, mm1.z - mm0.z) < 0.01 && joy === "none" && disparo.dentro
      && mu.u.ancho === 780 && mu.u.alto === 1688 && mu.compartirVisible && !mu.copiarImagen
      && comp.files.length === 1 && comp.files[0].type === "image/png" && comp.files[0].size === mu.u.bytes && comp.url === mu.u.enlace && /#foto=/.test(comp.url),
      { boton, visibles: v, giro: R(tc1.yaw - tc0.yaw), anda: R(Math.hypot(mm1.x - mm0.x, mm1.z - mm0.z), 3), joy, ultima: mu.u, compartido: comp });
    await mctx.close();
  }
} catch (e) { checks.excepcion = { ok: false, error: String(e).split("\n").slice(0, 12).join(" | ") }; }
await browser.close();

const allOk = Object.values(checks).every((c) => c.ok) && errors.length === 0 && Object.keys(checks).length >= (ENGINE === "chromium" ? 9 : 8);
console.log(JSON.stringify({ engine: ENGINE, checks, errors }, null, 1));
console.log(allOk ? "E2E FOTO OK" : "E2E FOTO FALLA");
process.exit(allOk ? 0 : 1);
