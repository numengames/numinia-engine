// J13a: «Lo cercano» in the VR panel — the rows are the computer's rows, a row's card is words (kind, place, what its card says), and the
// card section draws and answers its «Volver» button. Pure logic: no browser, no headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filasCercanas } from "../packages/client/src/cercanos-lista.ts";
import { crearRegistro, type Marcador } from "../packages/client/src/mapa.ts";
import { fichaVR, filasVR, dichoDeFicha, dondeEsta, marcadorDeCosa, type FichaCosa } from "../apps/plaza/cerca-vr-logica.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { seccion } from "../packages/render/src/menu-secciones.ts";
import { MENU, LIENZO, cajasLista, SECCIONES } from "../packages/render/src/menu-vr.ts";

fijarIdioma("es");
const reg = crearRegistro();
const marc = (id: string, tipo: string, nombre: string, x: number, z: number, detalle?: string): Marcador => ({ id, tipo, nombre, x, z, ...(detalle ? { detalle } : {}) } as Marcador);
const marcadores: Marcador[] = [
  marc("tu", "tu", "Tú", 0, 0),
  marc("p7", "persona", "Ana", -5, 0),
  marc("p9", "agente", "Lía", 0, -12, "Es una IA: ayuda a quien llega."),
  marc("c:farol:f1", "objeto", "Farol", 0.2, 0),
];
const yo = { x: 0, z: 0 };

test("the VR rows are the computer's rows, one for one, nearest first", () => {
  const pc = filasCercanas(marcadores, yo, 0, reg);
  const vr = filasVR(pc);
  assert.deepEqual(vr.map((f) => f.id), pc.map((f) => f.id));
  assert.deepEqual(vr.map((f) => f.texto), pc.map((f) => f.texto), "the very sentence a screen reader gets on the computer");
  assert.equal(vr.length, 3, "you are not listed");
  assert.equal(vr.find((f) => f.id === "p9")!.detalle, "Es una IA: ayuda a quien llega.", "an AI keeps its detail sentence");
  assert.equal(vr.find((f) => f.id === "p7")!.detalle, undefined, "a person has none");
});

test("choosing a person or an AI shows kind, place and the marker's detail", () => {
  const pc = filasCercanas(marcadores, yo, 0, reg);
  const ia = fichaVR(pc.find((f) => f.id === "p9")!, []);
  assert.equal(ia.titulo, "Lía");
  assert.equal(ia.lineas.length, 2);
  assert.match(ia.lineas[0], /^Agente \(IA\) · a 12 m, delante$/);
  assert.equal(ia.lineas[1], "Es una IA: ayuda a quien llega.");
  const ana = fichaVR(pc.find((f) => f.id === "p7")!, []);
  assert.match(ana.lineas[0], /a 5 m, a tu (izquierda|derecha)/);
  assert.equal(ana.lineas[1], "Su ficha no dice nada más.", "never an empty card");
});

test("choosing a thing shows what its state.card says", () => {
  const cosa: FichaCosa = { feature: "farol", key: "f1", name: "Farol", description: "Un farol viejo: se enciende al pasar." };
  assert.equal(marcadorDeCosa(cosa), "c:farol:f1");
  const f = filasCercanas(marcadores, yo, 0, reg).find((x) => x.id === "c:farol:f1")!;
  const v = fichaVR(f, [{ feature: "otra", key: "x", name: "Otra", description: "no es esta" }, cosa]);
  assert.equal(v.titulo, "Farol");
  assert.equal(v.lineas[1], "Un farol viejo: se enciende al pasar.", "the card of THAT thing, not another");
  assert.match(v.lineas[0], /aquí mismo/, "closer than the «right here» radius");
  assert.equal(dondeEsta(f), f.lado);
  assert.match(dichoDeFicha(v), /^Farol\. .*aquí mismo\. Un farol viejo/, "said in one go for the live region");
});

test("the card is read in the page's language when it has both", () => {
  const cosa: FichaCosa = { feature: "farol", key: "f1", name: "Farol", description: "Un farol.", en: { description: "An old lamp." } };
  const f = filasCercanas(marcadores, yo, 0, reg).find((x) => x.id === "c:farol:f1")!;
  fijarIdioma("en");
  try { assert.equal(fichaVR(f, [cosa]).lineas[1], "An old lamp."); } finally { fijarIdioma("es"); }
  assert.equal(fichaVR(f, [cosa]).lineas[1], "Un farol.");
});

test("«Lo cercano» is the ninth row of the VR panel and the panel still fits all of them", () => {
  assert.deepEqual([...SECCIONES].slice(-2), ["chat", "cercanos"]);
  assert.deepEqual(seccion("cercanos").vr, { panel: true });
  assert.equal(seccion("cercanos").sinVR, undefined);
  const l = cajasLista();
  assert.equal(l.length, 9);
  assert.ok(l[8].y + l[8].h <= LIENZO.h);
  assert.ok(Math.abs(MENU.altoM / MENU.anchoM - LIENZO.h / LIENZO.w) < 0.001);
});
