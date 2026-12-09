// The book's «Saber hacer» (apps/plaza/libro-saber-datos.ts): what you can do here, from the key table and the world's own pieces.
// Only the data logic is covered here; the drawing is checked on the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { ACCIONES, crearTeclas, nombreTecla } from "../apps/plaza/teclas.ts";
import { pathsIcono } from "../apps/plaza/iconos.ts";
import { construirSaber, FAMILIAS, ICONOS_USADOS, interruptorApagado, porFamilia, primeraFrase, vias } from "../apps/plaza/libro-saber-datos.ts";
import type { Entrada } from "../apps/plaza/libro-saber-datos.ts";
import type { Catalog, CatalogFeature } from "../packages/feature/src/index.ts";

const pieza = (id: string, describe: string, spoken: string[], extra: Partial<CatalogFeature> = {}): CatalogFeature => ({
  id, version: 1, describe, level: "base", state: null, events: [],
  intents: spoken.map((s, i) => ({ index: i, feature: id, kind: "intent" as const, name: `v${i}`, describe: s, fields: {}, spoken: s })), ...extra,
});
const catalogo = (...f: CatalogFeature[]): Catalog => ({ schema: "numinia-engine/catalog@1", features: f });
const entrada = (c: Catalog | null, o: Partial<Entrada> = {}): Entrada => {
  const t = crearTeclas(null);
  return { acciones: ACCIONES, etiqueta: (id) => t.etiqueta(id), catalogo: c, botones: [], apagada: () => false, nombreTecla, ...o };
};

test("the keys come from the one table of teclas.ts, in the key in effect, and the camera's view-only keys are left out", () => {
  fijarIdioma("es");
  const s = construirSaber(entrada(null));
  const baila = s.find((x) => x.id === "tecla:bailar")!;
  assert.deepEqual(baila.teclas, ["H"]);
  assert.equal(baila.familia, "gestos");
  assert.equal(baila.origen, "tecla");
  assert.ok(!s.some((x) => x.id === "tecla:acercar" || x.id === "tecla:inclinarArriba"));
  // a rebound key shows as rebound
  const t = crearTeclas({ leer: () => JSON.stringify({ bailar: "KeyZ" }), escribir: () => {} });
  const otra = construirSaber(entrada(null, { etiqueta: (id) => t.etiqueta(id) }));
  assert.deepEqual(otra.find((x) => x.id === "tecla:bailar")!.teclas, t.etiqueta("bailar") ? [t.etiqueta("bailar")] : []);
  // an action with no key by default is still listed, without keys (recording is reached from the camera menu)
  assert.deepEqual(s.find((x) => x.id === "tecla:grabar")!.teclas, []);
  // each key action of the table that this book knows how to say appears once
  assert.equal(new Set(s.map((x) => x.id)).size, s.length);
});

test("every piece the world runs that has a verb becomes one entry with its `spoken` phrases; a piece with none is left out", () => {
  fijarIdioma("es");
  const c = catalogo(
    pieza("pesca", "Pescar en un sitio de pesca: lanzas la caña, esperas. Más cosas.", ["lanzar la caña", "recoger el sedal"], { state: { describe: "", fields: {}, card: { role: "lugar", name: "x", interact: { intent: "lanzar", prompt: "pescar", radius: 3, key: "k" } } } }),
    pieza("sonido", "Los sonidos de la casa.", []),
    pieza("raro", "Una pieza nueva que el libro no conoce.", ["hacer algo raro"]),
  );
  const s = construirSaber(entrada(c, { botones: [{ feature: "pesca", id: "recoger", label: "Recoger", key: "KeyE" }] })).filter((x) => x.origen === "pieza");
  assert.deepEqual(s.map((x) => x.id), ["pieza:pesca", "pieza:raro"]);
  const pesca = s[0];
  assert.equal(pesca.familia, "oficios");
  assert.equal(pesca.nombre, "Pescar");
  assert.deepEqual(pesca.agente, ["lanzar la caña", "recoger el sedal"]);
  assert.deepEqual(pesca.botones, ["Recoger"]);
  assert.deepEqual(pesca.teclas, ["E"]);
  assert.deepEqual(pesca.cerca, ["pescar"]);
  assert.equal(pesca.que, "Pescar en un sitio de pesca: lanzas la caña, esperas.");
  // a piece the table does not name: its id, in «Of this world»
  assert.equal(s[1].familia, "mundo");
  assert.equal(s[1].nombre, "raro");
});

