// Errors that say how to fix (ERR1): one test per fixed message. Each must carry (a) the path in the file, (b) what was found,
// (c) what is allowed and, for a typo, (d) the closest valid word. The reader decides nothing new: only the text is asserted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validarEntorno } from "../features/entorno/esquema.ts";
import { leerPeces } from "../features/pesca/esquema.ts";
import { leerNaturaleza } from "../features/naturaleza/esquema.ts";
import { leerEspacioBase } from "../features/espaciobase/esquema.ts";
import { leerFunciones } from "../features/funciones/esquema.ts";
import { leerDesde } from "../features/franjas/esquema.ts";
import { leerSucesos } from "../features/sucesos/esquema.ts";
import { leerEspacios } from "../features/espacios/esquema.ts";
import { leerWebMundo } from "../features/web/feature.ts";
import { leerEnlace } from "../features/dardos/enlace.ts";
import { leerMision } from "../features/misiones/formato.ts";
import { ESQUEMA_AVATARES_MUNDO, leerAvataresMundo } from "../packages/server/src/avatares-mundo.ts";
import { leerCondiciones, validarCondiciones } from "../packages/server/src/condiciones.ts";
import { leerMundo } from "../packages/server/src/mundo.ts";
import { leerAgentes } from "../packages/server/src/aventura.ts";

type Issues = { ok: boolean; issues?: { path: string; message: string }[] };
/** The message of the issue at `path` (the whole line `path: message`), or fails listing what there was. */
function en(r: Issues, path: string): string {
  const i = (r.issues ?? []).find((x) => x.path === path);
  assert.ok(i, `no issue at ${path}; got: ${(r.issues ?? []).map((x) => x.path).join(", ") || "(accepted)"}`);
  return `${i.path}: ${i.message}`;
}
const problema = (l: { path: string; message: string }[], path: string) => en({ ok: false, issues: l }, path);

// ---- unknown key → the closest valid key ----
test("pesca.json: an unknown key says the valid ones and the closest (file and fish level)", () => {
  const f = en(leerPeces({ peces: [{ id: "a", nombre: "A", rareza: "comun", peso: 5, cm: [1, 2] }], sitio: [] }), "pesca.sitio");
  assert.match(f, /las claves son: sitios, peces, notas/);
  assert.match(f, /¿quisiste decir «sitios»\?/);
  const p = en(leerPeces({ peces: [{ id: "a", nombre: "A", rareza: "comun", peso: 5, cm: [1, 2], colour: "#000000" }] }), "pesca.peces[0].colour");
  assert.match(p, /¿quisiste decir «color»\?/);
});

test("naturaleza.json: an unknown key (file, densidad, fauna) names the closest valid one", () => {
  assert.match(en(leerNaturaleza({ semila: 3 }), "naturaleza.semila"), /las claves son: .*semilla.*¿quisiste decir «semilla»\?/);
  assert.match(en(leerNaturaleza({ densidad: { arbol: 1 } }), "naturaleza.densidad.arbol"), /«arboles»/);
  assert.match(en(leerNaturaleza({ fauna: { activo: true } }), "naturaleza.fauna.activo"), /las claves son: activa, densidad, especies\); ¿quisiste decir «activa»\?/);
});

test("espacio-base.json and funciones.json: an unknown key names the closest valid one", () => {
  assert.match(en(leerEspacioBase({ semila: 3 }), "espacio-base.semila"), /¿quisiste decir «semilla»\?/);
  assert.match(en(leerFunciones({ pesc: true }), "funciones.pesc"), /las claves son: normas, dardos, pesca, cerradura, teletransporte, frases\); ¿quisiste decir «pesca»\?/);
});

test("franjas.desde and dardos.json enlace: an unknown key names the closest valid one", () => {
  const r = leerDesde({ dia2: 7 });
  assert.match(en(r, "franjas.desde.dia2"), /the bands are amanecer, dia, ocaso, noche; did you mean "dia"\?/);
  assert.match(en(leerEnlace({ enlace: { servido: "wss://a.example/ws" } }) as Issues, "enlace.servido"), /solo servidor, diana y nombre\); ¿quisiste decir «servidor»\?/);
});

