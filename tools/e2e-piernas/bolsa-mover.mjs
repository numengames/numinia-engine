// e2e leg (MIS-246 Y2 part 3, two pages): moving objects in the Bolsa — with a mouse, with a finger (hold, then drag) and with the keyboard
// — and the server deciding every move. Starts its own server and page on spare ports with a COPY of the example world in which the quest
// «Primeros pasos» has three steps (the three things the example places) that hand over three objects: a relic, a weapon and another relic.
//  - mouse: drag a slot to an empty one (it goes), onto a held one (they swap), a weapon to the equipment (it is carried), the carried weapon
//    to an empty slot of the bag (the server puts it there);
//  - touch (real touch events through the browser's own input channel): a finger that moves at once only scrolls (nothing lifts); held ~0.3 s and
//    dragged, it moves the object;
//  - keyboard: Enter chooses a slot, Enter lifts, the arrows walk, Enter puts it down (free slot: goes; held slot: swaps; the equipment row:
//    carried), Escape leaves it; the screen-reader line (#avisos) says each step;
//  - agent verb: the same `mover` the page sends; the server refuses a slot that does not exist, nothing is duplicated, and page B (another
//    guest) never sees A's Bolsa; a reload keeps the slots (the server saved them).
// Env: SHOTS=<folder> saves pictures; E2E_SERVER_PORT / E2E_VITE_PORT (default 8945 / 5345); CHROME. Exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 8945), VP = Number(process.env.E2E_VITE_PORT ?? 5345);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-mover-"));
const aventura = join(tmp, "aventura");
cpSync(join(REPO, "aventuras/ejemplo"), aventura, { recursive: true });
const objeto = (id, tipo, clase, nombre, extra = {}) => writeFileSync(join(aventura, "objetos", `${id}.json`), JSON.stringify({ formato: "objeto@1", id, tipo, clase, nombre, valor: 1, ...extra }));
objeto("espada-de-luz", "arma", "espada", "Espada de luz", { competencia: "Esgrima" });
objeto("anillo-de-nyx", "reliquia", "anillo", "Anillo de Nyx", { competencia: "Tecnomancia", propiedad: "Eco", factorRiesgo: { nombre: "Eco roto", consecuencia: "Un Fracaso deja un eco en el aire." } });
const mpath = join(aventura, "misiones/primeros-pasos.json"), mision = JSON.parse(readFileSync(mpath, "utf8"));
mision.pasos = [
  { id: "caja", tipo: "coge", texto: "Recupera la caja de herramientas de Bruno", cosa: "caja-de-bruno", otorga: "lira-de-nyx" },
  { id: "regadera", tipo: "coge", texto: "Coge la regadera azul", cosa: "regadera", otorga: "espada-de-luz" },
  { id: "semillas", tipo: "coge", texto: "Coge el saco de semillas", cosa: "semillas", otorga: "anillo-de-nyx" },
];
writeFileSync(mpath, JSON.stringify(mision));

const procs = [];
const arrancar = (cmd, args, env, nombre) => { const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] }); let t = ""; p.stdout.on("data", (d) => { t += d; }); p.stderr.on("data", (d) => { t += d; }); procs.push({ p, log: () => t, nombre }); };
arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), AVENTURA_DIR: aventura, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones") }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && s?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { errors }, checks = {};
let ok = false;
const abrir = async (ctxOpts = {}, ctx0 = null) => {
  const ctx = ctx0 ?? await browser.newContext({ viewport: { width: 1000, height: 900 }, ...ctxOpts }); // a fresh context = a fresh guest
  await ctx.addInitScript(() => { try { localStorage.setItem("numinia.ajustes", JSON.stringify({ v: 1, valores: { "graficos.resolucion": 50 } })); } catch { /* storage blocked: the page starts at full ratio */ } }); // the first frames are cheap too
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && !!globalThis.__numinia.session.who, null, { timeout: 40000 });
  // What is checked here is the Bolsa (slots, the server's decisions, the page's own plan), not the picture: a software
  // renderer would spend most of the leg drawing frames nobody looks at. Draw them at the lowest pixel ratio the engine
  // allows.
  await p.evaluate(() => { const v = globalThis.__numinia.view; v.power.setResolucion(0.25); v.applyPixelRatio(); });
  return p;
};
const yo = (p) => p.evaluate(() => globalThis.__numinia.session.selfPosition(1));
async function caminar(p, x, z, cerca = 1.2, maxMs = 40000) {
  await p.bringToFront();
  const t = Date.now();
  let d = Infinity;
  while (Date.now() - t < maxMs) {
    const me = await yo(p), dx = x - me.x, dz = z - me.z;
    d = Math.hypot(dx, dz);
    if (d <= cerca) break;
    const held = [];
    if (Math.abs(dx) > cerca * 0.5) held.push(dx > 0 ? "KeyD" : "KeyA");
    if (Math.abs(dz) > cerca * 0.5) held.push(dz > 0 ? "KeyS" : "KeyW");
    const corre = Math.max(Math.abs(dx), Math.abs(dz)) > 3;
    if (corre) held.unshift("Shift");
    const ms = Math.max(100, Math.min(1500, ((Math.max(Math.abs(dx), Math.abs(dz)) - cerca * 0.4) / (corre ? 4 : 1.5)) * 1000));
    for (const k of held) await p.keyboard.down(k);
    await p.waitForTimeout(ms);
    for (const k of held) await p.keyboard.up(k);
    await p.waitForTimeout(120);
  }
  return Math.round(d * 10) / 10;
}
const esperar = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms });

