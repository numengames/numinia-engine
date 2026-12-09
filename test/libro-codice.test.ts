// The book's «Códice» (apps/plaza/libro-codice-datos.ts, libro-codice-vigia.ts): plates from the world's cards, discovered by standing near.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { CATEGORIAS, cuenta, descubrir, laminas, leerVistos, pista, RADIO_DESCUBRIR_M, textoVistos, VISTOS_MAX } from "../apps/plaza/libro-codice-datos.ts";
import { mirarAlrededor, vistosCodice } from "../apps/plaza/libro-codice-vigia.ts";
import type { CardView } from "../packages/feature/src/index.ts";

const card = (feature: string, key: string, role: CardView["role"], name: string, x: number, z: number, extra: Partial<CardView> = {}): CardView =>
  ({ feature, key, role, name, importance: 1, actions: [], at: { x, z }, ...extra });
const mundo = [
  card("pnj", "alma", "persona", "Alma", 5, 0, { description: "Keeps the fountain.", actions: ["talk"] }),
  card("plaza", "fuente", "lugar", "The fountain", 10, 10),
  card("puertas", "norte", "puerta", "North gate", 0, 200),
  card("fauna", "gato", "criatura", "Cat", 300, 300),
  card("objetos", "farol", "objeto", "Lamp", 2, 2),
  card("botones", "b1", "boton", "A button", 1, 1),   // furniture: not a plate
  card("asiento", "s1", "asiento", "A seat", 1, 1),   // furniture: not a plate
  card("cartel", "sin-sitio", "cartel", "A sign without a place", 0, 0, { at: undefined }), // no place: cannot be found
];

test("plates: only people, places, doors, creatures, things and signs that have a place; numbered in a stable order that does not use veiled names", () => {
  const ls = laminas(mundo, new Set());
  assert.deepEqual(ls.map((l) => l.id), ["pnj:alma", "plaza:fuente", "puertas:norte", "fauna:gato", "objetos:farol"].sort((a, b) => {
    const o = ["gente", "lugares", "criaturas", "cosas"]; const c = (i: string) => ls.find((l) => l.id === i)!.cat; return o.indexOf(c(a)) - o.indexOf(c(b)) || (a < b ? -1 : 1);
  }));
  assert.deepEqual(ls.map((l) => l.n), [1, 2, 3, 4, 5]);
  assert.ok(ls.every((l) => !l.visto && l.nombre === "" && l.descripcion === "" && l.acciones.length === 0), "a veiled plate carries no text of the world");
  // discovering one does not reshuffle the others
  const despues = laminas(mundo, new Set(["fauna:gato"]));
  assert.deepEqual(despues.map((l) => l.id), ls.map((l) => l.id));
  assert.equal(despues.find((l) => l.id === "fauna:gato")!.nombre, "Cat");
});

test("discovering: standing within the radius marks it, once; far things stay veiled; nobody is marked before a position exists", () => {
  const v = new Set<string>();
  assert.equal(descubrir(v, mundo, null), false);
  assert.equal(descubrir(v, mundo, { x: 0, z: 0 }), true);
  assert.deepEqual([...v].sort(), ["objetos:farol", "plaza:fuente", "pnj:alma"]);
  assert.equal(descubrir(v, mundo, { x: 0, z: 0 }), false, "nothing new the second time");
  assert.ok(!v.has("fauna:gato") && !v.has("puertas:norte"));
  assert.equal(descubrir(v, mundo, { x: 0, z: 200 - RADIO_DESCUBRIR_M }), true);
  assert.ok(v.has("puertas:norte"));
  assert.ok(!v.has("botones:b1") && !v.has("asiento:s1"), "furniture is never a plate");
});

test("what is kept is a small sorted list of ids; a damaged one is a fresh start; it never grows past its cap", () => {
  assert.equal(textoVistos(new Set(["b", "a"])), '["a","b"]');
  assert.deepEqual([...leerVistos('["a",3,"b"]')], ["a", "b"]);
  assert.equal(leerVistos("{broken").size, 0);
  assert.equal(leerVistos(null).size, 0);
  const muchos = Array.from({ length: VISTOS_MAX + 50 }, (_, i) => card("f", String(i), "objeto", "x", 0, 0));
  const v = new Set<string>(); descubrir(v, muchos, { x: 0, z: 0 });
  assert.equal(v.size, VISTOS_MAX);
});

test("counts per category and in all", () => {
  const c = cuenta(laminas(mundo, new Set(["pnj:alma", "objetos:farol"])));
  assert.equal(c.vistas, 2); assert.equal(c.total, 5);
  assert.deepEqual(c.porCat.gente, { vistas: 1, total: 1 });
  assert.deepEqual(c.porCat.criaturas, { vistas: 0, total: 1 });
  assert.deepEqual(Object.keys(c.porCat), CATEGORIAS.map((x) => x.id));
});

test("the hint of a veiled plate is the direction and the distance from you, in both languages", () => {
  fijarIdioma("es"); assert.match(pista({ at: { x: 0, z: -100 } }, { x: 0, z: 0 }), /^al norte, a /);
  fijarIdioma("en"); assert.match(pista({ at: { x: 0, z: -100 } }, { x: 0, z: 0 }), /^north/i);
  assert.equal(pista({ at: { x: 1, z: 1 } }, null), "");
  fijarIdioma("es");
});

test("the watcher is quiet when nothing moved and nothing changed; it marks when you walk or the world changes", () => {
  const vistos = vistosCodice(); vistos.clear();
  let pos = { x: 0, z: 0 }, version = 1, llamadas = 0;
  const sesion = { entity: 1, selfPosition: () => pos, features: { cards: () => { llamadas++; return mundo; }, get stateVersion() { return version; } } };
  let ultimo = mirarAlrededor(sesion, null);
  assert.equal(llamadas, 1); assert.ok(vistos.has("pnj:alma"));
  ultimo = mirarAlrededor(sesion, ultimo); ultimo = mirarAlrededor(sesion, ultimo);
  assert.equal(llamadas, 1, "standing still: the cards are not even listed");
  pos = { x: 1, z: 0 }; ultimo = mirarAlrededor(sesion, ultimo);
  assert.equal(llamadas, 1, "a step of 1 m is not a move");
  pos = { x: 0, z: 190 }; ultimo = mirarAlrededor(sesion, ultimo);
  assert.equal(llamadas, 2); assert.ok(vistos.has("puertas:norte"));
  version = 2; mirarAlrededor(sesion, ultimo);
  assert.equal(llamadas, 3, "the world changed");
  assert.equal(mirarAlrededor({ ...sesion, entity: -1 }, null), null, "before you exist there is nothing to look from");
  vistos.clear();
});