test("mision/pnj/cosa: an unknown field names the closest valid one", () => {
  const r = leerMision({ formato: "mision@1", id: "m1", titulos: "x", pasos: [] });
  assert.match(en(r, "titulos"), /aquí van: formato, id, titulo, .*¿quisiste decir «titulo»\?/);
});

// ---- wrong `schema` string → what was found ----
test("a wrong `schema` says what the file has (pesca, naturaleza, espacio-base, funciones, entorno)", () => {
  assert.match(en(leerPeces({ schema: "numinia-engine/pesca@2", peces: [] }), "pesca.schema"), /debe ser "numinia-engine\/pesca@1".*encontrado: "numinia-engine\/pesca@2"/);
  assert.match(en(leerNaturaleza({ schema: "x" }), "naturaleza.schema"), /debe ser "numinia-engine\/naturaleza@1".*encontrado: "x"/);
  assert.match(en(leerEspacioBase({ schema: "x" }), "espacio-base.schema"), /encontrado: "x"/);
  assert.match(en(leerFunciones({ schema: "x" }), "funciones.schema"), /encontrado: "x"/);
  assert.match(en(validarEntorno({ schema: "numinia-engine/entorno@2" }), "entorno.schema"), /encontrado: "numinia-engine\/entorno@2"/);
});

test("sucesos.json, espacios.json, web.json: a wrong `schema` says what the file has", () => {
  assert.match(problema(leerSucesos({ schema: "v2", sucesos: [] }).problemas, "sucesos.schema"), /numinia-engine\/sucesos@1.*encontrado: "v2"/);
  assert.match(problema(leerEspacios({ schema: "v2", espacios: [] }).problemas, "espacios.schema"), /numinia-engine\/espacios@1.*encontrado: "v2"/);
  assert.match(problema(leerWebMundo({ schema: "v2" }).problemas, "web.schema"), /numinia-engine\/web@1.*encontrado: "v2"/);
});

// ---- enum typo → allowed list + found + closest ----
test("pesca.json rareza: lists the allowed ones, the value and the closest", () => {
  const m = en(leerPeces({ peces: [{ id: "a", nombre: "A", rareza: "raro", peso: 5, cm: [1, 2] }] }), "pesca.peces[0].rareza");
  assert.match(m, /una de: comun, rara, legendaria; encontrado: "raro"; ¿quisiste decir «rara»\?/);
});

test("naturaleza.json paleta/estacion: lists the allowed ones, the value and the closest (otoño → otono)", () => {
  assert.match(en(leerNaturaleza({ estacion: "otoño" }), "naturaleza.estacion"), /"verano", "otono", "primavera".*encontrado: "otoño"; ¿quisiste decir «otono»\?/);
});

test("naturaleza.json fauna.especies: a typo in an id names the closest id of the table", () => {
  const m = en(leerNaturaleza({ fauna: { especies: ["luciernaga-ambr"] } }, ["luciernaga-ambar", "mariposa-rele"]), "naturaleza.fauna.especies");
  assert.match(m, /los ids son: luciernaga-ambar, mariposa-rele; ¿quisiste decir «luciernaga-ambar»\?/);
});

test("entorno.json: a bad number / boolean / enum says the range, what was found and the closest word", () => {
  assert.match(en(validarEntorno({ sol: { altura: "alto" } }), "entorno.sol.altura"), /expected a finite number between -90 and 90; found: "alto"/);
  assert.match(en(validarEntorno({ sol: { altura: 999 } }), "entorno.sol.altura"), /out of range \[-90, 90\]; found: 999/);
  assert.match(en(validarEntorno({ hora: { mueveElSol: "si" } }), "entorno.hora.mueveElSol"), /expected boolean \(true or false\); found: "si"/);
  assert.match(en(validarEntorno({ cielo: { tipo: "degradada" } }), "entorno.cielo.tipo"), /expected one of: atmosfera, degradado, color; found: "degradada"; did you mean "degradado"\?/);
  assert.match(en(validarEntorno({ vuelo: "todo" }), "entorno.vuelo"), /encontrado: "todo"; ¿quisiste decir «todos»\?/);
  assert.match(en(validarEntorno({ camara: { inicio: "primer" } }), "entorno.camara.inicio"), /encontrado: "primer"; ¿quisiste decir «primera»\?/);
});

