// Lane H (HUD leftovers): «Frases» was drawn twice, the interface size had no «automatic» for big screens, the map's small buttons were
// under 44 px on a phone, and the dash button borrowed another button's icon. One test group per fix, no browser (tools/hud-solapes.mjs
// is the browser check).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { accionesDeLaBarra, ACCIONES_CON_BOTON_ARRIBA } from "../apps/plaza/acciones-barra.ts";
import { frases } from "../features/frases/feature.ts";
import clienteLigero from "../features/frases/client.ts";
import frasesServer from "../features/frases/server.ts";
import { crearAjustes, crearCapacidades, leerNavegador, AJUSTES_MOTOR, CLAVE_GUARDADO } from "../packages/client/src/ajustes.ts";
import { ES_OPCIONES } from "../packages/client/src/ajustes-motor.ts";
import { icono, pathsIcono } from "../apps/plaza/iconos.ts";
import { ICONO_IMPULSO, entradasDelMenu } from "../packages/client/src/movil.ts";
import { ESCALAS, AUTO, escalaValida, factorDe } from "../apps/plaza/escala-interfaz.ts";

const leer = (ruta: string): string => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");

test("Frases: one door in the HUD (the top bar's panel button), and the action itself is still there: key, phone menu, agents", () => {
  assert.deepEqual([...ACCIONES_CON_BOTON_ARRIBA], ["frases"]);
  const todas = [{ id: "saludar" }, { id: "frases" }, { id: "impulso" }, { id: "soltar" }];
  assert.deepEqual(accionesDeLaBarra(todas).map((a) => a.id), ["saludar", "impulso", "soltar"], "the chip is gone, the order of the rest is kept");
  assert.equal(accionesDeLaBarra(todas).length, 3); assert.equal(todas.length, 4, "the input is not touched");
  // the action is registered by the feature: the key (Backquote), the label and the description; the verb has its spoken name
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [frasesServer], log: () => {} });
  const t = inst.join(0), s = new ClientSession(t, { features: [clienteLigero], view: { label() {}, bounce() {}, bubble() {} } });
  t.flush(); inst.tick(); t.flush();
  const a = s.features.actions().find((x) => x.id === "frases");
  assert.equal(a?.key, "Backquote", "the key still opens the panel");
  assert.ok(a && a.label.length > 0 && (a.describe ?? "").length > 0);
  assert.equal(frases.intents?.frase.spoken, "say a fixed phrase", "the agents' verb keeps its spoken name");
  // the page: the desktop bar goes through the filter; the touch bar and the phone menu read every action
  const main = leer("apps/plaza/main.ts");
  assert.match(main, /for \(const a of accionesDeLaBarra\(acts\)\)/);
  assert.match(main, /for \(const a of acts\.filter\(\(x\) => x\.feature !== "gestos"\)\)/, "touch keeps «Frases» as a chip (the top bar is not drawn on phones)");
  assert.match(leer("apps/plaza/frases.ts"), /id: "frases-abrir"/, "the top-bar button is built by the panel");
});

test("Tamaño de la interfaz: automatic / normal / large / very large, in both languages, default automatic", () => {
  const d = AJUSTES_MOTOR.find((x) => x.grupo === "interfaz" && x.id === "escala")!;
  assert.ok(d, "the setting exists");
  assert.equal(d.tipo, "eleccion"); assert.equal(d.defecto, "auto");
  assert.deepEqual(d.opciones?.map((o) => o.valor), ["auto", "normal", "grande", "muy-grande"]);
  assert.deepEqual(d.opciones?.map((o) => o.nombre), ["Automatic", "Normal", "Large", "Very large"]);
  assert.deepEqual(ES_OPCIONES["interfaz.escala"], { auto: "Automático", normal: "Normal", grande: "Grande", "muy-grande": "Muy grande" });
  const nombre = d.nombre as { en: string; es: string };
  assert.deepEqual([nombre.en, nombre.es], ["Interface size", "Tamaño de la interfaz"]);
  // the old slider stays (nobody loses what they chose) but is now the fine adjustment, and it is listed after the step
  const ids = AJUSTES_MOTOR.filter((x) => x.grupo === "interfaz").map((x) => x.id);
  assert.ok(ids.indexOf("escala") >= 0 && ids.indexOf("escala") < ids.indexOf("tamano"));
  assert.equal((AJUSTES_MOTOR.find((x) => x.id === "tamano")!.nombre as { en: string }).en, "Fine size adjustment");
});