// ── what the page shows and what the server holds ──
const lista = (p) => p.evaluate(() => globalThis.__numinia.inventario.lista().map((o) => ({ id: o.id, clase: o.clase, hueco: o.hueco, portado: o.portado })));
const de = async (p, clase) => (await lista(p)).find((o) => o.clase === clase);
/** The slot of the bag that DRAWS this class (the page's own plan), -1 if none. */
const dibujado = (p, clase) => p.evaluate((c) => { const b = document.querySelector(`#inventario button.hueco[data-zona="bolsa"][data-id]`) && [...document.querySelectorAll(`#inventario button.hueco[data-zona="bolsa"][data-id]`)].find((x) => globalThis.__numinia.inventario.lista().find((o) => o.id === x.dataset.id)?.clase === c); return b ? Number(b.dataset.i) : -1; }, clase);
const esperarHueco = (p, clase, hueco, portado = false) => esperar(p, ([c, h, pt]) => globalThis.__numinia.inventario.lista().some((o) => o.clase === c && o.hueco === h && o.portado === pt), [clase, hueco, portado], 8000);
const centro = async (p, zona, i) => {
  const l = p.locator(`#inventario button.hueco[data-zona="${zona}"][data-i="${i}"]`);
  await l.scrollIntoViewIfNeeded();
  const b = await l.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function arrastrarRaton(p, de0, a) {
  await p.mouse.move(de0.x, de0.y); await p.mouse.down();
  for (let k = 1; k <= 8; k++) { await p.mouse.move(de0.x + ((a.x - de0.x) * k) / 8, de0.y + ((a.y - de0.y) * k) / 8); await p.waitForTimeout(20); }
  await p.mouse.up(); await p.waitForTimeout(150);
}
// The finger's clock is the events' own (`timestamp`, seconds): a loaded PC may take a second to deliver a touch, and what the page judges
// is how long the finger stayed (its event times), so the leg states the times and does not depend on how fast the machine is.
async function tocar(cdp, tipo, pts, t) { await cdp.send("Input.dispatchTouchEvent", { type: tipo, timestamp: t, touchPoints: pts.map((q, id) => ({ x: q.x, y: q.y, id })) }); }
async function arrastrarDedo(cdp, p, de0, a, retencion) {
  const t0 = Date.now() / 1000;
  await tocar(cdp, "touchStart", [de0], t0);
  const pasos = retencion === 0 ? 2 : 8; // a swipe: far at once; a held finger: in small steps
  for (let k = 1; k <= pasos; k++) await tocar(cdp, "touchMove", [{ x: de0.x + ((a.x - de0.x) * k) / pasos, y: de0.y + ((a.y - de0.y) * k) / pasos }], t0 + retencion / 1000 + k * 0.02);
  await tocar(cdp, "touchEnd", [], t0 + retencion / 1000 + (pasos + 1) * 0.02);
  await p.waitForTimeout(300);
}
const avisos = (p) => p.evaluate(() => document.getElementById("avisos")?.textContent ?? "");
const abrirBolsa = async (p) => {
  if (!(await p.evaluate(() => document.getElementById("inventario")?.open === true))) { await p.keyboard.press("KeyI"); await esperar(p, () => document.getElementById("inventario")?.open === true, null, 8000); }
  await esperar(p, () => document.querySelectorAll("#inventario button.hueco").length >= 46, null, 8000);
};
const enfocar = async (p, zona, i) => { await p.locator(`#inventario button.hueco[data-zona="${zona}"][data-i="${i}"]`).focus(); };
/** Enter on a slot chooses it; Enter again (or at once, when it was already chosen) lifts it. */
const levantar = async (p, zona, i) => {
  await enfocar(p, zona, i); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  if (!(await p.evaluate(() => !!document.querySelector("#inventario button.hueco.cogido")))) { await p.keyboard.press("Enter"); }
  await esperar(p, () => !!document.querySelector("#inventario button.hueco.cogido"), null, 5000);
};
const foco = (p) => p.evaluate(() => { const e = document.activeElement; return e?.classList?.contains("hueco") ? { zona: e.dataset.zona, i: Number(e.dataset.i) } : null; });

try {
  const ctxA = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const a = await abrir({}, ctxA), b = await abrir();
  const entA = await a.evaluate(() => globalThis.__numinia.session.entity);
  checks.dosPersonas = entA !== await b.evaluate(() => globalThis.__numinia.session.entity);
  // B only has to exist and, at the end, show an empty Bolsa: let it draw a frame a second, so it does not take the CPU A walks with
  await b.evaluate(() => globalThis.__numinia.view.power.setMaxFps(1));

  // ── A takes the quest from Alma and picks up the three things: three objects in slots 0, 1, 2 ──
  await esperar(a, () => globalThis.__numinia.session.features.cards().some((c) => c.feature === "pnj" && c.key === "alma"));
  const alma = await a.evaluate(() => globalThis.__numinia.session.features.cards().find((c) => c.feature === "pnj" && c.key === "alma"));
  await caminar(a, alma.at.x, alma.at.z + 1.5);
  await esperar(a, () => /hablar con Alma/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 8000);
  await a.keyboard.press("KeyE");
  await esperar(a, () => !document.getElementById("dialogo").hidden, null, 15000);
  // answer with the first option until the quest is in the book and the dialogue closes (a loaded PC may be slow to show each line)
  for (let i = 0; i < 12 && !(await a.evaluate(() => document.getElementById("dialogo").hidden)); i++) { await a.waitForTimeout(500); await a.keyboard.press("Digit1"); }
  await esperar(a, () => document.getElementById("dialogo").hidden && globalThis.__numinia.misiones.libro().some((m) => m.id === "primeros-pasos"), null, 15000);
  if (await a.evaluate(() => !document.getElementById("libro").hidden)) await a.keyboard.press("KeyJ");
  for (const clase of ["lira", "espada", "anillo"]) {
    const o = (await a.evaluate(() => globalThis.__numinia.misiones.objetivos()))[0];
    for (let intento = 0; intento < 4; intento++) { // a loaded PC may stop us short of the thing: get closer and look again
      await caminar(a, o.x, o.z + 1, 1.2 - intento * 0.25);
      const listo = await esperar(a, () => /coger/.test(document.getElementById("interactuar")?.textContent ?? "") && !document.getElementById("interactuar").hidden, null, 4000).then(() => true, () => false);
      if (listo) break;
      if (intento === 3) throw new Error(`could not reach ${clase}: ${JSON.stringify({ o, yo: await yo(a), texto: await a.evaluate(() => document.getElementById("interactuar")?.textContent) })}`);
    }
    for (let intento = 0; intento < 4; intento++) { // press again if a loaded PC dropped the first one
      await a.keyboard.press("KeyE");
      if (await esperar(a, (c) => (globalThis.__numinia.inventario?.lista?.() ?? []).some((x) => x.clase === c), clase, 5000).then(() => true, () => false)) break;
      if (intento === 3) throw new Error(`${clase} never reached the bag: ${JSON.stringify({ lista: await lista(a), objetivos: await a.evaluate(() => globalThis.__numinia.misiones.objetivos()) })}`);
    }
  }
  const inicial = Object.fromEntries((await lista(a)).map((o) => [o.clase, o.hueco]));
  out.inicial = inicial;
  checks.tresObjetosEnTresHuecos = inicial.lira === 0 && inicial.espada === 1 && inicial.anillo === 2;
  await abrirBolsa(a);
  checks.laPaginaLosDibujaDondeDiceElServidor = (await dibujado(a, "lira")) === 0 && (await dibujado(a, "espada")) === 1 && (await dibujado(a, "anillo")) === 2;
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/bolsa-mover-0.png` });

  // ── mouse ──
  await arrastrarRaton(a, await centro(a, "bolsa", 0), await centro(a, "bolsa", 10));
  await esperarHueco(a, "lira", 10);
  checks.ratonAHuecoVacio = (await dibujado(a, "lira")) === 10 && (await centro(a, "bolsa", 0)) !== null && (await dibujado(a, "espada")) === 1;
  await arrastrarRaton(a, await centro(a, "bolsa", 10), await centro(a, "bolsa", 2)); // onto the ring: swap
  await esperarHueco(a, "lira", 2); await esperarHueco(a, "anillo", 10);
  checks.ratonSobreOcupadoIntercambia = (await dibujado(a, "lira")) === 2 && (await dibujado(a, "anillo")) === 10;
  await arrastrarRaton(a, await centro(a, "bolsa", 1), await centro(a, "equipo", 0)); // the weapon to the equipment row
  await esperar(a, () => globalThis.__numinia.inventario.lista().some((o) => o.clase === "espada" && o.portado), null, 8000);
  checks.ratonArmaAlEquipo = await a.evaluate(() => !!document.querySelector('#inventario button.hueco[data-zona="equipo"][data-id]'));
  await arrastrarRaton(a, await centro(a, "equipo", 0), await centro(a, "bolsa", 20)); // …and out again, onto an empty slot
  await esperarHueco(a, "espada", 20);
  checks.ratonDelEquipoAHuecoElegido = (await dibujado(a, "espada")) === 20;
  await arrastrarRaton(a, await centro(a, "bolsa", 20), await centro(a, "bolsa", 20)); // dropped on itself: nothing happens
  checks.ratonSobreSiMismoNoHaceNada = (await de(a, "espada")).hueco === 20;

  // ── touch: a finger that moves at once is a scroll (nothing lifts), a held one lifts ──
  const cdp = await ctxA.newCDPSession(a);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }); // from here the page gets real touch input
  await arrastrarDedo(cdp, a, await centro(a, "bolsa", 2), await centro(a, "bolsa", 12), 0);
  checks.dedoQueSeMueveDeInmediatoNoLevanta = (await de(a, "lira")).hueco === 2;
  await arrastrarDedo(cdp, a, await centro(a, "bolsa", 2), await centro(a, "bolsa", 12), 450);
  await esperarHueco(a, "lira", 12);
  checks.dedoRetenidoLevantaYMueve = (await dibujado(a, "lira")) === 12;
  await arrastrarDedo(cdp, a, await centro(a, "bolsa", 12), await centro(a, "bolsa", 10), 450); // onto the ring: swap
  await esperarHueco(a, "lira", 10); await esperarHueco(a, "anillo", 12);
  checks.dedoSobreOcupadoIntercambia = (await dibujado(a, "anillo")) === 12;
  checks.sinFantasmasColgados = (await a.evaluate(() => document.querySelectorAll(".bolsa-fantasma").length)) === 0;
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/bolsa-mover-1.png` });

  // ── keyboard: Enter chooses, Enter lifts, arrows walk, Enter puts it down; Escape leaves it ──
  await levantar(a, "bolsa", 10); // the lira
  checks.enterLevanta = /lifted|cogido/i.test(await avisos(a));
  checks.lasEtiquetasDicenElHueco = await a.evaluate(() => /slot 12|hueco 12/i.test(document.querySelector('#inventario button.hueco[data-zona="bolsa"][data-i="11"]')?.getAttribute("aria-label") ?? "") || /slot|hueco/i.test(document.querySelector('#inventario button.hueco[data-zona="bolsa"][data-i="13"]')?.getAttribute("aria-label") ?? ""));
  await a.keyboard.press("ArrowRight"); await a.keyboard.press("ArrowRight"); await a.keyboard.press("ArrowDown");
  const f = await foco(a); out.focoTrasFlechas = f;
  checks.flechasMuevenElFoco = !!f && f.zona === "bolsa" && f.i > 12;
  await a.keyboard.press("Enter"); // puts it down there (an empty slot)
  await esperarHueco(a, "lira", f.i);
  checks.enterSueltaEnElHueco = (await dibujado(a, "lira")) === f.i && (await a.evaluate(() => !document.querySelector("#inventario button.hueco.cogido")));
  checks.laVozDiceDondeQuedo = new RegExp(`slot ${f.i + 1}|hueco ${f.i + 1}`, "i").test(await avisos(a));
  // lifted again and put onto a held slot: swap
  const antesAnillo = (await de(a, "anillo")).hueco, antesLira = (await de(a, "lira")).hueco;
  await levantar(a, "bolsa", antesLira);
  await enfocar(a, "bolsa", antesAnillo); await a.keyboard.press("Enter");
  await esperarHueco(a, "lira", antesAnillo); await esperarHueco(a, "anillo", antesLira);
  checks.tecladoSobreOcupadoIntercambia = true;
  // lifted and left with Escape: nothing moves, and it is said
  const quieta = (await de(a, "lira")).hueco;
  await levantar(a, "bolsa", quieta);
  await a.keyboard.press("Escape");
  await esperar(a, () => !document.querySelector("#inventario button.hueco.cogido"), null, 5000);
  checks.escapeLoDejaDondeEstaba = (await de(a, "lira")).hueco === quieta && (await a.evaluate(() => document.getElementById("inventario").open === true)) && /left where it was|donde estaba/i.test(await avisos(a));
  // the weapon lifted and dropped on the equipment row (the keyboard way to carry it)
  const hArma = (await de(a, "espada")).hueco;
  await levantar(a, "bolsa", hArma);
  await enfocar(a, "equipo", 0); await a.keyboard.press("Enter");
  await esperar(a, () => globalThis.__numinia.inventario.lista().some((o) => o.clase === "espada" && o.portado), null, 8000);
  checks.tecladoArmaAlEquipo = /carry it now|ya lo llevas/i.test(await avisos(a));
  // the card's «Move» button is the same thing for a person who cannot drag or press Enter twice
  await a.locator('#inventario button.hueco[data-zona="equipo"][data-id]').focus(); await a.keyboard.press("Enter");
  await esperar(a, () => [...document.querySelectorAll("#inventario .ficha-objeto button")].some((x) => /move|mover/i.test(x.textContent)), null, 5000);
  await a.evaluate(() => [...document.querySelectorAll("#inventario .ficha-objeto button")].find((x) => /move|mover/i.test(x.textContent)).click());
  await esperar(a, () => !!document.querySelector("#inventario button.hueco.cogido"), null, 5000);
  await enfocar(a, "bolsa", 30); await a.keyboard.press("Enter");
  await esperarHueco(a, "espada", 30);
  checks.botonMoverTambien = (await dibujado(a, "espada")) === 30;
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/bolsa-mover-2.png` });

  // ── the server decides: a slot that does not exist is refused, nothing is duplicated, B sees nothing of A's Bolsa ──
  const lira = await de(a, "lira"), anillo = await de(a, "anillo");
  await a.evaluate((id) => globalThis.__numinia.inventario.mover(id, 99), lira.id); // the page says the server's refusal aloud (#avisos)
  await esperar(a, () => /no existe|does not exist/i.test(document.getElementById("avisos")?.textContent ?? ""), null, 8000);
  checks.huecoInexistenteRechazado = (await de(a, "lira")).hueco === lira.hueco;
  await a.evaluate(([id, h]) => globalThis.__numinia.inventario.mover(id, h), [lira.id, anillo.hueco]); // the agent's call: onto a held slot, a swap
  await esperarHueco(a, "lira", anillo.hueco);
  const finales = await lista(a);
  checks.nuncaDosEnUnHueco = new Set(finales.filter((o) => !o.portado).map((o) => o.hueco)).size === finales.filter((o) => !o.portado).length;
  checks.bSinLaBolsaDeA = (await b.evaluate(() => globalThis.__numinia.inventario.lista())).length === 0;
  // ── a reload: the server saved the slots ──
  const antesDeRecargar = Object.fromEntries(finales.map((o) => [o.clase, [o.hueco, o.portado]]));
  await a.reload();
  await a.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0 && (globalThis.__numinia.inventario?.lista?.() ?? []).length >= 3, null, { timeout: 40000 });
  const despues = Object.fromEntries((await lista(a)).map((o) => [o.clase, [o.hueco, o.portado]]));
  out.recarga = { antesDeRecargar, despues };
  checks.recargaConservaLosHuecos = JSON.stringify(antesDeRecargar) === JSON.stringify(despues);
  checks.sinErrores = errors.length === 0;
  checks.servidorSinQuejas = !/objeto@1 inválido|Error/.test(procs[0].log());
  out.checks = checks;
  ok = Object.values(checks).every(Boolean);
} catch (e) { errors.push(String(e?.stack ?? e)); out.checks = checks; }
finally {
  out.ok = ok; out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await browser.close().catch(() => {});
  for (const { p, log, nombre } of procs) { if (!ok) console.error(`--- ${nombre} ---\n${log().slice(-2500)}`); p.kill("SIGTERM"); }
  rmSync(tmp, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}