// ---- out of range / wrong type → found ----
test("espacio-base.json agentes and pesca.json numbers: the range and the value found", () => {
  assert.match(en(leerEspacioBase({ agentes: 9 }), "espacio-base.agentes"), /de 0 a 5.*encontrado: 9/);
  assert.match(en(leerPeces({ peces: [{ id: "a", nombre: "A", rareza: "comun", peso: "5", cm: [1, 2] }] }), "pesca.peces[0].peso"), /entre 0,01 y 1000.*encontrado: "5"/);
  assert.match(en(leerNaturaleza({ semilla: 1.5 }), "naturaleza.semilla"), /entero entre 0 y 2147483647.*encontrado: 1.5/);
  assert.match(en(leerFunciones({ pesca: "si" }), "funciones.pesca"), /true o false.*encontrado: "si"/);
});

test("sucesos.json: the path points at the wrong key (x or z), and the value found is shown", () => {
  const ev = { id: "lluvia", nombre: "Lluvia", x: 0, z: 0, anuncio: "Hola", duracion: 120, recompensa: { texto: "ok" } };
  assert.match(problema(leerSucesos({ sucesos: [{ ...ev, x: "0" }] }).problemas, "sucesos.sucesos[0].x"), /falta «x» o no es un número; encontrado: "0"/);
  assert.match(problema(leerSucesos({ sucesos: [{ ...ev, duracion: 1.5 }] }).problemas, "sucesos.sucesos[0].duracion"), /entero de 1 a 3600; encontrado: 1.5/);
  assert.match(problema(leerSucesos({ sucesos: [5] }).problemas, "sucesos.sucesos[0]"), /cada evento es un objeto.*encontrado: 5/);
});

test("sucesos.json: a `siguiente` that names no event lists the events and the closest", () => {
  const ev = { id: "lluvia", nombre: "Lluvia", x: 0, z: 0, anuncio: "Hola", duracion: 120, recompensa: { texto: "ok" }, siguiente: [{ id: "lluvai" }] };
  assert.match(problema(leerSucesos({ sucesos: [ev] }).problemas, "sucesos.sucesos[0].siguiente[0].id"), /los eventos son: lluvia; ¿quisiste decir «lluvia»\?/);
});

test("espacios.json and web.json: the path points at the wrong key and the value found is shown", () => {
  const sp = { id: "rincon", nombre: "R", x: 0, z: 0 };
  assert.match(problema(leerEspacios({ espacios: [{ ...sp, z: undefined }] }).problemas, "espacios.espacios[0].z"), /falta «z» o no es un número; encontrado: nada/);
  assert.match(problema(leerEspacios({ espacios: [{ ...sp, radio: 99 }] }).problemas, "espacios.espacios[0].radio"), /de 2 a 60 metros.*encontrado: 99/);
  assert.match(problema(leerEspacios({ espacios: [{ ...sp, tope: "20" }] }).problemas, "espacios.espacios[0].tope"), /entero de 0 a 40.*encontrado: "20"/);
  assert.match(problema(leerWebMundo({ dominios: ["numinia.org"], pantallas: [{ id: "p", url: "https://numinia.org", titulo: "T", x: 0 }] }).problemas, "web.pantallas[0].z"), /falta «z» o no es un número; encontrado: nada/);
});

