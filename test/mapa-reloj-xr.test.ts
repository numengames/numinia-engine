// J13c: the map's clock keeps the DATA (markers, where you are) following the world inside a headset while the 2D DRAWING stays stopped, so the VR panel's
// «Lo cercano» rows and minimap do not freeze at what the map knew when you entered. Pure logic: the clock's one look (`vueltaDelMapa`) with the real
// source gathering and the VR rows over it; no browser, no headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reunir, vueltaDelMapa, vrNecesitaMapa, crearRegistro, type Marcador, type Fuente } from "../packages/client/src/mapa.ts";
import { filasCercanas } from "../packages/client/src/cercanos-lista.ts";
import { filasVR } from "../apps/plaza/cerca-vr-logica.ts";
import { miniVR } from "../apps/plaza/minimapa-vr-logica.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

fijarIdioma("es");
const reg = crearRegistro();
const marc = (id: string, tipo: string, nombre: string, x: number, z: number): Marcador => ({ id, tipo, nombre, x, z });

/** The page's side of the clock, reduced to what the clock touches: where you are, the markers it last read, how often it drew. */
function paginaDeJuguete() {
  const fuentes = new Map<string, Fuente>();
  const otra = { x: 10, z: 0 }; // the other person, who walks
  const yo = { x: 0, z: 0 };
  let ultimos: Marcador[] = [], dibujos = 0, lecturas = 0;
  fuentes.set("tu", () => [marc("tu", "tu", "Tú", yo.x, yo.z)]);
  fuentes.set("gente", () => [marc("p7", "persona", "Ana", otra.x, otra.z)]);
  const vuelta = (xr: boolean, oculta = false) => vueltaDelMapa({
    oculta, xr, mirar: () => true,
    leer: () => { lecturas++; ultimos = reunir(fuentes).marcadores; },
    dibujar: () => { dibujos++; },
  });
  return { vuelta, otra, yo, fuentes, marcadores: () => ultimos, dibujos: () => dibujos, lecturas: () => lecturas };
}

test("in a headset the markers keep updating while the 2D draw stays stopped", () => {
  const p = paginaDeJuguete();
  assert.equal(p.vuelta(false), "completa", "on a screen: read and draw");
  assert.equal(p.dibujos(), 1);
  assert.equal(p.marcadores().find((m) => m.id === "p7")!.x, 10);
  p.otra.x = 4; // the other person walks while you are in VR
  for (let i = 0; i < 5; i++) assert.equal(p.vuelta(true), "datos");
  assert.equal(p.dibujos(), 1, "nothing is drawn in XR");
  assert.equal(p.lecturas(), 6, "but every look read the markers");
  assert.equal(p.marcadores().find((m) => m.id === "p7")!.x, 4, "the map knows where they are now, not where they were when you entered");
});

test("the VR rows and the VR minimap follow the markers: a walk changes the sentence and the point, a still world does not", () => {
  const p = paginaDeJuguete();
  p.vuelta(false); // the page was on a screen, then VR began: the next looks are XR looks
  const frase = () => filasVR(filasCercanas(p.marcadores(), p.yo, 0, reg)).find((f) => f.id === "p7")!.texto;
  const punto = () => miniVR({ marcadores: p.marcadores(), tipo: (t) => reg.tipo(t), yo: { ...p.yo, yaw: 0 }, gira: false, radioM: 30 }).puntos.find((q) => q.id === "p7")!;
  const antes = frase(), puntoAntes = punto();
  p.vuelta(true);
  assert.equal(frase(), antes, "a still world gives the very same sentence (the panel does not repaint)");
  assert.deepEqual(punto(), puntoAntes, "and the very same point");
  p.otra.x = 3;
  p.vuelta(true);
  assert.notEqual(frase(), antes, "they came closer: «a 10 m» is no longer true");
  assert.match(frase(), /a 3 m/);
  assert.notDeepEqual(punto(), puntoAntes);
  assert.equal(p.dibujos(), 1, "still no 2D draw");
});

test("you are the other source: your own steps in XR move the markers too", () => {
  const p = paginaDeJuguete();
  p.yo.x = 6; p.vuelta(true);
  assert.deepEqual(p.marcadores().find((m) => m.id === "tu"), marc("tu", "tu", "Tú", 6, 0));
});

test("a hidden tab does nothing, with or without a headset; no place yet reads nothing", () => {
  const p = paginaDeJuguete();
  assert.equal(p.vuelta(false, true), "oculta");
  assert.equal(p.vuelta(true, true), "oculta");
  assert.equal(p.lecturas(), 0); assert.equal(p.dibujos(), 0);
  let leyo = false;
  assert.equal(vueltaDelMapa({ oculta: false, xr: true, mirar: () => false, leer: () => { leyo = true; }, dibujar: () => { leyo = true; } }), "sin-yo");
  assert.equal(leyo, false);
});

