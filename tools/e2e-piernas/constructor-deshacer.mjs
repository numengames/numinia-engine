// e2e leg (constructor): three selected objects move in ONE drag and ONE Ctrl+Z brings all three back, seen by a second guest.
// Chromium only; real mouse and keyboard on A, two separate browser contexts (two guests): A builds, B watches the server's state.
// Complements constructor-grupo.mjs (which covers the snap, the rubber band, and the group turn/scale undo): this one is the
// group MOVE by a single drag and its single-step undo/redo.
//  1. A opens build mode (B key), places three blocks in a row through the page API (2.5 m apart).
//  2. A selects the three (selectMany through the page API), tool «mover», axis X, drags the red arrow of the primary block.
//  3. B sees all three moved by the SAME offset on X, and y/z unchanged (one drag = one move of the whole group).
//  4. ONE Ctrl+Z: A and B see all three at their first positions. ONE Ctrl+Y: all three at the moved positions again.
//  5. Cleanup: the three are deleted and B sees the world as it was found.
// Env: BASE, SERVER_HTTP (tools/auto.sh e2e), CHROME, PW_CORE, SHOTS=<dir> screenshots.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, globSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? globSync("/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell").sort().at(-1);
const BASE0 = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
const BASE = BASE0 + (BASE0.includes("?") ? "&" : "?") + "pulso=2000";
if (!existsSync(PW) || !CHROME || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const SHOTS = process.env.SHOTS && process.env.SHOTS !== "1" ? process.env.SHOTS : "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const proyectar = (p, w) => p.evaluate(([x, y, z]) => globalThis.__numinia.view.editor.pantalla(x, y, z), w);
async function buscarAsa(p, axis, pts) {
  for (const w of pts) {
    const s = await proyectar(p, w);
    if (!s) continue;
    await p.mouse.move(s.x, s.y);
    if ((await p.evaluate(() => globalThis.__numinia.view.editor.estado().ejeBajo)) === axis) return s;
  }
  return null;
}
/** Press at `from`, move in `n` steps by (dx, dy), release. */
async function arrastrar(p, from, dx, dy, n = 10) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  for (let i = 1; i <= n; i++) { await p.mouse.move(from.x + (dx * i) / n, from.y + (dy * i) / n); await p.waitForTimeout(60); }
  await p.mouse.up();
}

