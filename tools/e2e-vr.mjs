// e2e for VR (J6): the IWER emulator (Meta, MIT) plays a Quest 3. Checks: no WebXR = no VR button and no errors;
// with VR = button, session starts, left stick moves the avatar, right stick snaps 30 degrees, vignette shows
// while moving, the panel exists, session ends; AND (vr/giro-y-velocidad, motor-vr): after 3 snap turns RIGHT and
// forward, you move to the side the view now faces, and 3 turns LEFT gives the mirror-opposite side — not the
// same direction both times, which was the bug («el mando va loco»: forward after turning used a stale,
// pre-turn camera direction because vr.ts read it before renderer.render() refreshed it each frame; the old
// test here only ever pushed forward at giro=0, so it never caught the snap-turn case). Needs `npm run server`
// + `npm run dev`.
// Usage: taskset -c 0-1 nice -n 19 node tools/e2e-vr.mjs
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
import { resolveChrome } from "./e2e-chrome.mjs";

const PW = process.env.PW_CORE ?? new URL("../node_modules/playwright-core", import.meta.url).pathname; // devDependency, exact version (1.64.1: Firefox 1555)
const CHROME = resolveChrome();
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const IWER = readFileSync(new URL("../node_modules/iwer/build/iwer.min.js", import.meta.url), "utf8");
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const results = {};
const shown = () => getComputedStyle(document.getElementById("vr")).display !== "none";

// 1) a device without WebXR: the page works and offers no VR
{
  const p = await (await browser.newContext({ viewport: { width: 480, height: 300 } })).newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.session.entity >= 0, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  results.noXrButtonHidden = !(await p.evaluate(shown));
  await p.close();
}

