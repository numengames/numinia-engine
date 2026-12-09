// V4: the nearby list's arithmetic (packages/client/src/cercanos-lista.ts): what is listed, in which order, what each row says and
// can do, and when the list needs rewriting. No DOM: the page piece (apps/plaza/cercanos.ts) only draws these rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
fijarIdioma("es"); // Spanish text asserted below
import { crearRegistro, type Marcador } from "../packages/client/src/mapa.ts";
import { CERCANOS_MAX, filasCercanas, firmaFilas, quienDeMarcador } from "../packages/client/src/cercanos-lista.ts";

const reg = crearRegistro();
const yo = { x: 0, z: 0 };
const m = (id: string, tipo: string, x: number, z: number, nombre = `Cosa ${id}`): Marcador => ({ id, tipo, nombre, x, z });

test("what is listed: kinds that are listed; never you, never the destination's copy, never a marker without a place", () => {
  const f = filasCercanas([m("tu", "tu", 0, 0), m("destino", "destino", 3, 3), m("p7", "persona", 0, -5, "Ana"), m("o1", "objeto", 2, 2), m("x", "persona", NaN, 1)], yo, 0, reg);
  assert.deepEqual(f.map((x) => x.id), ["o1", "p7"]);
});

test("a person's row: name, kind, distance and side for whoever faces `yaw`; «Saludar» and «Marcar destino» are its actions", () => {
  const [a] = filasCercanas([m("p7", "persona", 0, -5, "Ana")], yo, 0, reg);
  assert.equal(a.texto, "Ana (Persona), a 5 m, delante");
  assert.equal(a.quien, 7);
  assert.deepEqual(a.acciones, ["saludar", "destino"]);
  const [b] = filasCercanas([m("p7", "persona", -5, 0, "Ana")], yo, 0, reg);
  assert.equal(b.texto, "Ana (Persona), a 5 m, a tu izquierda");
  const [c] = filasCercanas([m("p7", "persona", 0, -5, "Ana")], yo, Math.PI, reg); // turned round: she is behind
  assert.match(c.texto, /detrás$/);
});

test("an AI is waved at too; a thing is not, and has only the destination", () => {
  const [ia] = filasCercanas([m("p9", "agente", 0, -8, "Ayudante [IA]")], yo, 0, reg);
  assert.equal(ia.quien, 9); assert.deepEqual(ia.acciones, ["saludar", "destino"]);
  const [cosa] = filasCercanas([m("c:objetos:silla", "objeto", 0, -8, "Silla")], yo, 0, reg);
  assert.equal(cosa.quien, null); assert.deepEqual(cosa.acciones, ["destino"]);
  assert.equal(quienDeMarcador({ id: "p12", tipo: "npc" }), null, "a character of the world is not another player");
  assert.equal(quienDeMarcador({ id: "pX", tipo: "persona" }), null);
});

test("closer than 1.5 m it is «aquí mismo» with no distance and no side", () => {
  const [a] = filasCercanas([m("o1", "objeto", 0.4, 0.3, "Banco")], yo, 0, reg);
  assert.equal(a.texto, "Banco (Objeto), aquí mismo"); assert.equal(a.lado, "aquí mismo");
});

test("at most `max`: important kinds (people, characters, quests) are chosen before plain objects; the rows come back nearest first", () => {
  const ms = [m("o1", "objeto", 0, -1), m("o2", "objeto", 0, -2), m("o3", "objeto", 0, -3), m("p1", "persona", 0, -50), m("n1", "npc", 0, -40)];
  const f = filasCercanas(ms, yo, 0, reg, 3);
  assert.deepEqual(f.map((x) => x.id), ["o1", "n1", "p1"], "the far person and the far character beat the near objects; shown nearest first");
  assert.equal(filasCercanas(ms, yo, 0, reg, 0).length, 0);
});

test("ties by id; the default cap is CERCANOS_MAX", () => {
  const f = filasCercanas([m("b", "objeto", 0, -4), m("a", "objeto", 0, 4)], yo, 0, reg);
  assert.deepEqual(f.map((x) => x.id), ["a", "b"]);
  const muchos = Array.from({ length: CERCANOS_MAX + 25 }, (_, i) => m(`o${i}`, "objeto", i + 2, 0));
  assert.equal(filasCercanas(muchos, yo, 0, reg).length, CERCANOS_MAX);
  assert.ok(CERCANOS_MAX >= 30 && CERCANOS_MAX <= 50, "V4: 30–50 things");
});

test("an unknown kind is «otro» and still listed; a kind an adventure registers as not listed is left out", () => {
  const r = crearRegistro();
  r.registrar("trampa", { nombre: "Trampa", enLista: false });
  r.registrar("tesoro", { nombre: "Tesoro", enLista: true, orden: 20 });
  const f = filasCercanas([m("t1", "trampa", 0, -2), m("t2", "tesoro", 0, -3), m("q", "no-existe", 0, -4)], yo, 0, r);
  assert.deepEqual(f.map((x) => x.id), ["t2", "q"]);
});

test("the signature changes with the words, the actions and the destination, and only then", () => {
  const a = filasCercanas([m("p7", "persona", 0, -5, "Ana")], yo, 0, reg), b = filasCercanas([m("p7", "persona", 0, -5, "Ana")], yo, 0, reg);
  assert.equal(firmaFilas(a), firmaFilas(b));
  assert.notEqual(firmaFilas(a), firmaFilas(filasCercanas([m("p7", "persona", 0, -6, "Ana")], yo, 0, reg)), "she moved 1 m");
  assert.notEqual(firmaFilas(a), firmaFilas(a, "p7"), "the destination is part of what the buttons say");
});

test("the list is cheap: 5,000 markers → one list in well under 100 ms", () => {
  const ms = Array.from({ length: 5000 }, (_, i) => m(`o${i}`, i % 7 === 0 ? "persona" : "objeto", (i * 37) % 900 - 450, (i * 91) % 900 - 450));
  const t = performance.now();
  filasCercanas(ms, yo, 1.2, reg);
  assert.ok(performance.now() - t < 100, `took ${(performance.now() - t).toFixed(1)} ms`);
});