test("Tamaño de la interfaz: stored like the other preferences; a bad value is refused; the old slider's value survives", () => {
  const datos = new Map<string, string>();
  const g = { leer: (k: string) => datos.get(k) ?? null, escribir: (k: string, t: string) => { datos.set(k, t); } };
  datos.set(CLAVE_GUARDADO, JSON.stringify({ v: 1, valores: { "interfaz.tamano": 125 } }));
  const mk = () => { const a = crearAjustes({ capacidades: crearCapacidades(leerNavegador({})), guardado: g, mundo: "plaza" }); assert.deepEqual(a.declarar(AJUSTES_MOTOR), []); return a; };
  const a = mk();
  assert.equal(a.get("interfaz.escala"), "auto", "nobody chose a step yet: automatic");
  assert.equal(a.get("interfaz.tamano"), 125, "what the person had chosen with the slider is kept");
  const aplicado: unknown[] = []; a.alAplicar("interfaz.escala", (v) => { aplicado.push(v); });
  a.aplicarTodo();
  assert.deepEqual(aplicado, ["auto"], "applied once before the first frame (menu-ajustes.ts)");
  assert.equal(a.set("interfaz.escala", "muy-grande").ok, true);
  assert.equal(a.set("interfaz.escala", "enorme").ok, false, "a value that is not a step is refused with the reason");
  assert.equal(a.get("interfaz.escala"), "muy-grande");
  assert.deepEqual(aplicado, ["auto", "muy-grande"]);
  assert.equal(mk().get("interfaz.escala"), "muy-grande", "it is still there after a reload");
});

