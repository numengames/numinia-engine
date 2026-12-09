// e2e leg: the wrist watch and menu also open in AR, and are the one place to go between AR, VR and the flat page (2026-12-01).
// IWER plays a Quest 3 in immersive-ar: turning the left wrist shows the watch; the right ray on «Menú» + trigger opens the SAME menu panel as in
// VR, whose header says «Salir de AR» and «Ir a VR»; that press does NOT place the plaza (it is the menu's); «Ir a VR» ends AR and starts VR
// in the same press, and there the header says «Salir de VR» and «Ir a AR» (which goes back); «Salir de AR» returns to the flat page;
// `view.xr.cambiar(...)` does the same without any gesture. Not a Quest: IWER only. It brings its own world on its own ports
// (E2E_SERVER_PORT / E2E_VITE_PORT, default 8851 / 5451). Env: SHOTS=<dir> writes the menu's canvas in AR (ar-menu.png). Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const MS = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const hallar = () => { try { return readdirSync(MS).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse().map((d) => join(MS, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find(existsSync); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? hallar() ?? "";
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8851), VP = Number(process.env.E2E_VITE_PORT ?? 5451);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= MS;
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-menu-ar-"));
const entorno = join(tmp, "entorno");
mkdirSync(entorno);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 3 } }, null, 2));
const procs = [];
const arrancar = (cmd, args, env) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); p.stdout.on("data", () => {}); p.stderr.on("data", () => {}); procs.push(p); };
for (const port of [SP, VP]) if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) { console.error(`port ${port} is in use: set E2E_SERVER_PORT / E2E_VITE_PORT`); process.exit(2); }
arrancar("nice", ["-n", "10", "node", "packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" });
arrancar("nice", ["-n", "10", "npx", "vite", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/status`).catch(() => null); if (r.ok && s) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const errors = [], pasos = [];
let fallo = null;
const INIT = IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    const giro = (a, b) => { const d = a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; let x = a[1]*b[2]-a[2]*b[1], y = a[2]*b[0]-a[0]*b[2], z = a[0]*b[1]-a[1]*b[0], w = 1 + d;
      if (w < 1e-6) { x = 0; y = 0; z = 1; w = 0; } const n = Math.hypot(x, y, z, w); return [x/n, y/n, z/n, w/n]; };
    // look at the left wrist like at a watch (same pose as menu-vr.mjs)
    globalThis.__mirarMuneca = () => {
      const d = globalThis.__iwer, h = d.position, p = -40 * Math.PI / 180;
      d.quaternion.set(Math.sin(p / 2), 0, 0, Math.cos(p / 2));
      const g = [0, Math.sin(p), -Math.cos(p)], L = 0.42, c = d.controllers.left;
      c.position.set(h.x + g[0] * L, h.y + g[1] * L, h.z + g[2] * L);
      const q = giro([-1, 0, 0], [-g[0], -g[1], -g[2]]); c.quaternion.set(q[0], q[1], q[2], q[3]);
      const r = d.controllers.right; r.position.set(h.x + 0.15, h.y - 0.12, h.z - 0.12);
    };
    globalThis.__bajarMuneca = () => { const d = globalThis.__iwer, h = d.position; d.quaternion.set(0, 0, 0, 1);
      const c = d.controllers.left; c.position.set(h.x - 0.2, h.y - 0.8, h.z - 0.1); c.quaternion.set(0, 0, 0, 1); };
    // aim the right controller at a world point. In VR the controller is local to the rig; in AR the session's space is 'local' (its origin is the head at the start, the scene sits in it): the controller's emulator position minus the head's
    globalThis.__apuntar = (w) => {
      const vr = globalThis.__numinia.view.vr, h = globalThis.__iwer.position, r = vr.active ? vr.rig.position : { x: -h.x, y: -h.y, z: -h.z }, c = globalThis.__iwer.controllers.right, p = c.position;
      const dx = w.x - (r.x + p.x), dy = w.y - (r.y + p.y), dz = w.z - (r.z + p.z);
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
      c.quaternion.set(cy * sx, sy * cx, -sy * sx, cy * cx);
    };`;
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const paso = (nombre, ok, datos = {}) => { pasos.push({ paso: nombre, ok, ...datos }); if (!ok) throw new Error(`${nombre}: ${JSON.stringify(datos)}`); };

// Each scenario is its own page: IWER gives a SECOND immersive session in the same page no wrist (before this change too: VR → VR loses the
// controllers' poses in the emulator), so what happens AFTER a switch is checked on the session's state, and the next session on a fresh page.
async function escenario(nombre, fn) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(INIT);
  const a = await ctx.newPage();
  a.on("pageerror", (e) => errors.push(`${nombre}: ${String(e)}`));
  a.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|alchemiststower\.numinia\.com/.test(m.text())) errors.push(`${nombre} console: ` + m.text().slice(0, 200)); });
  const ctl = (code, arg) => a.evaluate(code, arg);
  const esperar = (f, arg, ms = 8000) => a.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
  const boton = (b, n, v) => a.evaluate(([b, n, v]) => globalThis.__iwer.controllers[b].updateButtonValue(n, v), [b, n, v]);
  const gatillo = async (ms = 80) => { await boton("right", "trigger", 1); await a.waitForTimeout(ms); await boton("right", "trigger", 0); await a.waitForTimeout(250); };
  let ultimoSondeo = null;
  const estado = async () => ({ ...(await ctl(() => { const v = globalThis.__numinia.view; return { ar: v.ar.state, vr: v.vr.state, menu: v.vr.menu.abierto, reloj: v.vr.reloj.visible, pendiente: v.xr.pendiente }; })), ultimoSondeo });
  const mirarReloj = async () => { await ctl(() => globalThis.__mirarMuneca()); const ok = await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 5000); await a.waitForTimeout(300); return ok; };
  const abrirMenu = async () => {
    if (!(await mirarReloj())) return false;
    const en = await ctl(() => globalThis.__numinia.view.vr.reloj.botonMundo("menu"));
    await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
    await gatillo();
    const ok = await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 3000);
    await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(300);
    return ok;
  };
  const pulsarZona = async (id) => {
    const en = await ctl((id) => globalThis.__numinia.view.vr.menu.zonaMundo(id), id);
    if (!en) return false;
    await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
    ultimoSondeo = { id, en, sondeo: await ctl(() => globalThis.__numinia.view.manos.sondeo("der")) };
    await gatillo(); return true;
  };
  const lienzo = async (n) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); const u = await ctl(() => globalThis.__numinia.view.vr.menu.lienzo.toDataURL("image/png")); writeFileSync(`${SHOTS}/${n}.png`, Buffer.from(u.split(",")[1], "base64")); };
  const cargar = async () => {
    await a.goto(BASE);
    paso(`${nombre}: page starts`, await esperar(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, 40000));
    paso(`${nombre}: «Entrar en AR» is offered`, await esperar(() => { const b = document.getElementById("ar"); return b && !b.hidden && b.textContent === "Entrar en AR" && b.getAttribute("aria-disabled") === "false"; }, null, 20000));
  };
  const enAR = async () => {
    // the page's button may open the darts chooser when the world links a board (it does by default): the miniature is entered directly, as the chooser's own button does
    await ctl(() => { void globalThis.__numinia.view.ar.enter(); });
    paso(`${nombre}: enters AR`, await esperar(() => globalThis.__numinia.view.ar.state !== "off", null, 20000), await estado());
    paso(`${nombre}: it is a headset's session (hands tracked)`, await esperar(() => globalThis.__numinia.view.ar.visor === true, null, 10000));
    await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(500);
  };
  const enVR = async () => {
    await ctl(() => { void globalThis.__numinia.view.vr.enter(); });
    paso(`${nombre}: enters VR`, await esperar(() => globalThis.__numinia.view.vr.active, null, 20000));
    await esperar(() => globalThis.__numinia.view.vr.estadoPaneles().extras === true, null, 20000);
    await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(500);
  };
  try { await fn({ a, ctl, esperar, estado, mirarReloj, abrirMenu, pulsarZona, lienzo, cargar, enAR, enVR, gatillo, boton, p: (n, ok, d) => paso(`${nombre}: ${n}`, ok, d) }); }
  finally { await ctx.close(); }
}