async function pierna() {
  const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version;
  const errors = [];
  // two contexts = two guests (own storage, own identity)
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch {} }, version);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && globalThis.__numinia.constructor.estado.puede, null, { timeout: 30000 });
    return p;
  };
  const r = { engine: "chromium", ok: false, pasos: [] };
  const t0 = Date.now();
  const paso = (nombre, ok, datos = {}) => { r.pasos.push({ paso: nombre, ok, ...datos }); if (!ok) throw new Error(`${nombre}: ${JSON.stringify(datos)}`); };
  let a, b, ids = [];
  const de = (p, k) => p.evaluate((k) => { const o = globalThis.__numinia.session.features.stateOf("objetos").get(k); return o ? { x: o.x, y: o.y, z: o.z } : null; }, k);
  const todos = (p) => Promise.all(ids.map((k) => de(p, k)));
  const espera = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
  /** every block of `ids` is within 2 cm of `want` (array of {x,y,z} in the same order) */
  const igual = ([ks, want]) => ks.every((k, i) => { const o = globalThis.__numinia.session.features.stateOf("objetos").get(k); return !!o && Math.abs(o.x - want[i].x) < 0.02 && Math.abs(o.y - want[i].y) < 0.02 && Math.abs(o.z - want[i].z) < 0.02; });
  const foto = (nombre) => SHOTS ? a.screenshot({ path: `${SHOTS}/${nombre}.png` }) : null;
  try {
    a = await open(); b = await open();
    await a.bringToFront();
    // 1. build mode, three blocks in a row 6 m ahead (the camera looks to -z), 2.5 m apart
    await a.mouse.move(550, 150);
    await a.keyboard.press("KeyB");
    paso("abrir con B", await a.waitForFunction(() => !document.getElementById("panel-construir").hidden && globalThis.__numinia.view.editor.estado().cargado, null, { timeout: 10000 }).then(() => true, () => false));
    const n0 = await a.evaluate(() => globalThis.__numinia.session.features.stateOf("objetos").size);
    const dxs = [-5, -2.5, 0]; // all three on screen, left of the inspector panel
    for (const [i, dx] of dxs.entries()) {
      await a.evaluate((dx) => { const n = globalThis.__numinia, me = n.session.selfPosition(1); n.constructor.colocarEn("bloque", { x: Math.round(me.x) + dx, y: 0, z: Math.round(me.z) - 6 }); }, dx);
      await a.waitForFunction((n) => globalThis.__numinia.session.features.stateOf("objetos").size > n, n0 + i, { timeout: 5000 });
      ids.push(await a.evaluate(() => globalThis.__numinia.constructor.estado.seleccionado));
    }
    paso("tres bloques colocados (y B los ve)", ids.length === 3 && new Set(ids).size === 3 && await espera(b, (ks) => ks.every((k) => globalThis.__numinia.session.features.stateOf("objetos").has(k)), ids), { ids, enB: await b.evaluate(() => [...globalThis.__numinia.session.features.stateOf("objetos").keys()]), enA: await a.evaluate(() => [...globalThis.__numinia.session.features.stateOf("objetos").keys()]) });
    const antes = await todos(b);
    paso("B ve los tres en su sitio de partida", antes.every((o) => o !== null), { antes });

    // 2. select the three (page API), tool mover, axis X, drag the red arrow of the primary block
    await a.evaluate((ks) => globalThis.__numinia.constructor.seleccionarVarios(ks), ids);
    await a.keyboard.press("Digit2");
    await a.keyboard.press("KeyX");
    await a.waitForFunction(() => { const e = globalThis.__numinia.view.editor.estado(); return e.herramienta === "mover" && e.eje === "X"; }, null, { timeout: 3000 });
    await a.waitForTimeout(300);
    const sel = await a.evaluate(() => [...globalThis.__numinia.constructor.estado.seleccionados]);
    paso("la selección tiene los tres", sel.length === 3 && ids.every((k) => sel.includes(k)), { sel });
    const primario = await a.evaluate(() => globalThis.__numinia.constructor.estado.seleccionado);
    // with several things selected the gizmo sits at the centre of the group
    const dP = { x: antes.reduce((s, o) => s + o.x, 0) / 3, y: antes.reduce((s, o) => s + o.y, 0) / 3, z: antes.reduce((s, o) => s + o.z, 0) / 3 };
    const flecha = [];
    for (let t = 0.2; t <= 4; t += 0.1) flecha.push([dP.x + t, dP.y, dP.z]);
    const asaX = await buscarAsa(a, "X", flecha);
    if (!asaX) await foto("0-sin-asa");
    paso("asa X bajo el ratón", !!asaX, { asaX, primario, dP, tool: await a.evaluate(() => globalThis.__numinia.view.editor.estado()) });
    await arrastrar(a, asaX, 60, 0, 10);
    await a.waitForTimeout(600);
    await foto("1-tras-mover");

    // 3. B sees the three moved by the same offset on X, y and z unchanged
    const enA = await Promise.all(ids.map((k) => a.evaluate((k) => globalThis.__numinia.view.editor.dondeEsta(k), k)));
    const idxP = ids.indexOf(primario);
    const mov = enA.map((o, i) => ({ x: o.x, y: o.y, z: o.z }));
    const dxP = mov[idxP].x - antes[idxP].x;
    paso("el arrastre movió el grupo (más de 0,4 m)", Math.abs(dxP) > 0.4, { dxP });
    const deseado = antes.map((o) => ({ x: o.x + dxP, y: o.y, z: o.z }));
    paso("B ve los tres movidos el mismo tramo en X, sin cambiar y ni z", await espera(b, igual, [ids, deseado]), { esperado: deseado, enB: await todos(b) });
    const tras = await todos(b);

    // 4. ONE Ctrl+Z puts the three back, in A and in B; ONE Ctrl+Y moves the three again
    await a.keyboard.press("Control+KeyZ");
    paso("un Ctrl+Z devuelve los tres a su sitio (B lo ve)", await espera(b, igual, [ids, antes]), { esperado: antes, enB: await todos(b) });
    paso("…y A también los ve en su sitio", await espera(a, igual, [ids, antes]), { enA: await todos(a) });
    await foto("2-tras-deshacer");
    await a.keyboard.press("Control+KeyY");
    paso("un Ctrl+Y los vuelve a mover los tres (B lo ve)", await espera(b, igual, [ids, tras]), { esperado: tras, enB: await todos(b) });
    await a.keyboard.press("Control+KeyZ");
    paso("otro Ctrl+Z los devuelve otra vez (B lo ve)", await espera(b, igual, [ids, antes]), { enB: await todos(b) });

    // 5. cleanup: the three at once, one step; B sees the world as found
    await a.evaluate((ks) => globalThis.__numinia.constructor.seleccionarVarios(ks), ids);
    await a.keyboard.press("Delete");
    paso("Supr borra los tres juntos (B lo ve)", await espera(b, (ks) => ks.every((k) => !globalThis.__numinia.session.features.stateOf("objetos").has(k)), ids));
    ids = [];
    r.ok = errors.length === 0;
  } catch (e) {
    r.error = String(e).split("\n")[0].slice(0, 600);
  } finally {
    if (ids.length && a) await a.evaluate((ks) => { const c = globalThis.__numinia.constructor; for (const k of ks) { c.seleccionar(k); c.borrar(); } }, ids).catch(() => {});
    r.errors = errors;
    r.ms = Date.now() - t0;
    await browser.close();
  }
  return r;
}

const resultados = [await pierna()];
const ok = resultados.every((x) => x.ok);
console.log(JSON.stringify(resultados, null, 1));
console.log(ok ? "E2E CONSTRUCTOR-DESHACER OK" : "E2E CONSTRUCTOR-DESHACER FALLA");
process.exit(ok ? 0 : 1);
