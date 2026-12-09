// e2e leg: a REMOTE board for ONE player (dardos.json `remoto: true`, no `duelo`) is playable from your real wall (AR).
// Like a person: the page offers the chip «Dardos: jugar en <diana>» → its lobby → «En tu pared (AR)» → the trigger hangs the board →
// then, on a headset, the darts are thrown WITH THE ARM: the trigger takes a dart from the table beside you into your hand
// (drawn there), and letting go mid-swing throws it on a gravity arc. A release with a still hand is not a throw: the dart
// falls and goes back to the table. Four swung throws: three darts make a turn; the fourth must start a NEW turn from the wall
// (before the fix the wall never sat at a board without `duelo`: the duel layer gated every throw and no dart left the hand).
// It brings its own world (one board «diana-ar», 14 m from where people appear, so the chip is offered) on its own ports, and
// IWER plays a Quest 3 with a wall 2.4 m ahead. Env: E2E_SERVER_PORT / E2E_VITE_PORT (default 8841 / 5441), SHOTS (a folder:
// «dardos-ar-solo.png»). Exit 0 = right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const MS = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright"; // the installed headless shell may be any revision
const hallar = () => { try { return readdirSync(MS).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse().map((d) => join(MS, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find(existsSync); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? hallar() ?? "";
const SHOTS = process.env.SHOTS ?? "";
const SITIO = "diana-ar";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8841), VP = Number(process.env.E2E_VITE_PORT ?? 5441);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= MS;
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(join(REPO, "node_modules/iwer/build/iwer.min.js"), "utf8");

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-ar-solo-"));
const entorno = join(tmp, "entorno");
mkdirSync(entorno);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 0, z: 0, radio: 3 } }, null, 2));
writeFileSync(join(entorno, "dardos.json"), JSON.stringify({ schema: "numinia-engine/dardos@1", sitios: [{ id: SITIO, nombre: "Diana AR", x: 0, y: 0, z: -14, radio: 4.5, rumbo: 0, remoto: true }] }, null, 2));
const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); return p; };
for (const port of [SP, VP]) if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) { console.error(`port ${port} is in use: set E2E_SERVER_PORT / E2E_VITE_PORT`); process.exit(2); }
arrancar("nice", ["-n", "10", "node", "packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" }, "server");
arrancar("nice", ["-n", "10", "npx", "vite", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/status`).catch(() => null); if (r.ok && s) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], res = {};
const esperar = (p, fn, arg, ms) => p.waitForFunction(fn, arg, { timeout: ms });
const gatillo = (p, ms) => p.evaluate((ms) => new Promise((ok) => { const c = globalThis.__iwer.controllers.right; c.updateButtonValue("trigger", 1); setTimeout(() => { c.updateButtonValue("trigger", 0); setTimeout(ok, 200); }, ms); }), ms);
// one arm throw: take the dart, a short backswing toward the face, a quick straight swing at the board (~4.5 m/s), let go at its end
const lanzarBrazo = (p) => p.evaluate(() => new Promise((ok) => {
  const c = globalThis.__iwer.controllers.right, A = { x: 0.15, y: 1.45, z: -0.25 }, B = { x: 0.15, y: 1.5, z: -0.02 }, F = { x: 0.13, y: 1.53, z: -1.1 };
  // `suelta` fires once at that share of the move (a real throw lets go mid-swing, the hand keeps going)
  const mover = (de, a, ms, fin, suelta, alSoltar) => { const t0 = performance.now(); let hecho = false; const paso = () => { const s = Math.min(1, (performance.now() - t0) / ms); c.position.set(de.x + (a.x - de.x) * s, de.y + (a.y - de.y) * s, de.z + (a.z - de.z) * s); if (suelta !== undefined && !hecho && s >= suelta) { hecho = true; alSoltar(); } if (s >= 1) fin(); else requestAnimationFrame(paso); }; requestAnimationFrame(paso); };
  c.position.set(A.x, A.y, A.z); c.quaternion.set(0, 0, 0, 1);
  setTimeout(() => { c.updateButtonValue("trigger", 1);
    setTimeout(() => mover(A, B, 220, () => setTimeout(() => mover(B, F, 260, () => setTimeout(ok, 200), 0.7, () => c.updateButtonValue("trigger", 0)), 60)), 250);
  }, 120);
}));
// the hand goes down to the dart lying on the floor and closes on it (then lets go where it is: back up with lanzarBrazo)
const recoger = (p) => p.evaluate(async () => {
  const s = globalThis.__numinia.dardosHud.ar()?.suelo?.[0]; if (!s) return null;
  const c = globalThis.__iwer.controllers.right, m = globalThis.__numinia.dardosHud.ar().manos.right; // the AR space is offset from the emulator's
  c.position.set(c.position.x + s.x - m.x, c.position.y + s.y + 0.02 - m.y, c.position.z + s.z + 0.03 - m.z);
  await new Promise((r) => setTimeout(r, 200)); c.updateButtonValue("trigger", 1); await new Promise((r) => setTimeout(r, 250));
  const e = globalThis.__numinia.dardosHud.ar(); return { enMano: e.enMano, suelo: e.suelo.length, enMesa: e.enMesa, dardo: s, mano: { x: c.position.x, y: c.position.y, z: c.position.z } };
});
// the start guide's table step: BOTH controllers close on the table's near rim, carry it 10 cm to the right and let go there
// (each controller is placed in the AR space through its own offset, like `recoger`; the grip AND the point a hand's width ahead
// of it both sit on the rim, so the trigger holds the table and never takes a dart)
const llevarMesa = (p) => p.evaluate(async () => {
  const e = globalThis.__numinia.dardosHud.ar(), t = e.mesaPos; if (!t) return null;
  const d = globalThis.__iwer, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const desde = { l: d.controllers.left.position.clone(), r: d.controllers.right.position.clone() };
  const poner = (lado, dx, mover = 0) => { const c = d.controllers[lado], m = globalThis.__numinia.dardosHud.ar().manos[lado];
    c.quaternion.set(0, 0, 0, 1); c.position.set(c.position.x + t.x + dx + mover - m.x, c.position.y + t.y + 0.02 - m.y, c.position.z + t.z + 0.2 - m.z); };
  poner("left", -0.1); poner("right", 0.1); await espera(250);
  d.controllers.left.updateButtonValue("trigger", 1); d.controllers.right.updateButtonValue("trigger", 1); await espera(250);
  const cogida = globalThis.__numinia.dardosHud.ar().llevando;
  for (let i = 1; i <= 10; i++) { for (const l of ["left", "right"]) d.controllers[l].position.x += 0.01; await espera(40); }
  d.controllers.left.updateButtonValue("trigger", 0); d.controllers.right.updateButtonValue("trigger", 0); await espera(300);
  // both hands back where they were, moved with the table (so the right one is as near the table as before, off its rim)
  d.controllers.left.position.set(desde.l.x + 0.1, desde.l.y, desde.l.z); d.controllers.right.position.set(desde.r.x + 0.1, desde.r.y, desde.r.z);
  await espera(250);
  const f = globalThis.__numinia.dardosHud.ar(); return { cogida, antes: t, despues: f.mesaPos, llevando: f.llevando, pasoGuia: f.pasoGuia, enMano: f.enMano };
});
// moving the board on its wall: the right controller closes on the board's face, goes 20 cm down and 10 cm left, lets go
// (01-12: «no te deja bajarlo… que la puedas mover con las manos como la mesa»); no dart is taken on the way
const moverDiana = (p) => p.evaluate(async () => {
  const e = globalThis.__numinia.dardosHud.ar(), t = e.dianaPos; if (!t) return null;
  const c = globalThis.__iwer.controllers.right, espera = (ms) => new Promise((r) => setTimeout(r, ms)), desde = c.position.clone();
  const m = e.manos.right; c.quaternion.set(0, 0, 0, 1); c.position.set(c.position.x + t.x - m.x, c.position.y + t.y - m.y, c.position.z + t.z + 0.05 - m.z);
  await espera(250); c.updateButtonValue("trigger", 1); await espera(250);
  const cogida = globalThis.__numinia.dardosHud.ar().moviendoDiana;
  for (let i = 1; i <= 10; i++) { c.position.y -= 0.02; c.position.x -= 0.01; c.position.z += 0.01; await espera(40); } // the push away from the wall is dropped
  c.updateButtonValue("trigger", 0); await espera(300);
  c.position.copy(desde); await espera(250);
  const f = globalThis.__numinia.dardosHud.ar(); return { cogida, antes: t, despues: f.dianaPos, moviendo: f.moviendoDiana, enMano: f.enMano, enMesa: f.enMesa, pasoGuia: f.pasoGuia };
});
/** What the headset draws now, turned by yaw/pitch (radians), saved as SHOTS/<nombre>.png (the room's clear pixels in grey). */
const foto = async (p, yaw, pitch, nombre) => {
  if (!SHOTS) return;
  const png = await p.evaluate(async ([yaw, pitch]) => {
    const d = globalThis.__iwer, q0 = d.quaternion.clone?.() ?? null;
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    d.quaternion.set(sp * cy, sy * cp, -sp * sy, cy * cp);
    await new Promise((r) => setTimeout(r, 500));
    const { gl, fb, w, h } = globalThis.__ar, px = new Uint8Array(w * h * 4), antes = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, antes);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d"), im = x.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] === 0) { im.data[i] = 120; im.data[i + 1] = 130; im.data[i + 2] = 140; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0);
    if (q0) d.quaternion.copy(q0); else d.quaternion.set(0, 0, 0, 1);
    return cv.toDataURL("image/png");
  }, [yaw, pitch]);
  writeFileSync(`${SHOTS}/${nombre}.png`, Buffer.from(png.split(",")[1], "base64"));
};
const marcador = (p) => p.evaluate(() => { const e = globalThis.__numinia.dardos.estado(); const a = globalThis.__numinia.dardosHud.ar?.(); return { dardos: e.marcador.dardos, tirada: e.dardos, ultimo: e.ultimo && { numero: e.ultimo.numero, texto: e.ultimo.texto }, tirando: globalThis.__numinia.dardos.tirando(), aviso: e.aviso, lanzados: a?.lanzados, clavados: a?.clavados, visor: a?.visor, mesa: a?.mesa, enMesa: a?.enMesa, suelo: a?.suelo?.length, marcado: a?.marcado, enMano: a?.enMano, caidos: a?.caidos, guia: a?.guia, pasoGuia: a?.pasoGuia, seguidosCaidos: a?.seguidosCaidos, resultado: document.querySelector("#dardos-hud .resultado")?.textContent ?? "" }; });

try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript(IWER + `;
    class Pared { constructor(d) { this.d = d; this.environmentCanvas = document.createElement("canvas"); } render() {}
      computeHitTestResults() { return [new Float32Array([1,0,0,0, 0,0,1,0, 0,-1,0,0, 0,1.5,-2.4,1])]; } }
    // IWER's base layer has a null framebuffer (the default one, which a screenshot never shows while presenting); three needs a real
    // object to bind: give it a colour and a depth attachment of the canvas' size, so what the session draws can be read back.
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() {
      if (this.__fb) return this.__fb;
      const gl = this.context, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, fb = (this.__fb = gl.createFramebuffer());
      const tex = gl.createTexture(), dep = gl.createRenderbuffer(), antes = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.bindRenderbuffer(gl.RENDERBUFFER, dep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, dep);
      gl.bindFramebuffer(gl.FRAMEBUFFER, antes);
      globalThis.__ar = { gl, fb, w, h };
      return fb;
    } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); dev.installSEM(Pared); globalThis.__iwer = dev;`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if ((m.type() === "error" || /dardos/.test(m.text())) && errors.length < 8) errors.push("console: " + m.text().slice(0, 200)); });
  await p.goto(BASE);
  await esperar(p, () => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, 40000);
  const chip = `#dardos-unirse button[data-sitio="${SITIO}"]`;
  await esperar(p, (sel) => globalThis.__numinia.dardosHud && !document.getElementById("dardos-unirse").hidden && document.querySelector(sel), chip, 45000)
    .catch(async (e) => { res.fallo = await p.evaluate(() => ({ hud: !!globalThis.__numinia.dardosHud, ar: globalThis.__numinia.view.ar.state, yo: globalThis.__numinia.session.selfPosition?.(1), chips: document.getElementById("dardos-unirse")?.outerHTML.slice(0, 300) ?? null })); throw e; });
  res.chip = await p.evaluate((sel) => document.querySelector(sel).textContent, chip);
  await p.evaluate((sel) => document.querySelector(sel).click(), chip);
  await esperar(p, () => !document.getElementById("dardos-hud").hidden && !document.querySelector("#dardos-hud button.ar").hidden, null, 8000);
  await p.evaluate(() => document.querySelector("#dardos-hud button.ar").click());
  await esperar(p, () => globalThis.__numinia.view.ar.jugando, null, 20000);
  await p.waitForTimeout(600);
  res.bienvenida = await marcador(p); // the welcome sign and the see-through board on the wall, before anything is hung
  await foto(p, 0, 0, "dardos-ar-bienvenida");
  await p.evaluate(() => { const c = globalThis.__iwer.controllers.right; c.position.set(0.02, 1.52, -0.35); c.quaternion.set(0, 0, 0, 1); });
  await gatillo(p, 150); // hangs the board → joins the board «desde pared»
  await esperar(p, () => globalThis.__numinia.dardosHud.ar()?.fase === "colocada", null, 8000);
  await esperar(p, () => globalThis.__numinia.dardos.tirando(), null, 8000).catch(() => {});
  res.trasColgar = await marcador(p);
  await p.waitForTimeout(500); await foto(p, -0.15, -0.5, "dardos-ar-mesa"); // the table in front of you, step 2 over it
  res.mesa = await llevarMesa(p); // step 2 of the guide: carry the table with both hands
  res.diana = await moverDiana(p); // the board moved down and left on its wall, by hand
  // a release with a still hand: not a throw, the dart falls (and goes back to the table)
  await p.evaluate(() => { globalThis.__iwer.controllers.right.updateButtonValue("trigger", 1); });
  await p.waitForTimeout(300);
  res.enLaMano = await marcador(p);
  if (SHOTS) { // what the headset draws, looking down a little to the right: the table in front of you and the dart in your hand
    const png = await p.evaluate(async () => {
      const d = globalThis.__iwer, q0 = d.quaternion.clone?.() ?? null;
      const yaw = -0.2, pitch = -0.55, cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
      d.quaternion.set(sp * cy, sy * cp, -sp * sy, cy * cp);
      await new Promise((r) => setTimeout(r, 500));
      const { gl, fb, w, h } = globalThis.__ar, px = new Uint8Array(w * h * 4), antes = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, antes);
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d"), im = x.createImageData(w, h);
      for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] === 0) { im.data[i] = 120; im.data[i + 1] = 130; im.data[i + 2] = 140; im.data[i + 3] = 255; } // the «room»
      x.putImageData(im, 0, 0);
      if (q0) d.quaternion.copy(q0); else d.quaternion.set(0, 0, 0, 1);
      return cv.toDataURL("image/png");
    });
    writeFileSync(`${SHOTS}/dardos-ar-mano.png`, Buffer.from(png.split(",")[1], "base64"));
  }
  await p.evaluate(() => { globalThis.__iwer.controllers.right.updateButtonValue("trigger", 0); });
  await p.waitForTimeout(400);
  await p.waitForTimeout(1500);
  res.caido = await marcador(p); // it lies on the floor (2 left on the table)
  // pick it up FROM THE FLOOR: the hand goes down to it and closes
  res.delSuelo = await recoger(p);
  await p.evaluate(() => globalThis.__iwer.controllers.right.updateButtonValue("trigger", 0));
  await p.waitForTimeout(1500); // dropped again, with a still hand
  // the reset button (here the HTML one: the same as the round button on the table): all three back on the table
  await p.evaluate(() => document.querySelector("#dardos-hud .reiniciar")?.click());
  await p.waitForTimeout(200);
  res.reiniciado = await marcador(p);
  res.tiros = [];
  for (let i = 0; i < 4; i++) {
    let m = null;
    for (let intento = 0; intento < 3; intento++) { // a loaded CI box can drop the swing's frames: a «too soft» release falls, swing again
      const antes = (await marcador(p)).lanzados;
      await lanzarBrazo(p);
      await p.waitForTimeout(1200);
      m = await marcador(p);
      if (m.lanzados > antes) break;
      res.reintentos = (res.reintentos ?? 0) + 1;
      await p.waitForTimeout(1200); await recoger(p); // the fallen dart stays on the floor: pick it up
      await p.evaluate(() => globalThis.__iwer.controllers.right.updateButtonValue("trigger", 0)); await p.waitForTimeout(1200);
    }
    res.tiros.push(m);
    if (i === 2) { // the three are gone: they come back only with the reset button (28-11), not on their own
      await p.waitForTimeout(1600); res.sinDardos = (await marcador(p)).enMesa;
      await p.evaluate(() => document.querySelector("#dardos-hud .reiniciar")?.click()); await p.waitForTimeout(300);
      res.confeti = await p.evaluate(() => globalThis.__numinia.dardosHud.ar()?.confeti); } // the guide over: confetti from the sky
  }
  if (SHOTS) {
    const png = await p.screenshot();
    writeFileSync(`${SHOTS}/dardos-ar-solo.png`, png);
  }
  res.guiaRecordada = await p.evaluate(() => localStorage.getItem("numinia.dardos.guia")); // finished: not shown again
  await p.evaluate(() => globalThis.__numinia.view.ar.exit());
  await ctx.close();
} catch (e) { errors.push("ar: " + String(e?.message ?? e).slice(0, 300)); }
await browser.close();
for (const { p } of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } } // our own process groups only
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* left in TMPDIR */ }