test("mision.json: a bad step type, number and id show the allowed values and what was found", () => {
  const paso = { id: "p1", tipo: "llega_a", texto: "ve", x: 0, z: 0, lugar: "plaza" };
  const M = (p: object) => leerMision({ formato: "mision@1", id: "m1", titulo: "T", descripcion: "d", pasos: [{ ...paso, ...p }] });
  assert.match(en(M({ tipo: "llega" }), "pasos[0].tipo"), /uno de: llega_a, habla_con.*encontrado: "llega"; ¿quisiste decir «llega_a»\?/);
  assert.match(en(M({ x: 99999 }), "pasos[0].x"), /un número entre -2000 y 2000; encontrado: 99999/);
  assert.match(en(leerMision({ formato: "mision@2" }), "formato"), /debe ser "mision@1".*encontrado: "mision@2"/);
});

test("condiciones.json: formato, capa and tipo show what was found and the closest valid word", () => {
  const capa = { capa: "casa", version: "1", puntos: [{ id: "uso", titulo: "T", texto: "x", obligatorio: true }] };
  const issues = (o: unknown) => { const r = validarCondiciones(o); return r.ok ? [] : r.issues; };
  assert.ok(issues({ formato: "condiciones@2", capas: [capa] }).some((i) => /^formato: debe ser condiciones@1; encontrado: "condiciones@2"$/.test(i)));
  assert.ok(issues({ formato: "condiciones@1", capas: [{ ...capa, capa: "Casa" }] }).some((i) => /^capas\[0\]\.capa: una de casa, comunidad; encontrado: "Casa"; ¿quisiste decir «casa»\?$/.test(i)));
  assert.ok(issues({ formato: "condiciones@1", capas: [{ ...capa, puntos: [{ ...capa.puntos[0], tipo: "dato" }] }] }).some((i) => /puntos\[0\]\.tipo: .*encontrado: "dato"; ¿quisiste decir «datos»\?$/.test(i)));
  assert.ok(issues({ formato: "condiciones@1", capas: [{ ...capa, puntos: [{ ...capa.puntos[0], obligatorio: "si" }] }] }).some((i) => /puntos\[0\]\.obligatorio: verdadero o falso; encontrado: "si"$/.test(i)));
});

test("avatares.json: a wrong schema, id and licence show what was found; a wrong-case licence names the right one", () => {
  const sin = () => null;
  const lee = (a: unknown) => leerAvataresMundo({ schema: ESQUEMA_AVATARES_MUNDO, avatares: [a] }, sin).problemas;
  assert.match(problema(leerAvataresMundo({ schema: "x", avatares: [] }, sin).problemas, "avatares.json.schema"), /encontrado: "x"/);
  assert.match(problema(lee({ id: "Mi Avatar" }), "avatares[0].id"), /a-z0-9-.*encontrado: "Mi Avatar"/);
  assert.match(problema(lee({ id: "a", nombre: "A", sha256: "a".repeat(64), licencia: "cc0" }), "avatares[0].licencia"), /«CC0» o «CC-BY-4.0».*encontrado: "cc0"; ¿quisiste decir «CC0»\?/);
});

// ---- broken JSON → engine message + the usual cause ----
test("a broken JSON file (world folder, condiciones.json, agentes/) says the line and the usual cause", () => {
  const dir = mkdtempSync(join(tmpdir(), "err1-"));
  const coma = '{\n  "semilla": 3,\n}\n';
  writeFileSync(join(dir, "naturaleza.json"), coma);
  const log: string[] = [];
  assert.equal(leerMundo(dir, (l) => log.push(l))("naturaleza.json"), undefined);
  assert.match(log[0], /naturaleza\.json no es JSON válido \(.*line 3 column 1\); pista: sobra la coma antes de } o \]/);
  writeFileSync(join(dir, "naturaleza.json"), "{'semilla': 3}");
  leerMundo(dir, (l) => log.push(l))("naturaleza.json");
  assert.match(log[1], /pista: JSON pide comillas dobles/);
  writeFileSync(join(dir, "condiciones.json"), coma);
  assert.match(leerCondiciones(dir).problemas[0], /^condiciones\.json: JSON roto \(.*line 3 column 1\); pista: sobra la coma/);
  assert.match(leerAgentes([{ fichero: "agentes/x.json", texto: coma }]).problemas[0], /^agentes\/x\.json: JSON roto \(.*pista: sobra la coma/);
});
