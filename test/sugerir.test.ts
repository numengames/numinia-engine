// sugerir / encontrado / explicarJson: the pure helpers that make a world-file error say how to fix it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { distancia, encontrado, explicarJson, quisisteDecir, sugerir } from "../packages/core/src/index.ts";

test("distancia: insert, delete and replace cost 1 each", () => {
  assert.equal(distancia("semilla", "semilla"), 0);
  assert.equal(distancia("semila", "semilla"), 1);
  assert.equal(distancia("sitio", "sitios"), 1);
  assert.equal(distancia("pescas", "peces"), 2);
  assert.equal(distancia("", "abc"), 3);
});

test("sugerir: the closest valid key within 2 edits, never the same word, null when nothing is near", () => {
  const claves = ["activa", "semilla", "tamano", "plaza", "paleta"];
  assert.equal(sugerir("semila", claves), "semilla");
  assert.equal(sugerir("palta", claves), "paleta");
  assert.equal(sugerir("tamaño", claves), "tamano", "accents are ignored");
  assert.equal(sugerir("SEMILLA", claves), "semilla", "a wrong case is a typo too");
  assert.equal(sugerir("semilla", claves), null, "a valid key is not a typo of itself");
  assert.equal(sugerir("zzzzzz", claves), null);
  assert.equal(sugerir("semila", [], 2), null);
  assert.equal(sugerir("semila", claves, 0), null, "max 0 allows no edit");
});

test("quisisteDecir: ready to append to a message (Spanish by default, English on request); empty when no suggestion", () => {
  assert.equal(quisisteDecir("semila", ["semilla"]), "; ¿quisiste decir «semilla»?");
  assert.equal(quisisteDecir("semila", ["semilla"], true), '; did you mean "semilla"?');
  assert.equal(quisisteDecir("zzzzzz", ["semilla"]), "");
  assert.equal(quisisteDecir(42, ["semilla"]), "", "a non-text value has no suggestion");
  assert.equal(quisisteDecir(undefined, ["semilla"]), "");
});

test("encontrado: shows what the file says, short, never throws", () => {
  assert.equal(encontrado("alto"), '; encontrado: "alto"');
  assert.equal(encontrado(1.5), "; encontrado: 1.5");
  assert.equal(encontrado(null), "; encontrado: null");
  assert.equal(encontrado(undefined), "; encontrado: nada");
  assert.equal(encontrado([1, 2, 3]), "; encontrado: una lista de 3");
  assert.equal(encontrado({ a: 1 }), "; encontrado: un objeto");
  assert.equal(encontrado(undefined, true), "; found: nothing");
  assert.equal(encontrado("x".repeat(100)).length, "; encontrado: ".length + 38, "long values are cut");
  assert.match(encontrado(Symbol("s")) + "", /encontrado/);
});

function roto(texto: string): string {
  try { JSON.parse(texto); } catch (e) { return explicarJson(texto, e); }
  throw new Error("expected broken JSON");
}

test("explicarJson: keeps the engine's message (line, column) and adds the usual cause", () => {
  assert.match(roto('{\n  "a": 1,\n}'), /line 3 column 1.*pista: sobra la coma/);
  assert.match(roto('{"a": [1, 2,]}'), /pista: sobra la coma/);
  assert.match(roto("{'a': 1}"), /pista: JSON pide comillas dobles/);
  assert.match(roto(""), /pista: el fichero está vacío/);
  assert.match(roto('{"a": 1'), /pista: el fichero acaba antes de tiempo|pista: falta una coma/);
  assert.match(roto('{"a" 1}'), /pista: falta el signo « : »/);
  assert.match(roto('{"a": undefined}'), /pista: JSON no admite undefined/);
  assert.equal(explicarJson("", new Error("boom")), "boom; pista: el fichero está vacío: escribe al menos { }");
  assert.equal(explicarJson("{}", new Error("boom")), "boom", "no hint when the cause is not a known slip");
  assert.equal(explicarJson("{}", "plain"), "plain");
});
