import { readFileSync } from "node:fs";
// e2e leg (J5): the minimap, the big map over the zone seen from above, waypoints, the HTML twin and the player sheet.
// Two tabs per browser (chromium, then firefox; BROWSER=… runs one). Checks: the minimap draws you and tab B (read-only
// hook with counts by kind), it redraws only when something changes (≤ 5/s) and never keeps the page busy; a block
// placed by A is a marker with its name and direction in words in the HTML list (and in the accessibility tree); M opens
// the big map with a non-empty, north-up picture of the zone (its cost measured); «Marcar destino» puts a beacon in the
// world and a marker on both maps, a second press takes it away; I opens the sheet with your name; no page errors.
// Leaves the world as it found it (the block is undone). Usage: BASE=… SERVER_HTTP=… node tools/e2e-piernas/mapa.mjs
import { createRequire } from "node:module";
import { existsSync } from "node:fs";

const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CHROME = process.env.CHROME ?? "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium, firefox } = createRequire(import.meta.url)(PW);
const launchers = {
  chromium: () => chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] }),
  firefox: () => firefox.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }),
};
const engines = process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "firefox"];
const espera = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

async function pasada(engine) {
  const browser = await launchers[engine]();
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, locale: "es-ES" }); // the leg reads Spanish texts: the page language follows the browser's
  await ctx.addInitScript((v) => { try { localStorage.setItem("numinia.novedades.version", v); } catch {} }, JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version); // see constructor.mjs
  const errors = [], r = { engine, checks: {} };
  const open = async () => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto(BASE);
    await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 30000 });
    return p;
  };
  const ok = (k, v, extra) => { r.checks[k] = v; if (extra !== undefined) r[k] = extra; };
  let idBloque = null, busyQuieto = null;
  const a = await open(), b = await open();
  try {
    const B = await b.evaluate(() => globalThis.__numinia.session.entity);
    await a.bringToFront();
    // 1) the minimap draws you and tab B (zoomed out to 120 m: two spawns are at most 113 m apart)
    await a.evaluate(() => globalThis.__numinia.mapa.minimapa.zoom(3));
    const visto = await espera(a, (id) => { const m = globalThis.__numinia.mapa; return m.dibujado().mini.tu === 1 && m.marcadores().some((x) => x.id === `p${id}`) && (m.dibujado().mini.persona ?? 0) >= 1; }, B, 15000);
    ok("minimapaTuYB", visto, await a.evaluate(() => ({ dibujado: globalThis.__numinia.mapa.dibujado().mini, cuenta: globalThis.__numinia.mapa.contar() })));
    // 2) redraws: none while nothing moves, at most 5 per second while walking; the page is never kept busy
    await a.evaluate(() => globalThis.__numinia.mapa.minimapa.zoom(1));
    await a.waitForTimeout(600);
    const d0 = await a.evaluate(() => globalThis.__numinia.mapa.stats().mini.dibujos);
    // «nothing moves» = nothing the map shows moves: characters on their rounds (living people walk them) are redrawn when they move,
    // so the quiet window also notes whether any marker changed place (sampled every 200 ms, exact): if one did, the redraws are bounded
    // by the 5/s cap (like walking); if none did, the minimap must redraw nothing (2 allowed for a late first paint)
    const movimientos = await a.evaluate(async () => {
      const firma = () => globalThis.__numinia.mapa.marcadores().filter((m) => m.tipo !== "tu").map((m) => `${m.id}:${m.x}:${m.z}`).join("|");
      let antes = firma(), cambios = 0;
      for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 200)); const ahora = firma(); if (ahora !== antes) cambios++; antes = ahora; }
      return cambios;
    });
    const d1 = await a.evaluate(() => ({ n: globalThis.__numinia.mapa.stats().mini.dibujos, busy: globalThis.__numinia.view.busy(), p: globalThis.__numinia.session.selfPosition(1) }));
    // walk: the spawn is random, so a wall or a creature may be right ahead: try the four directions until the avatar really moves
    let d2 = d1, teclaAndada = "";
    for (const tecla of ["KeyW", "KeyS", "KeyA", "KeyD"]) {
      await a.keyboard.down(tecla); await a.waitForTimeout(2000); await a.keyboard.up(tecla); teclaAndada = tecla;
      d2 = await a.evaluate(() => ({ n: globalThis.__numinia.mapa.stats().mini.dibujos, p: globalThis.__numinia.session.selfPosition(1) }));
      if (Math.hypot(d2.p.x - d1.p.x, d2.p.z - d1.p.z) >= 1) break;
    }
    const quieto = d1.n - d0, andando = d2.n - d1.n, metros = Math.round(Math.hypot(d2.p.x - d1.p.x, d2.p.z - d1.p.z) * 10) / 10;
    // `view.busy()` is NOT asserted false here: living characters (idle breathing, animated clips within 40 m) legitimately keep the
    // page drawing. What the map must not do is add to it: the reading just before opening the big map is compared with the one after (mapaNoOcupa).
    busyQuieto = d1.busy;
    ok("redibujo", quieto <= (movimientos > 0 ? 11 : 2) && andando >= (metros > 1 ? 1 : 0) && andando <= 11, { quieto2s: quieto, cambiosDeMarcadores: movimientos, andando2s: andando, metrosAndados: metros, tecla: teclaAndada, busyQuieto });
    // 3) a block placed 3 m in front of A is a marker with its name, in the list with its direction in words
    const n0 = await a.evaluate(() => globalThis.__numinia.session.features.stateOf("objetos").size);
    await a.evaluate(() => globalThis.__numinia.mapa.capas.poner("objetos", true)); // the «Objetos» layer starts off (Map v2.2): a block is a marker only once it is on
    await a.evaluate(() => globalThis.__numinia.constructor.colocar("bloque"));
    await espera(a, (n) => { const g = globalThis.__numinia; return !!g.constructor.estado.seleccionado && g.session.features.stateOf("objetos").size > n; }, n0, 5000);
    idBloque = await a.evaluate(() => globalThis.__numinia.constructor.estado.seleccionado);
    // map v2: objects are a layer that is OFF by default (noise), so the block is counted but neither drawn nor listed until the layer is on
    const oculto = await a.evaluate((id) => { const m = globalThis.__numinia.mapa; return { cuenta: m.contarTodos().objeto ?? 0, visible: m.marcadores().some((x) => x.id === `c:objetos:${id}`), capa: m.capas.estado().objetos }; }, idBloque);
    ok("objetosApagadosPorDefecto", oculto.capa === false && oculto.visible === false && oculto.cuenta > 0, oculto);
    await a.evaluate(() => globalThis.__numinia.mapa.capas.poner("objetos", true));
    const marcador = await espera(a, (id) => globalThis.__numinia.mapa.marcadores().some((m) => m.id === `c:objetos:${id}` && m.tipo === "objeto" && m.nombre === "Bloque"), idBloque, 5000);
    ok("bloqueEsMarcador", marcador);
    // 4) M opens the book on «Mapa» (the one map; 07-12); its picture of the zone is generated, has things in it, and has north up
    const busyAntes = await a.evaluate(() => globalThis.__numinia.view.busy()); // read just before opening it: whatever else keeps the page drawing (living characters, the block just placed) is in this reading too
    await a.keyboard.press("KeyM");
    const abierto = await espera(a, () => !document.getElementById("libro")?.hidden && !!document.querySelector("#libro .lb-area.lb-seccion-mapa") && document.getElementById("mapa-grande")?.open !== true, null, 3000);
    const imagen = await espera(a, () => (globalThis.__numinia.mapa.imagen()?.conCosas ?? 0) > 100, null, 20000);
    const img = await a.evaluate(() => globalThis.__numinia.mapa.imagen());
    // the plaza has two landmark pillars (hitos-plaza.ts): the golden one 18 m EAST of the centre, the red one 18 m SOUTH. North up =
    // the red one is found at +z and not at -z, the golden one at +x and not at -x.
    const color = await a.evaluate(() => { const m = globalThis.__numinia.mapa; return { dorado: m.muestra(18, 0), rojo: m.muestra(0, 18), oeste: m.muestra(-18, 0), norte: m.muestra(0, -18) }; });
    const esRojo = (c) => !!c && c[0] - c[1] >= 60 && c[0] - c[2] >= 50, esDorado = (c) => !!c && c[0] - c[2] >= 80 && c[1] - c[2] >= 50;
    const norte = esRojo(color.rojo) && !esRojo(color.norte) && esDorado(color.dorado) && !esDorado(color.oeste);
    ok("mapaGrande", abierto && imagen, { imagen: img });
    ok("imagenNorteArriba", norte, { coloresPilares: color });
    // the map adds nothing to what keeps the 3D page drawing: with the big map open and its picture made, view.busy() is no worse than just before
    await a.waitForTimeout(500);
    const busyAbierta = await a.evaluate(() => globalThis.__numinia.view.busy());
    ok("mapaNoOcupa", busyAntes === true || busyAbierta === false, { busyQuieto, busyAntes, busyAbierta });
    // cost of the picture on this backend: the GPU path again (warm) and the footprints path
    r.costeImagen = await a.evaluate(async () => {
      const v = globalThis.__numinia.view, t0 = performance.now();
      const g = await v.cenital({ px: 512 }), t1 = performance.now();
      const h = await v.cenital({ px: 512, modo: "huellas" }), t2 = performance.now();
      return { backend: v.backend, primeraMs: globalThis.__numinia.mapa.imagen()?.ms, primeraPartes: globalThis.__numinia.mapa.imagen()?.partes, gpuCalienteMs: Math.round((t1 - t0) * 10) / 10, gpuPartes: g.partes, gpuModo: g.modo, huellasMs: Math.round((t2 - t1) * 10) / 10, huellasPartes: h.partes, px: 512, cuadroMs: globalThis.__numinia.cost().cpuMs };
    });
    // the HTML twin lists the block by name with its direction in words, and the accessibility tree has its buttons
    const fila = `#mapa-lista li[data-id="c:objetos:${idBloque}"]`;
    const enLista = await espera(a, (sel) => !!document.querySelector(sel), fila, 4000);
    const textoFila = enLista ? await a.locator(`${fila} .ver`).textContent() : "";
    ok("listaHtml", enLista && /^Bloque · objeto · (al (norte|noreste|noroeste), a [2-4] m|aquí mismo)$/.test(textoFila ?? ""), { textoFila });
    const arbol = await a.locator("#mapa-lista").ariaSnapshot().catch((e) => String(e));
    ok("arbolAccesible", arbol.includes('button "Marcar destino: Bloque"'));
    // 5) «Marcar destino» (keyboard: Enter on the focused button) → a beacon and a marker on both maps; again → gone
    const beacons0 = await a.evaluate(() => globalThis.__numinia.view.beaconCount());
    await a.locator(`${fila} .marcar`).focus();
    await a.keyboard.press("Enter");
    const marcado = await espera(a, (id) => globalThis.__numinia.mapa.destino()?.id === `c:objetos:${id}`, idBloque, 3000);
    const enMapas = await espera(a, () => { const d = globalThis.__numinia.mapa.dibujado(); return d.mini.destino === 1 && d.grande.destino === 1; }, null, 10000); // both maps redraw at most 5/s, and a busy machine takes longer
    const trasMarcar = await a.evaluate(() => { const m = globalThis.__numinia.mapa, yo = globalThis.__numinia.session.selfPosition(1), d = m.destino(); return { dibujado: m.dibujado(), mini: m.minimapa.estado(), destino: d, yo: { x: yo.x, z: yo.z }, capas: m.capas.estado().objetos }; });
    const beacons1 = await a.evaluate(() => ({ n: globalThis.__numinia.view.beaconCount(), busy: globalThis.__numinia.view.busy(), boton: document.querySelector("#mapa-lista .marcar[aria-label^='Quitar']")?.getAttribute("aria-label") ?? "" }));
    await a.locator(`${fila} .marcar`).click();
    const quitado = await espera(a, () => globalThis.__numinia.mapa.destino() === null, null, 3000);
    const beacons2 = await a.evaluate(() => globalThis.__numinia.view.beaconCount());
    ok("destino", marcado && enMapas && beacons1.n === beacons0 + 1 && quitado && beacons2 === beacons0, { marcado, enMapas, quitado, trasMarcar, balizas: [beacons0, beacons1.n, beacons2], botonActivo: beacons1.boton, busyConDestino: beacons1.busy });
    // 5b) C2: «Ir» (icon button) remembers where you were; «Volver» appears and, pressed, forgets the origin
    const sinOrigen = await a.evaluate(() => globalThis.__numinia.mapa.puedeVolver());
    await a.locator(`${fila} .ir`).click();
    // 07-12: a trip closes the window so you SEE it; the origin is remembered and «Volver» is on the card when the book opens again
    const cierraAlIr = await espera(a, () => document.getElementById("libro")?.hidden === true && document.getElementById("mapa-grande")?.open !== true, null, 3000);
    await a.keyboard.press("KeyM");
    const conOrigen = await espera(a, () => globalThis.__numinia.mapa.puedeVolver() && !!document.querySelector("#libro .detalle .volver") && !document.getElementById("libro").hidden, null, 3000);
    await a.locator("#libro .detalle .volver").click();
    const sinVolver = await espera(a, () => !globalThis.__numinia.mapa.puedeVolver(), null, 3000);
    const cierraAlVolver = await espera(a, () => document.getElementById("libro")?.hidden === true, null, 3000);
    ok("irYvolver", sinOrigen === false && cierraAlIr && conOrigen && sinVolver && cierraAlVolver, { sinOrigen, cierraAlIr, conOrigen, sinVolver, cierraAlVolver });
    // 6) I opens «Tú» (the map closes) with your name and no device numbers (they live in Ajustes › Gráficos); Escape closes it
    await a.keyboard.press("KeyC");
    const fichaAbierta = await espera(a, () => document.getElementById("ficha")?.open === true && document.getElementById("mapa-grande")?.open !== true && document.getElementById("libro")?.hidden !== false, null, 3000);
    const nombre = await a.evaluate(() => globalThis.__numinia.session.who?.nombre ?? "");
    const textoFicha = await a.evaluate(() => globalThis.__numinia.ficha.texto());
    const aparato = await a.evaluate(() => document.querySelector("#ajustes fieldset[data-grupo=aparato]")?.textContent ?? "");
    await a.keyboard.press("Escape");
    const cerrada = await espera(a, () => document.getElementById("ficha")?.open === false, null, 2000);
    ok("ficha", fichaAbierta && !!nombre && textoFicha.includes(nombre) && !/Cuadros por segundo/.test(textoFicha) && /WebGL2|WebGPU/.test(aparato) && cerrada, { nombre, fichaTieneAparato: /Cuadros por segundo/.test(textoFicha), ajustesTieneAparato: /Cuadros por segundo/.test(aparato) });
  } catch (e) { r.error = String(e).split("\n")[0]; }
  finally {
    // leave the world as it was: undo the block
    if (idBloque) {
      await a.evaluate(() => globalThis.__numinia.constructor.deshacer()).catch(() => {});
      r.checks.limpio = await espera(a, (id) => !globalThis.__numinia.session.features.stateOf("objetos").has(id), idBloque, 5000);
    }
    await a.evaluate(() => globalThis.__numinia.mapa.capas.poner("objetos", false)).catch(() => {}); // the layer's choice is kept in the browser: leave it as found
    r.errors = errors;
    await browser.close();
  }
  r.ok = !r.error && errors.length === 0 && Object.values(r.checks).every(Boolean) && Object.keys(r.checks).length >= 11;
  return r;
}

const resultados = [];
for (const e of engines) resultados.push(await pasada(e));
console.log(JSON.stringify(resultados, null, 1));
const todo = resultados.every((x) => x.ok);
console.log(todo ? "E2E MAPA OK" : "E2E MAPA FALLA");
process.exit(todo ? 0 : 1);