test("apps/plaza/mapa.ts runs its clock through vueltaDelMapa and its drawing step never reads the XR flag", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../apps/plaza/mapa.ts", import.meta.url), "utf8");
  assert.match(src, /vueltaDelMapa\(\{ oculta: document\.hidden, xr,/);
  assert.doesNotMatch(src, /if \(xr \|\| document\.hidden\)/, "the old early return that froze the data is gone");
});

// ---- J13d: the read happens only while someone reads ----

test("vrNecesitaMapa: only an open VR menu on «Lo cercano» or «Mapa» reads the markers", () => {
  assert.equal(vrNecesitaMapa({ abierto: true, vista: "cercanos" }), true);
  assert.equal(vrNecesitaMapa({ abierto: true, vista: "mapa" }), true);
  for (const v of ["tu", "gente", "bolsa", "misiones", "construir", "ajustes", "chat", "avisos", "obra"]) assert.equal(vrNecesitaMapa({ abierto: true, vista: v }), false, `section ${v} does not read markers`);
  assert.equal(vrNecesitaMapa({ abierto: false, vista: "cercanos" }), false, "a closed menu reads nothing, whatever section it last showed");
  assert.equal(vrNecesitaMapa(undefined), false); assert.equal(vrNecesitaMapa(null), false);
});

test("in a headset with nobody reading, a look reads nothing and only watches the destination; on a screen the flag changes nothing", () => {
  let vigias = 0, lecturas = 0, dibujos = 0;
  const mirada = (xr: boolean, leerEnXR?: boolean) => vueltaDelMapa({ oculta: false, xr, leerEnXR, mirar: () => true, leer: () => { lecturas++; }, dibujar: () => { dibujos++; }, vigilar: () => { vigias++; } });
  for (let i = 0; i < 5; i++) assert.equal(mirada(true, false), "quieta");
  assert.equal(lecturas, 0, "nothing read: no one is looking at the markers");
  assert.equal(dibujos, 0);
  assert.equal(vigias, 5, "only the destination watch ran");
  assert.equal(mirada(true, true), "datos", "the menu opened on a section with markers: read at once, still not drawn");
  assert.equal(lecturas, 1); assert.equal(dibujos, 0);
  assert.equal(mirada(true), "datos", "no flag given = the J13c behaviour (reads)");
  assert.equal(mirada(false, false), "completa", "on a screen the flag is ignored: read and draw");
  assert.equal(lecturas, 3); assert.equal(dibujos, 1);
  assert.equal(vueltaDelMapa({ oculta: true, xr: true, leerEnXR: false, mirar: () => true, leer: () => { lecturas++; }, dibujar: () => {}, vigilar: () => { vigias++; } }), "oculta");
  assert.equal(vigias, 5, "a hidden tab does not even watch");
});

test("the first reader after a quiet spell gets one read first (stale → fresh on open); the closed spell leaves the data as it was", () => {
  const p = paginaDeJuguete();
  p.vuelta(false); // on a screen: the map knows B at x = 10
  p.otra.x = 4;    // B walks while the menu is closed in the headset: the look reads nothing
  let rancio = false, lecturas = 0;
  const look = (leerEnXR: boolean) => { const h = vueltaDelMapa({ oculta: false, xr: true, leerEnXR, mirar: () => true, leer: () => { lecturas++; rancio = false; p.vuelta(true); }, dibujar: () => {} }); if (h === "quieta") rancio = true; return h; };
  for (let i = 0; i < 3; i++) look(false);
  assert.equal(lecturas, 0);
  assert.equal(p.marcadores().find((m) => m.id === "p7")!.x, 10, "closed: the stored markers are the old ones (that is the saving)");
  assert.equal(rancio, true, "and the page knows they are old");
  // the menu opens: the accessor reads first when old (what apps/plaza/mapa.ts `fresco` does), so the first paint is right
  if (rancio) { lecturas++; rancio = false; p.vuelta(true); }
  assert.equal(p.marcadores().find((m) => m.id === "p7")!.x, 4, "fresh at the first paint");
  look(true); assert.equal(rancio, false);
});

test("apps/plaza/mapa.ts wires the gate: the VR menu decides, the accessors refresh a stale read, the destination is still watched", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../apps/plaza/mapa.ts", import.meta.url), "utf8");
  assert.match(src, /leerEnXR: vrNecesitaMapa\(h\.view\.vr\.menu\)/);
  assert.match(src, /vigilar: vigilarDestino/);
  for (const acc of ["marcadores", "contar", "contarTodos", "fallos"]) assert.match(src, new RegExp(`${acc}: \\(\\)[^\\n]*\\{ fresco\\(\\);`), `${acc}() refreshes a stale read`);
  assert.match(src, /const fresco = \(\): void => \{ if \(rancio && !document\.hidden\)/);
});