// 2) emulated Quest 3
{
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
  await ctx.addInitScript(IWER + `;
    Object.defineProperty(IWER.XRWebGLLayer.prototype, 'framebuffer', { get() { return this.__fb ??= this.context.createFramebuffer(); } });
    const dev = new IWER.XRDevice(IWER.metaQuest3); dev.installRuntime({ forceInstall: true }); globalThis.__iwer = dev;
    // The emulator's getOffsetReferenceSpace (iwer 2.7.0) hands the XRRigidTransform itself to a constructor that wants its 4x4 matrix:
    // the new space's offset is all NaN and a pose in it silently equals the base pose (measured: eye y 1.6 in the base space and in
    // a -0.10 m space alike). A real browser follows the WebXR spec, which is what vr.ts relies on for «Altura del suelo en VR».
    // Until the emulator is fixed, give it the matrix; once it returns a finite offset by itself this changes nothing.
    {
      const proto = globalThis.XRReferenceSpace.prototype, original = proto.getOffsetReferenceSpace;
      const offsetOf = (s) => { const k = Object.getOwnPropertySymbols(s).find((x) => x.description === "@iwer/xr-space"); return k ? s[k].offsetMatrix : null; };
      proto.getOffsetReferenceSpace = function (t) { const s = original.call(this, t); const m = offsetOf(s); return m && Number.isNaN(m[0]) && t?.matrix ? original.call(this, t.matrix) : s; };
    }`);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.session.entity >= 0, null, { timeout: 30000 });
  await p.waitForFunction(shown, null, { timeout: 5000 }).catch(() => {});
  results.vrButtonShown = await p.evaluate(shown);
  if (results.vrButtonShown) {
    const pos = () => p.evaluate(() => { const s = globalThis.__numinia.session.selfPosition(0); return [s.x, s.z]; });
    const drift = async (ms) => { const a = await pos(); await p.waitForTimeout(ms); const b = await pos(); return Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 100) / 100; };
    // motor-vr t_ab71cff0 (measured on Pablo's Quest, 17-10 17:48 UTC): with the controllers asleep and hands tracked,
    // vr.axes() was [0,0] yet the avatar ran at 7.9 m/s in ONE fixed world direction whatever he looked at, until the
    // world's edge. A flat-page input left held when the headset took over (a finger on the touch stick whose
    // pointerup never arrives, a stale Gamepad-API pad) kept driving the avatar: VR only overrode it while its own
    // stick was off zero. Plant both before entering: a touch held at the stick's edge and a pad stuck forward.
    await p.evaluate(() => {
      const t = { pointerId: 77, pointerType: "touch", bubbles: true, clientX: 120, clientY: 150 };
      document.body.dispatchEvent(new PointerEvent("pointerdown", t));
      document.body.dispatchEvent(new PointerEvent("pointermove", { ...t, clientX: 120, clientY: 240 })); // dragged to the edge: run
      const pad = { id: "stale pad", index: 0, connected: true, mapping: "standard", axes: [0, -1, 0, 0], buttons: [], timestamp: 0 };
      navigator.getGamepads = () => [pad];
      dispatchEvent(new Event("gamepadconnected"));
    });
    // V7b: «Ajuste de altura sentado en VR» reached by keyboard alone (O opens the settings, the labelled slider takes ← →), and the page says it.
    {
      const fila = `#ajustes-grupos .ajuste[data-id="controles.alturaSentadoVR"]`;
      await p.waitForFunction((f) => { const d = document.querySelector(f); return !!d && !d.hidden; }, fila, { timeout: 8000 }).catch(() => {});
      await p.keyboard.press("o");
      await p.waitForFunction(() => !document.getElementById("menu-lista")?.hidden && document.activeElement?.id === "ajustes-abrir", null, { timeout: 5000 }).catch(() => {});
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => document.getElementById("ajustes")?.open, null, { timeout: 5000 }).catch(() => {});
      { // the window shows one category at a time: a tab, or a folded section at this narrow width
        const tab = p.locator(`#ajustes nav button[data-cat="controles"]`);
        if (await tab.isVisible()) await tab.click();
        else { const cab = p.locator(`#ajustes .cat-cab[data-cat="controles"]`); if ((await cab.getAttribute("aria-expanded")) !== "true") await cab.click(); }
      }
      const etiqueta = await p.evaluate((f) => { const i = document.querySelector(f + " input"); return i ? { id: i.id, etiqueta: document.querySelector(`label[for="${i.id}"]`)?.textContent ?? "", paso: i.step, min: i.min, max: i.max } : null; }, fila);
      await p.evaluate((f) => document.querySelector(f + " input")?.focus(), fila);
      await p.keyboard.press("ArrowRight");
      await p.waitForFunction(() => globalThis.__numinia.ajustes.get("controles.alturaSentadoVR") === 5, null, { timeout: 5000 }).catch(() => {});
      const mas5 = await p.evaluate(() => globalThis.__numinia.ajustes.get("controles.alturaSentadoVR"));
      const dicho = await p.evaluate(() => [...document.querySelectorAll("#avisos p")].map((x) => x.textContent));
      await p.keyboard.press("ArrowLeft");
      await p.waitForFunction(() => globalThis.__numinia.ajustes.get("controles.alturaSentadoVR") === 0, null, { timeout: 5000 }).catch(() => {});
      const vuelta = await p.evaluate(() => globalThis.__numinia.ajustes.get("controles.alturaSentadoVR"));
      await p.keyboard.press("Escape");
      await p.waitForFunction(() => !document.getElementById("ajustes")?.open, null, { timeout: 5000 }).catch(() => {});
      results.sentadoTeclado = { etiqueta, mas5, vuelta, dicho: dicho.filter((t) => /Seated height|Altura sentado/.test(t)) };
      results.sentadoTecladoOk = !!etiqueta && /seated|sentado/i.test(etiqueta.etiqueta) && etiqueta.paso !== "" && mas5 === 5 && vuelta === 0
        && results.sentadoTeclado.dicho.some((t) => /\+5/.test(t));
    }
    // MIS-200 (t_9687b5fc): «Entrar en VR» says «Preparando…» (aria-disabled) while the world loads; wait for it to be active, as a person would.
    await p.waitForFunction(() => document.getElementById("vr").getAttribute("aria-disabled") !== "true", null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => document.getElementById("vr").click());
    await p.waitForFunction(() => globalThis.__numinia.view.vr.active, null, { timeout: 15000 }).catch(() => {});
    results.entered = await p.evaluate(() => globalThis.__numinia.view.vr.active);
    await p.waitForTimeout(1500);
    // J19: «Altura del suelo en VR» — 10 cm shifts the session's floor: the head (and with it the hands) rises 0.10 m, live; 0 gives it back
    {
      const ojoY = () => p.evaluate(() => { const c = globalThis.__numinia.view.camera; c.updateWorldMatrix(true, false); return c.getWorldPosition(new c.position.constructor()).y; });
      const antes = await ojoY();
      await p.evaluate(() => { globalThis.__numinia.view.vr.alturaPieCm = 10; });
      await p.waitForTimeout(700);
      const con10 = await ojoY();
      await p.evaluate(() => { globalThis.__numinia.view.vr.alturaPieCm = 0; });
      await p.waitForTimeout(700);
      const vuelta = await ojoY();
      results.alturaPie = { antes: Math.round(antes * 1000) / 1000, con10: Math.round(con10 * 1000) / 1000, vuelta: Math.round(vuelta * 1000) / 1000 };
      results.alturaPieOk = Math.abs(con10 - antes - 0.1) < 0.02 && Math.abs(vuelta - antes) < 0.02;
    }
    // V7b: seated mode. The emulated head sits 40 cm lower (a seated person): with the switch on the view rises to a standing avatar's eye height,
    // the ± trim moves it 5 cm a step, and none of it touches the avatar's position (what the server holds). All through the settings, as a person does.
    {
      const ojoY = () => p.evaluate(() => { const c = globalThis.__numinia.view.camera; c.updateWorldMatrix(true, false); return c.getWorldPosition(new c.position.constructor()).y; });
      const sentadoM = () => p.evaluate(() => globalThis.__numinia.view.vr.sentadoM);
      const llega = (m) => p.waitForFunction((x) => Math.abs(globalThis.__numinia.view.vr.sentadoM - x) < 0.005, m, { timeout: 8000 }).catch(() => {});
      const ajuste = (k, v) => p.evaluate(([k, v]) => globalThis.__numinia.ajustes.set(k, v).ok, [k, v]);
      const yo = () => p.evaluate(() => { const s = globalThis.__numinia.session.selfPosition(0); return [s.x, s.y ?? 0, s.z]; });
      await p.evaluate(() => { globalThis.__iwer.position.y = 1.2; }); // eyes at 1.2 m: the lift to 1.6 m is 0.40 m
      await p.waitForTimeout(500);
      const sentadoApagado = await ojoY();
      const yo0 = await yo();
      results.sentadoSet = await ajuste("controles.sentadoVR", true);
      await llega(0.4);
      const encendido = await ojoY(), m1 = await sentadoM();
      await ajuste("controles.alturaSentadoVR", 5); await llega(0.45);
      const mas5 = await ojoY(), m2 = await sentadoM();
      await ajuste("controles.alturaSentadoVR", -10); await llega(0.3);
      const menos10 = await ojoY(), m3 = await sentadoM();
      const yo1 = await yo();
      const dicho = await p.evaluate(() => [...document.querySelectorAll("#avisos p")].map((x) => x.textContent));
      await ajuste("controles.alturaSentadoVR", 0); await ajuste("controles.sentadoVR", false); await llega(0);
      const apagado = await ojoY();
      await p.evaluate(() => { globalThis.__iwer.position.y = 1.6; });
      const r3 = (x) => Math.round(x * 1000) / 1000;
      results.sentado = { apagado: r3(sentadoApagado), encendido: r3(encendido), mas5: r3(mas5), menos10: r3(menos10), vuelta: r3(apagado), lift: [r3(m1), r3(m2), r3(m3)], avatarSinMover: Math.hypot(yo1[0] - yo0[0], yo1[1] - yo0[1], yo1[2] - yo0[2]) < 0.05, dicho: dicho.filter((t) => /Seated|sentado/i.test(t)) };
      results.sentadoOk = results.sentadoSet === true && Math.abs(encendido - sentadoApagado - 0.4) < 0.03 && Math.abs(mas5 - encendido - 0.05) < 0.03
        && Math.abs(menos10 - mas5 + 0.15) < 0.03 && Math.abs(apagado - sentadoApagado) < 0.03 && results.sentado.avatarSinMover
        && results.sentado.dicho.some((t) => /Seated mode on|Modo sentado encendido/.test(t)) && results.sentado.dicho.some((t) => /-10/.test(t));
    }
    results.driftWithStaleFlatInput = await drift(2000); // sticks at rest in the headset: you must stand still
    const p0 = await pos();
    // left stick pushed forward (thumbstick y = -1)
    await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, -1));
    await p.waitForFunction(() => globalThis.__numinia.view.vr.axes().some((v) => v !== 0), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(2500);
    results.vignetteWhileMoving = await p.evaluate(() => globalThis.__numinia.view.vr.vignetteOpacity);
    const p1 = await pos();
    results.moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, 0));
    // right stick: one push = one 30 degree snap; holding it must not spin
    await p.evaluate(() => globalThis.__iwer.controllers.right.updateAxes("thumbstick", 1, 0));
    await p.waitForTimeout(1200);
    results.yawAfterHold = await p.evaluate(() => globalThis.__numinia.view.vr.yawDegrees);
    await p.evaluate(() => globalThis.__iwer.controllers.right.updateAxes("thumbstick", 0, 0));
    await p.waitForTimeout(300);
    await p.evaluate(() => globalThis.__iwer.controllers.right.updateAxes("thumbstick", -1, 0));
    await p.waitForTimeout(600);
    results.yawAfterBack = await p.evaluate(() => globalThis.__numinia.view.vr.yawDegrees);
    await p.evaluate(() => globalThis.__iwer.controllers.right.updateAxes("thumbstick", 0, 0));

    // the sign check: 3 snaps right, then 3 snaps left (back to giro=0), forward each time — the two
    // forward moves must land on opposite sides (not both the same way, and not both straight ahead)
    const forwardAfterTurns = async (steps) => { // steps: array of thumbstick x pushes, +1 = right, -1 = left
      for (const s of steps) {
        // one push = one snap: wait for the snap to land (the page may be running at 2 fps under load: a fixed 220 ms pulse can fall between two frames and be lost), then release
        const yaw0 = await p.evaluate(() => globalThis.__numinia.view.vr.yawDegrees);
        await p.evaluate((x) => globalThis.__iwer.controllers.right.updateAxes("thumbstick", x, 0), s);
        await p.waitForFunction((y) => globalThis.__numinia.view.vr.yawDegrees !== y, yaw0, { timeout: 4000 }).catch(() => {});
        await p.evaluate(() => globalThis.__iwer.controllers.right.updateAxes("thumbstick", 0, 0));
        await p.waitForTimeout(220);
      }
      const before = await pos();
      await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, -1));
      await p.waitForTimeout(1200);
      // the same low frame rate can leave the avatar standing after 1.2 s: keep the stick forward until it has really moved a metre
      await p.waitForFunction(([x, z]) => { const q = globalThis.__numinia.session.selfPosition(0); return Math.hypot(q.x - x, q.z - z) > 1; }, before, { timeout: 4000 }).catch(() => {});
      await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, 0));
      const afterP = await pos();
      (results.walks ??= []).push({ desde: before.map((v) => Math.round(v * 100) / 100), hasta: afterP.map((v) => Math.round(v * 100) / 100) });
      return [afterP[0] - before[0], afterP[1] - before[1]];
    };
    const right3 = await forwardAfterTurns([1, 1, 1]); // 3 snaps right (90°)
    const left6 = await forwardAfterTurns([-1, -1, -1, -1, -1, -1]); // undo + 3 more left (90° the other way)
    results.deltaAfterRight3 = right3.map((v) => Math.round(v * 100) / 100);
    results.deltaAfterLeft3 = left6.map((v) => Math.round(v * 100) / 100);
    // opposite turns must send you to opposite sides: opposite DIRECTIONS (within ~18°), both really moved. The distance is not compared:
    // each walk is a fixed 1.2 s of wall time, and under load the server's 20 Hz inputs make one reach 4.3 m and the other 1.1 m (measured)
    // with the direction unchanged. Direction is what the stale-camera bug got wrong.
    const largo = (v) => Math.hypot(...v);
    results.turnsOpposite = largo(right3) > 0.3 && largo(left6) > 0.3
      && (right3[0] * left6[0] + right3[1] * left6[1]) / (largo(right3) * largo(left6)) < -0.95;

    // controllers put down mid-push (Quest switches to hands): the stick's last value must not stay as intention
    await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, -1));
    await p.waitForTimeout(800);
    await p.evaluate(() => { globalThis.__iwer.primaryInputMode = "hand"; });
    await p.waitForTimeout(600);
    results.axesAfterHands = await p.evaluate(() => globalThis.__numinia.view.vr.axes());
    results.driftAfterHands = await drift(1500);
    // the session hidden (headset off the head, system menu): no frames on a real Quest, so no stale intention either
    await p.evaluate(() => { globalThis.__iwer.primaryInputMode = "controller"; });
    await p.waitForTimeout(400);
    await p.evaluate(() => globalThis.__iwer.updateVisibilityState("hidden"));
    await p.waitForTimeout(600);
    results.driftWhileHidden = await drift(1500);
    await p.evaluate(() => globalThis.__iwer.controllers.left.updateAxes("thumbstick", 0, 0));
    await p.evaluate(() => globalThis.__iwer.updateVisibilityState("visible"));
    await p.waitForTimeout(400);

    // «Salir de VR» (t_ad0fe9c3): point the right controller at the button under the panel and press the trigger
    // twice — the first press only asks («¿Salir? Pulsa otra vez»), the second leaves
    const apuntarSalir = () => p.evaluate(() => {
      const v = globalThis.__numinia.view.vr, b = v.salirMundo(); if (!b) return false;
      const c = globalThis.__iwer.controllers.right;
      const loc = v.rig.worldToLocal(new v.rig.position.constructor(b.x, b.y, b.z)); // into the rig's frame = IWER's space
      const dx = loc.x - c.position.x, dy = loc.y - c.position.y, dz = loc.z - c.position.z;
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const qy = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], qx = [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)];
      const q = [qy[3] * qx[0], qy[1] * qx[3], -qy[1] * qx[0], qy[3] * qx[3]]; // qY · qX
      c.quaternion.set(q[0], q[1], q[2], q[3]);
      return true;
    });
    // One press = trigger down until the page SAW its effect (the question appeared, or the world was left), then up and one XR frame so
    // the release is delivered before the next press. All of it runs inside the page: a fixed wall-clock pause between the two presses
    // lets the 3 s «¿Salir?» window run out when the software rasteriser gives the session 1–2 frames a second (the first press asked,
    // the second never counted). A press that lands after the window only asks again, so up to two more presses are allowed.
    const gatillo = () => p.evaluate(() => new Promise((ok) => {
      const n = globalThis.__numinia, v = n.view.vr, c = globalThis.__iwer.controllers.right, s = n.view.renderer?.xr?.getSession?.();
      const antes = !!v.salirMundo()?.pide, t0 = performance.now();
      c.updateButtonValue("trigger", 1);
      const poll = () => {
        const pide = !!v.salirMundo()?.pide, activa = !!v.active;
        if (activa && pide === antes && performance.now() - t0 < 4000) return void setTimeout(poll, 25);
        c.updateButtonValue("trigger", 0);
        const fin = () => ok({ pide, activa });
        if (!activa || !s) return fin();
        try { s.requestAnimationFrame(() => s.requestAnimationFrame(fin)); } catch { fin(); }
        setTimeout(fin, 2000);
      };
      poll();
    }));
    results.xrFps = await p.evaluate(() => new Promise((ok) => { const s = globalThis.__numinia.view.renderer?.xr?.getSession?.(); if (!s) return ok(-1); let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) s.requestAnimationFrame(f); else ok(n); }; s.requestAnimationFrame(f); setTimeout(() => ok(n), 3000); }));
    results.exitButtonShown = await apuntarSalir();
    await p.waitForTimeout(300);
    results.exitButtonPointed = await p.evaluate(() => globalThis.__numinia.view.manos.estado?.().der?.apunta ?? null);
    const primero = await gatillo();
    results.exitAsks = primero.activa && primero.pide;
    for (let i = 0; i < 3 && (await p.evaluate(() => globalThis.__numinia.view.vr.active)); i++) { results.exitPresses = i + 2; await gatillo(); }
    await p.waitForFunction(() => !globalThis.__numinia.view.vr.active, null, { timeout: 5000 }).catch(() => {});
    results.exitByButton = !(await p.evaluate(() => globalThis.__numinia.view.vr.active));
    if (!results.exitByButton) await p.evaluate(() => globalThis.__numinia.view.vr.exit());
    await p.waitForFunction(() => !globalThis.__numinia.view.vr.active, null, { timeout: 8000 }).catch(() => {});
    results.exited = !(await p.evaluate(() => globalThis.__numinia.view.vr.active));
  }
  await ctx.close();
}
await browser.close();
results.errors = errors;
const ok = results.noXrButtonHidden && results.vrButtonShown && results.entered && results.moved > 0.5 && results.vignetteWhileMoving > 0.2
  && results.yawAfterHold === -30 && results.yawAfterBack === 0 && results.turnsOpposite && results.exited && errors.length === 0
  && results.alturaPieOk && results.sentadoOk && results.sentadoTecladoOk && results.driftWithStaleFlatInput < 0.2 && results.driftAfterHands < 0.2 && results.driftWhileHidden < 0.2
  && results.axesAfterHands?.every((v) => v === 0) && results.exitButtonShown && results.exitAsks && results.exitByButton;
console.log(JSON.stringify(results, null, 1));
console.log(ok ? "E2E VR OK" : "E2E VR FALLA");
process.exit(ok ? 0 : 1);
