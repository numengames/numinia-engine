// Shared set-up of the VR menu e2e legs (tools/e2e-piernas/menu-vr*.mjs): one Quest 3 emulated with IWER on page A, optionally a second
// plain page B (someone else here: «Gente», the chat, «Lo cercano»). The legs are split so each one fits the battery's 120 s cap with the
// machine busy (swiftshader draws every frame in software; a ray + trigger press takes a few frames): they share this file, not each other.
// Not a leg itself (the battery only runs tools/e2e-piernas/*.mjs). Env: BASE, PW_CORE, CHROME; CANVAS=<dir> also writes the canvases there.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolveChrome } from "./e2e-chrome.mjs";

export const ID_SECCION = (i) => 10 + i; // menu-vr.ts idSeccion

// IWER draws through WebGL; each page gets its own tiny viewport (the cost of a frame goes with its pixels)
const VISTA_A = { width: 480, height: 300 };
const VISTA_B = { width: 240, height: 160 };

// The script injected into page A before anything else: the Quest 3 and the poses the legs use
const guion = (IWER) => IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    // the quaternion turning unit vector a onto unit vector b (THREE's setFromUnitVectors), as [x, y, z, w]
    const giro = (a, b) => { const d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; let x = a[1]*b[2]-a[2]*b[1], y = a[2]*b[0]-a[0]*b[2], z = a[0]*b[1]-a[1]*b[0], w = 1 + d;
      if (w < 1e-6) { x = 0; y = 0; z = 1; w = 0; } const n = Math.hypot(x, y, z, w); return [x/n, y/n, z/n, w/n]; };
    // look at your left wrist like at a watch: head pitched 40° down, the wrist 0.42 m along that gaze, the back of
    // the controller (its −X: muneca-gesto.ts normalDorsoLocal) towards the eyes
    globalThis.__mirarMuneca = () => {
      const d = globalThis.__iwer, h = d.position, p = -40 * Math.PI / 180;
      d.quaternion.set(Math.sin(p / 2), 0, 0, Math.cos(p / 2));
      const g = [0, Math.sin(p), -Math.cos(p)], L = 0.42, c = d.controllers.left;
      c.position.set(h.x + g[0] * L, h.y + g[1] * L, h.z + g[2] * L);
      const q = giro([-1, 0, 0], [-g[0], -g[1], -g[2]]); c.quaternion.set(q[0], q[1], q[2], q[3]);
      // the other hand between the eyes and the watch, to its right (the watch's glass faces the eyes: front side only)
      const r = d.controllers.right; r.position.set(h.x + 0.15, h.y - 0.12, h.z - 0.12);
    };
    // v11: the pose in which you read a real watch — head level, the wrist 0.25 m ahead, 0.10 m to the left and ~0.29 m UNDER the
    // eyes (52° below the gaze: outside the old 45° cone), the back of the controller towards the eyes
    globalThis.__relojNatural = () => {
      const d = globalThis.__iwer, h = d.position, c = d.controllers.left; d.quaternion.set(0, 0, 0, 1);
      const w = [-0.1, -0.26, -0.25]; c.position.set(h.x + w[0], h.y + w[1], h.z + w[2]);
      const q = giro([-1, 0, 0], [-w[0], -w[1], -w[2]].map((v) => v / Math.hypot(...w))); c.quaternion.set(q[0], q[1], q[2], q[3]);
      const r = d.controllers.right; r.position.set(h.x + 0.15, h.y - 0.2, h.z - 0.15);
    };
    // v11: the left arm stretched out in front (0.71 m from the eyes), the back of the hand up: it must not open the watch
    globalThis.__brazoEstirado = () => {
      const d = globalThis.__iwer, h = d.position, c = d.controllers.left; d.quaternion.set(0, 0, 0, 1);
      c.position.set(h.x - 0.15, h.y - 0.25, h.z - 0.65); const q = giro([-1, 0, 0], [0, 1, 0]); c.quaternion.set(q[0], q[1], q[2], q[3]);
    };
    globalThis.__bajarMuneca = () => { const d = globalThis.__iwer, h = d.position; d.quaternion.set(0, 0, 0, 1);
      const c = d.controllers.left; c.position.set(h.x - 0.2, h.y - 0.8, h.z - 0.1); c.quaternion.set(0, 0, 0, 1); };
    // aim the right controller from where it is at a world point: its position is local to the rig (the player's root)
    globalThis.__apuntar = (w) => {
      const r = globalThis.__numinia.view.vr.rig.position, c = globalThis.__iwer.controllers.right, p = c.position;
      const dx = w.x - (r.x + p.x), dy = w.y - (r.y + p.y), dz = w.z - (r.z + p.z);
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
      c.quaternion.set(cy * sx, sy * cx, -sy * sx, cy * cx);
    };
    // J3c: a stand-in speech recogniser (the real one needs the browser's online service): one result after 150 ms, the text in __dictado
    globalThis.SpeechRecognition = class { start() { setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: globalThis.__dictado || 'Dictado de prueba' }]] }); this.onend && this.onend(); }, 150); } stop() {} abort() {} };`;

// Runs one leg: `cuerpo(s)` gets the helpers below; the leg's last line is `E2E <etiqueta> OK|FALLA` and the exit code says which.
//   etiqueta: the leg's name for the last line · conB: also open page B (someone else here) · cuerpo: async (s) => { s.paso(...) … }
export async function correr(etiqueta, { conB = false }, cuerpo) {
  const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname;
  const CHROME = resolveChrome();
  const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?server=ws://127.0.0.1:8790";
  const BASE = BASE0.includes("webgl2") ? BASE0 : BASE0.replace("?", "?webgl2&");
  if (!existsSync(PW) || !existsSync(CHROME ?? "")) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
  const { chromium } = createRequire(import.meta.url)(PW);
  const IWER = readFileSync(new URL("../node_modules/iwer/build/iwer.min.js", import.meta.url).pathname, "utf8");
  const CANVAS = process.env.CANVAS ?? "";
  const r = { ok: false, pasos: [] };
  const errors = [];
  const t0 = Date.now();
  // each step prints its elapsed seconds as it passes, so a leg killed by the battery's cap still shows where the time went
  const paso = (nombre, ok, datos = {}) => { r.pasos.push({ paso: nombre, ok, ...datos }); console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${ok ? "ok" : "FALLA"} ${nombre}`); if (!ok) throw new Error(`${nombre}: ${JSON.stringify(datos)}`); };
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  try {
    const ctx = await browser.newContext({ viewport: VISTA_A });
    await ctx.addInitScript(guion(IWER));
    const a = await ctx.newPage();
    a.on("pageerror", (e) => errors.push(String(e)));
    a.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
    let b = null;
    if (conB) { // someone else here
      b = await (await browser.newContext({ viewport: VISTA_B })).newPage();
      b.on("pageerror", (e) => errors.push("B: " + String(e)));
    }
    const ctl = (code, arg) => a.evaluate(code, arg);
    const esperar = (fn, arg, ms = 8000) => a.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
    const boton = (m, nombre, v) => a.evaluate(([m, nombre, v]) => globalThis.__iwer.controllers[m].updateButtonValue(nombre, v), [m, nombre, v]);
    const gatillo = async (ms = 80) => { await boton("right", "trigger", 1); await a.waitForTimeout(ms); await boton("right", "trigger", 0); await a.waitForTimeout(200); };
    const lienzo = async (que, nombre) => {
      if (!CANVAS) return;
      const url = await ctl((que) => { const v = globalThis.__numinia.view.vr; return (que === "reloj" ? v.reloj.lienzo : v.menu.lienzo).toDataURL("image/png"); }, que);
      mkdirSync(CANVAS, { recursive: true });
      writeFileSync(`${CANVAS}/${nombre}.png`, Buffer.from(url.split(",")[1], "base64"));
    };
    // ray on a zone of the open panel + trigger
    const pulsarZona = async (id) => {
      const en = await ctl((id) => globalThis.__numinia.view.vr.menu.zonaMundo(id), id);
      if (!en) return false;
      await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
      await gatillo(); return true;
    };
    // the whole way in: wrist towards you, ray on «Menú», trigger, wrist down again
    const abrirMenu = async () => {
      await ctl(() => globalThis.__mirarMuneca());
      await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 4000); await a.waitForTimeout(300);
      const en = await ctl(() => globalThis.__numinia.view.vr.reloj.botonMundo("menu"));
      await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
      await gatillo();
      const ok = await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 3000);
      await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(100);
      return ok;
    };
    // the swiftshader frame loop is slow when the machine is busy: a press that did not take is tried again (up to 3 times) before the check says no
    const pulsarHasta = async (id, fn, arg) => { for (let i = 0; i < 3; i++) { if (!(await pulsarZona(id))) return false; if (await esperar(fn, arg, 2500)) return true; } return false; };
    // the page is up: the world has loaded and «Entrar en VR» is active (MIS-200, t_9687b5fc: it says so in text, not «Preparando…»)
    const botonVR = () => ({ texto: document.getElementById("vr").textContent, ariaDisabled: document.getElementById("vr").getAttribute("aria-disabled") });
    const s = { a, b, r, errors, paso, ctl, esperar, boton, gatillo, lienzo, pulsarZona, abrirMenu, pulsarHasta, CANVAS, nombreB: "" };
    await Promise.all([a.goto(BASE), b ? b.goto(BASE0) : null]);
    paso("la página arranca", await esperar(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, 30000));
    const activoTrasCargar = await esperar(() => { const v = document.getElementById("vr"); return v.textContent === "Entrar en VR" && v.getAttribute("aria-disabled") === "false"; }, null, 15000);
    paso("«Entrar en VR» activo tras cargar (no «Preparando…»)", activoTrasCargar, { boton: await ctl(botonVR) });
    if (b) {
      await b.waitForFunction(() => globalThis.__numinia?.probe.done && !!globalThis.__numinia.session.who, null, { timeout: 30000 });
      s.nombreB = await b.evaluate(() => globalThis.__numinia.session.who.nombre);
      // A sees B in its own map before entering VR: this keeps the first rows of «Lo cercano» deterministic (since J13c the map's data also follows the world inside VR; the leg menu-vr-cerca checks that)
      paso("la página A ve a B en su mapa antes de entrar en VR", await esperar(() => globalThis.__numinia.mapa.marcadores().some((m) => m.tipo === "persona"), null, 10000));
    }
    // enter VR and wait for both controllers, the wrist down (no watch, no menu yet); `entre` runs right after the session starts (the first-time notice)
    s.entrarVR = async (entre) => {
      await ctl(() => document.getElementById("vr").click());
      paso("entra en VR", await esperar(() => globalThis.__numinia.view.vr.active, null, 15000));
      if (entre) await entre();
      // the headset's pose and both controllers exist once the session runs (before, `position` is null: the leg must not move them yet)
      paso("los dos mandos están (y la cabeza tiene pose)", await esperar(() => !!globalThis.__iwer.position && !!globalThis.__iwer.controllers.left && !!globalThis.__iwer.controllers.right && globalThis.__numinia.view.manos.estado().izq?.tipo === "mando" && globalThis.__numinia.view.manos.estado().der?.tipo === "mando", null, 20000));
      await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(600);
    };
    // with the menu open and page B in the world: «Gente» → «Ir a su lado» through the panel's own press (no ray: the ray is tested in menu-vr), so A
    // is within hearing and listing range of B (the spawn points may be apart); then the menu is opened again with the watch
    s.irJuntoAB = async () => {
      const entB = await b.evaluate(() => globalThis.__numinia.session.entity);
      await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(10 + 1));
      paso("«Gente» tiene el botón «Ir a su lado»", await esperar(() => globalThis.__numinia.view.vr.menu.estado().botones >= 1, null, 5000));
      await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(100));
      paso("junto a la otra persona", await esperar(([q]) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); return !!o && Math.hypot(y.x - o.x, y.z - o.z) <= 3.5; }, [entB], 10000));
      paso("se vuelve a abrir el menú", (await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000)) && await abrirMenu());
    };
    await cuerpo(s);
    r.ok = errors.length === 0;
  } catch (e) {
    r.error = String(e).split("\n")[0].slice(0, 400);
  } finally {
    r.errors = errors;
    await browser.close();
  }
  console.log(JSON.stringify(r, null, 1));
  console.log(r.ok ? `E2E ${etiqueta} OK` : `E2E ${etiqueta} FALLA`);
  process.exit(r.ok ? 0 : 1);
}