const [, , t3, t4] = res.tiros ?? [];
// four darts thrown and stuck; the third closed the turn; the fourth is the first dart of a NEW turn, asked from the wall
const brazo = res.enLaMano?.visor === true && res.enLaMano?.mesa === true && res.enLaMano?.enMano === "right" && res.caido?.caidos === 1 && res.caido?.lanzados === 0
  && res.caido?.enMesa === 2 && res.delSuelo?.enMano === "right" && res.delSuelo?.suelo === 0 && res.reiniciado?.enMesa === 3 && res.reiniciado?.enMano === null && res.sinDardos === 0;
// the start guide (dardos-guia.ts): welcome before the board hangs; hung → step 2 (the table); carried → step 3 (take a dart);
// a dart taken → step 4 (throw); the reset button before throwing does not skip a step; three darts thrown → step 6; the button → done
// (01-12: step 2 = carry the table with both hands; once done the browser remembers it: only the first time)
const mesaMovida = res.mesa?.cogida === true && res.mesa?.llevando === false && res.mesa?.pasoGuia === 2 && res.mesa?.enMano === null
  && Math.abs((res.mesa?.despues?.x ?? 0) - (res.mesa?.antes?.x ?? 0)) > 0.05;
const d0 = res.diana?.antes, d1 = res.diana?.despues;
const dianaMovida = res.diana?.cogida === true && res.diana?.moviendo === false && res.diana?.enMano === null && res.diana?.enMesa === 3 && res.diana?.pasoGuia === 2
  && !!d0 && !!d1 && Math.abs(d1.y - d0.y + 0.2) < 0.03 && Math.abs(d1.x - d0.x + 0.1) < 0.03 && Math.abs(d1.z - d0.z) < 0.01; // flat on the wall: z unchanged
const guia = res.bienvenida?.guia === true && res.bienvenida?.pasoGuia === 0 && res.trasColgar?.guia === true && res.trasColgar?.pasoGuia === 1 && mesaMovida
  && res.reiniciado?.guia === true && res.reiniciado?.pasoGuia === 3 && res.reiniciado?.seguidosCaidos === 2 && res.tiros?.[0]?.pasoGuia === 4 && t3?.pasoGuia === 5 && t4?.pasoGuia === 6
  && res.guiaRecordada === "vista" && res.confeti === true;
const ok = brazo && guia && dianaMovida && res.trasColgar?.tirando === true && t4?.lanzados === 4 && t3?.tirando === false && t3?.tirada === 3 && t4?.tirada === 1 && t4?.tirando === true && !!t4?.ultimo && errors.length === 0;
console.log(JSON.stringify({ ...res, errors }, null, 1));
console.log(ok ? "E2E DIANA AR SOLO OK" : "E2E DIANA AR SOLO FALLA");
process.exit(ok ? 0 : 1);