test("a piece its world switch turned off is not offered", () => {
  const c = catalogo(pieza("pesca", "Pescar.", ["lanzar la caña"]), pieza("dardos", "Dardos.", ["tirar un dardo"]));
  const funciones = new Map<string, { activa?: unknown }>([["pesca", { activa: false }], ["dardos", { activa: true }]]);
  const s = construirSaber(entrada(c, { apagada: (id) => interruptorApagado(funciones.get(id)) })).filter((x) => x.origen === "pieza");
  assert.deepEqual(s.map((x) => x.id), ["pieza:dardos"]);
  assert.equal(interruptorApagado(undefined), false, "no entry = on, as before the switches existed");
  assert.equal(interruptorApagado({}), false);
});

test("families: only those with something, in the book's order, keys before pieces inside one", () => {
  fijarIdioma("es");
  const c = catalogo(pieza("gestos", "Movimientos.", ["saludar"]), pieza("dados", "Tirar dados.", ["tirar los dados"]));
  const g = porFamilia(construirSaber(entrada(c)));
  const ids = g.map((x) => x.familia.id);
  assert.deepEqual(ids, FAMILIAS.map((f) => f.id).filter((id) => ids.includes(id)), "book order");
  assert.ok(ids.includes("mesa") && ids.includes("gestos") && ids.includes("moverte") && ids.includes("paneles"));
  assert.ok(!ids.includes("mundo"), "nothing of this world was declared");
  const gestos = g.find((x) => x.familia.id === "gestos")!.items;
  assert.equal(gestos[0].origen, "tecla");
  assert.equal(gestos[gestos.length - 1].origen, "pieza");
  assert.equal(g.reduce((n, x) => n + x.items.length, 0), construirSaber(entrada(c)).length, "nothing is lost");
});

test("ways to do a thing: keys, buttons, near things and what to ask an agent, and nothing for what it lacks", () => {
  const s = { id: "x", origen: "pieza" as const, familia: "oficios" as const, nombre: "x", icono: "fish", teclas: ["E"], que: "", botones: ["Recoger"], agente: ["lanzar la caña"], cerca: ["pescar"] };
  assert.deepEqual(vias(s).map((v) => v.tipo), ["tecla", "boton", "cerca", "agente"]);
  assert.deepEqual(vias({ ...s, teclas: [], botones: [], cerca: [] }).map((v) => v.tipo), ["agente"]);
});

test("a description is cut at its first sentence and never longer than asked", () => {
  assert.equal(primeraFrase("Primera frase larga de la pieza. Segunda frase."), "Primera frase larga de la pieza.");
  assert.equal(primeraFrase("Sin punto pero corta"), "Sin punto pero corta");
  assert.ok(primeraFrase("x".repeat(500)).length <= 140);
});

test("the text comes in both languages", () => {
  fijarIdioma("en");
  assert.equal(construirSaber(entrada(null)).find((x) => x.id === "tecla:bailar")!.nombre, "Dance");
  assert.equal(FAMILIAS[0].nombre(), "Moving");
  fijarIdioma("es");
  assert.equal(construirSaber(entrada(null)).find((x) => x.id === "tecla:bailar")!.nombre, "Bailar");
  assert.equal(FAMILIAS[0].nombre(), "Moverte");
});

test("every icon the section names exists in the house icon set (an unknown name would draw nothing)", () => {
  for (const n of ICONOS_USADOS) assert.ok(pathsIcono(n).length > 0, `icon «${n}» is not in apps/plaza/iconos.ts`);
});