try {
  // 1. AR: the watch, the menu, «Ir a VR»
  await escenario("AR→VR", async ({ ctl, esperar, a, estado, mirarReloj, cargar, enAR, gatillo, abrirMenu, pulsarZona, lienzo, p }) => {
    await cargar(); await enAR();
    p("wrist down: no watch", (await estado()).reloj === false);
    p("turning the left wrist shows the watch in AR", await mirarReloj(), await estado());
    p("the watch has Menú", (await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico())).botones.includes("menu"));
    const antes = await estado();
    const en = await ctl(() => globalThis.__numinia.view.vr.reloj.botonMundo("menu"));
    await ctl((w) => globalThis.__apuntar(w), en); await a.waitForTimeout(250);
    await gatillo();
    p("ray + trigger on «Menú» opens the menu in AR", await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 4000), { ...(await estado()), en });
    const tras = await estado();
    p("that press did not place the plaza (it was the menu's)", tras.ar === antes.ar && tras.ar !== "placed", { antes, tras });
    await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(300);
    const e = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
    p("header in AR: «Salir de AR» and «Ir a VR»", e.modo === "ar" && e.cabecera.join("|") === "Salir de AR|Ir a VR", { modo: e.modo, cabecera: e.cabecera });
    p("the menu has the same eight sections as in VR", e.secciones.map((s) => s.nombre).join("·") === "Tú·Gente·Bolsa·Misiones·Dónde estoy·Construir·Ajustes·Chat", { secciones: e.secciones.map((s) => s.nombre) });
    await a.waitForTimeout(300); await lienzo("ar-menu");
    p("«Ir a VR» can be pressed", await pulsarZona(3));
    p("AR ended and VR started, in the same press", await esperar(() => globalThis.__numinia.view.vr.active && globalThis.__numinia.view.ar.state === "off", null, 20000), await estado());
    p("nothing is left pending", (await estado()).pendiente === null);
    p("the menu closed with the session it was in", (await estado()).menu === false);
  });
  // 2. VR: the menu offers «Ir a AR» and goes there
  await escenario("VR→AR", async ({ ctl, esperar, a, estado, cargar, enVR, abrirMenu, pulsarZona, lienzo, p }) => {
    await cargar(); await enVR();
    p("the menu opens in VR (as before)", await abrirMenu(), await estado());
    const e = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
    p("header in VR: «Salir de VR» and «Ir a AR»", e.modo === "vr" && e.cabecera.join("|") === "Salir de VR|Ir a AR", { modo: e.modo, cabecera: e.cabecera });
    await a.waitForTimeout(300); await lienzo("vr-menu-cambiar");
    p("«Ir a AR» can be pressed", await pulsarZona(3));
    p("VR ended and AR started, in the same press", await esperar(() => globalThis.__numinia.view.ar.state !== "off" && !globalThis.__numinia.view.vr.active, null, 20000), await estado());
    p("nothing is left pending", (await estado()).pendiente === null);
  });
  // 3. AR: «Salir de AR» (the menu's own, two presses) → the flat page
  await escenario("AR→plano", async ({ ctl, esperar, a, estado, cargar, enAR, abrirMenu, pulsarZona, p }) => {
    await cargar(); await enAR();
    p("the menu opens in AR", await abrirMenu(), await estado());
    p("«Salir de AR» can be pressed (first press asks again)", await pulsarZona(2));
    await a.waitForTimeout(300);
    p("still in AR after one press", (await estado()).ar !== "off");
    p("second press leaves to the flat page", (await pulsarZona(2)) && (await esperar(() => globalThis.__numinia.view.ar.state === "off", null, 10000)), await estado());
    p("the watch and the menu are gone with the session", await esperar(() => !globalThis.__numinia.view.vr.reloj.visible && !globalThis.__numinia.view.vr.menu.abierto, null, 3000), await estado());
  });
  // 4. the same changes WITHOUT any gesture (the accessible path): view.xr.cambiar
  await escenario("sin gesto", async ({ ctl, esperar, cargar, p }) => {
    await cargar();
    const r1 = await ctl(() => globalThis.__numinia.view.xr.cambiar("ar"));
    p("view.xr.cambiar('ar') from the flat page", r1.ok === true && (await esperar(() => globalThis.__numinia.view.ar.state !== "off", null, 15000)), { r1 });
    const r2 = await ctl(() => globalThis.__numinia.view.xr.cambiar("vr"));
    p("view.xr.cambiar('vr') from AR", r2.ok === true && (await esperar(() => globalThis.__numinia.view.vr.active && globalThis.__numinia.view.ar.state === "off", null, 15000)), { r2 });
    const r3 = await ctl(() => globalThis.__numinia.view.xr.cambiar("ar"));
    p("view.xr.cambiar('ar') from VR", r3.ok === true && (await esperar(() => globalThis.__numinia.view.ar.state !== "off" && !globalThis.__numinia.view.vr.active, null, 15000)), { r3 });
    const r4 = await ctl(() => globalThis.__numinia.view.xr.cambiar("plano"));
    p("view.xr.cambiar('plano') leaves AR", r4.ok === true && (await esperar(() => globalThis.__numinia.view.ar.state === "off", null, 10000)), { r4 });
  });
} catch (e) { fallo = String(e?.message ?? e).slice(0, 700); }
await browser.close();
for (const p of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } } // our own process groups only
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* left in TMPDIR */ }
const ok = !fallo && errors.length === 0;
console.log(JSON.stringify({ pasos: pasos.map((p) => `${p.ok ? "ok" : "FALLA"} ${p.paso}`), fallo, errors }, null, 1));
console.log(ok ? "E2E MENU AR OK" : "E2E MENU AR FALLA");
process.exit(ok ? 0 : 1);
