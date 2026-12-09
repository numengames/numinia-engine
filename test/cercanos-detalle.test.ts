import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
fijarIdioma("es");
import { crearRegistro, type Marcador } from "../packages/client/src/mapa.ts";
import { filasCercanas, firmaFilas } from "../packages/client/src/cercanos-lista.ts";

// V4 + P4b: an AI's row in «Lo cercano» carries the same words the map's marker detail says (what it is, its model, what it can do).
const reg = crearRegistro();
const yo = { x: 0, z: 0 };
const detalle = "Es una IA, no una persona. Modelo pequeño. Está activa. Puede: hablar y moverse.";
const ia: Marcador = { id: "p9", tipo: "agente", nombre: "Lía · IA", x: 0, z: -8, detalle };

test("an AI's row copies the marker's detail; a marker without one has an empty detail", () => {
  const [a] = filasCercanas([ia], yo, 0, reg);
  assert.equal(a.detalle, detalle);
  assert.match(a.detalle, /^Es una IA/);
  const [b] = filasCercanas([{ id: "o1", tipo: "objeto", nombre: "Banco", x: 0, z: -3 }], yo, 0, reg);
  assert.equal(b.detalle, "");
});

test("the detail is part of what is rewritten: a changed card (the AI falls asleep) changes the list's signature", () => {
  const a = filasCercanas([ia], yo, 0, reg), b = filasCercanas([{ ...ia, detalle: detalle.replace("Está activa", "Ahora duerme") }], yo, 0, reg);
  assert.notEqual(firmaFilas(a), firmaFilas(b));
  assert.equal(firmaFilas(a), firmaFilas(filasCercanas([ia], yo, 0, reg)));
});