test("Tamaño de la interfaz: the page's CSS and escala-interfaz.ts agree; one custom property zooms the HUD; auto is by size, never by browser", () => {
  const html = leer("apps/plaza/index.html");
  assert.match(html, /--ui: calc\(var\(--ui-modo\) \* var\(--ui-fino\)\)/, "one variable, --ui, is what the HUD zooms by");
  assert.match(html, /body > :not\(canvas\):not\(#joy\):not\(#web-capa\) \{ zoom: var\(--ui\); \}/);
  for (const [k, f] of Object.entries(ESCALAS)) assert.match(html, new RegExp(`:root\\[data-ui="${k}"\\] \\{ --ui-modo: ${f}; \\}`), `step ${k}`);
  for (const a of AUTO) assert.match(html, new RegExp(`@media \\(min-width: ${a.ancho}px\\) and \\(min-height: ${a.alto}px\\) \\{ :root:not\\(\\[data-ui\\]\\), :root\\[data-ui="auto"\\] \\{ --ui-modo: ${a.factor}; \\} \\}`), `auto ${a.ancho}`);
  const regla = html.slice(html.indexOf("--ui-modo: 1; --ui-fino"), html.indexOf(":root[data-ui=\"muy-grande\"]"));
  assert.doesNotMatch(regla, /userAgent|chrome|firefox|safari|brave|webkit/i, "decided by size, never by a browser's name");
  assert.deepEqual(AUTO.map((a) => a.factor), [1.5, 1.25], "biggest first");
  // what a person sees at the usual sizes
  const f = (e: Parameters<typeof factorDe>[0], w: number, h: number) => factorDe(e, w, h);
  assert.equal(f("auto", 2560, 1440), 1.25, "a 1440p screen");
  assert.equal(f("auto", 1920, 1080), 1); assert.equal(f("auto", 1280, 720), 1); assert.equal(f("auto", 390, 844), 1); assert.equal(f("auto", 844, 390), 1);
  assert.equal(f("auto", 3840, 2160), 1.5); assert.equal(f("auto", 2560, 800), 1, "a wide but short window does not grow");
  assert.equal(f("normal", 2560, 1440), 1); assert.equal(f("grande", 390, 844), 1.25); assert.equal(f("muy-grande", 390, 844), 1.5);
  assert.equal(escalaValida("grande"), "grande"); assert.equal(escalaValida("rara"), "auto"); assert.equal(escalaValida(undefined), "auto");
  // the settings page writes the step on <html> and the fine slider in --ui-fino; nothing else sets --ui
  const aj = leer("apps/plaza/menu-ajustes.ts");
  assert.match(aj, /a\.alAplicar\("interfaz\.escala", \(v\) => \{ html\.dataset\.ui = escalaValida\(v\); \}\);/);
  assert.match(aj, /setProperty\("--ui-fino"/);
  assert.doesNotMatch(aj, /setProperty\("--ui"/);
});

test("Impulso: its own inline icon, in the house style, on the phone button and in the «…» menu; no other button wears it", () => {
  assert.equal(ICONO_IMPULSO, "arrow-fat-lines-right");
  const [d] = pathsIcono(ICONO_IMPULSO);
  assert.ok(d && d.startsWith("M237.66,122.34"), "the Phosphor regular path, copied as the other house icons are");
  const svg = icono(ICONO_IMPULSO, 26);
  assert.match(svg, /^<svg class="icono" xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 256 256" width="26" height="26" fill="currentColor" aria-hidden="true" focusable="false"><path d="[^"]+"\/><\/svg>$/, "inline, like the neighbours");
  assert.doesNotMatch(svg, /<img|href=|url\(/, "no external asset");
  // it is nobody else's glyph: not the wiring's lightning, not Saltar's arrow, not the «hand» every unknown action falls back to
  for (const otro of ["lightning", "arrow-up", "hand-pointing", "hand-waving", "music-notes", "hand-grabbing"]) assert.notDeepEqual(pathsIcono(otro), [d], `not ${otro}`);
  const menu = entradasDelMenu([{ id: "saludar", label: "Saludar" }, { id: "impulso", label: "Impulso" }, { id: "soltar", label: "Soltar" }], []);
  assert.equal(menu.find((e) => e.id === "impulso")?.icono, ICONO_IMPULSO, "the «…» menu: not the hand every unknown action gets");
  assert.equal(menu.find((e) => e.id === "saltar")?.icono, "arrow-up", "Saltar keeps its own");
  const m = leer("apps/plaza/movil.ts");
  assert.match(m, /id: "impulso-toque", clase: "tocable", html: icono\(ICONO_IMPULSO, 26\)/);
  assert.doesNotMatch(m, /icono\("lightning"/, "the dash no longer wears the wiring's lightning");
});

test("Minimap on touch: its compass and magnifier are 44 px boxes (pointer: coarse), the folded phone map keeps only the N, the search box is a touch target", () => {
  const tema = leer("apps/plaza/tema.css");
  const bloque = tema.slice(tema.indexOf("@media (pointer: coarse) {\n  #minimapa #minimapa-norte"));
  const regla = bloque.slice(0, bloque.indexOf("\n}\n"));
  assert.match(regla, /#minimapa #minimapa-norte, #minimapa #minimapa-filtro \{ width: 44px; height: 44px;/, "both buttons, 44 × 44");
  assert.match(regla, /#minimapa #minimapa-filtro \{ left: -8px; bottom: -8px; \}/, "the lower-left one tucks into the square's empty corner");
  assert.match(tema, /#minimapa #minimapa-norte \{[^}]*width: 24px; height: 24px;/, "with a mouse the north keeps its small N disc");
  assert.match(tema, /#minimapa #minimapa-filtro \{[^}]*width: 26px; height: 26px;/, "and the magnifier its small round look");
  assert.match(regla, /#minimapa #minimapa-norte \{ background: radial-gradient\(circle closest-side, var\(--n-ambar\) 0 10px/, "on touch the north stays an amber disc, so its dark N still reads");
  // the picture stays the small ring: the 44 px box paints a 28 px disc (radius 14), the rest is only touchable air
  assert.match(regla, /radial-gradient\(circle closest-side, var\(--n-fondo\) 0 12\.5px, var\(--n-ambar\) 13px 14px, transparent 14\.5px\)/);
  // a phone's folded minimap is ONE 62 px target: only the small N is drawn there, so nothing new covers the 360 × 640 map
  const movil = leer("apps/plaza/movil.css");
  assert.match(movil, /#minimapa \.norte \{ width: 20px !important; height: 20px !important;/, "the N stays on the folded phone minimap (the owner could not find north on a phone)");
  assert.match(movil, /#minimapa \.filtro-boton \{ display: none !important; \}/);
  assert.match(movil, /#minimapa canvas \{ width: 62px !important; height: 62px !important;/);
  assert.match(leer("apps/plaza/mapa.css"), /@media \(pointer: coarse\) \{ #mapa-buscar \{ min-height: 44px; font-size: 16px; \} \}/);
  // the browser check counts the map's buttons on touch and covers the small phones and a touch screen with the desktop layout
  const tool = leer("tools/hud-solapes.mjs");
  for (const n of ["movil-320x568", "movil-568x320", "tactil-escritorio-1280x720"]) assert.ok(tool.includes(n), n);
  assert.match(tool, /\(tactil \|\| !x\.e\.closest\("#minimapa"\)\)/);
  // landscape phones: the chat never grows over the stick's ghost
  assert.match(movil, /body #chat \{ left: 50%; transform: translateX\(-50%\); bottom: calc\(var\(--sb\) \+ 10px\); width: min\(300px, calc\(100vw - 2 \* \(var\(--sl\) \+ 34px \+ 120px \+ 8px\)\)\); \}/);
});
