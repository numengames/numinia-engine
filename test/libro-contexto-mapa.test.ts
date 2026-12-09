import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirLibroEn, cerrarLibro, libroEnSeccion } from "../apps/plaza/libro-contexto.ts";

// One map: M and the minimap open the traveller's book on «mapa»; a trip closes it. These are the page-side helpers they share.
type Falso = { hidden: boolean; querySelector(s: string): object | null };
function paginaCon(libro: Falso | null, numinia: object | undefined): void {
  (globalThis as Record<string, unknown>).document = { getElementById: (id: string) => (id === "libro" ? libro : null) };
  (globalThis as Record<string, unknown>).__numinia = numinia;
}
const libroEn = (seccion: string | null, hidden: boolean): Falso => ({ hidden, querySelector: (s) => (seccion && s === `.lb-area.lb-seccion-${seccion}` ? {} : null) });

test("libroEnSeccion: true only when the book is on screen and showing that section", () => {
  paginaCon(libroEn("mapa", false), undefined);
  assert.equal(libroEnSeccion("mapa"), true);
  assert.equal(libroEnSeccion("saber"), false);
  paginaCon(libroEn("mapa", true), undefined); // closed: the book keeps its last section mounted
  assert.equal(libroEnSeccion("mapa"), false);
  paginaCon(null, undefined); // no book on this page
  assert.equal(libroEnSeccion("mapa"), false);
});

test("abrirLibroEn / cerrarLibro: go through __numinia.libro; a page with no book answers false and does nothing", () => {
  const llamadas: string[] = [];
  paginaCon(null, { libro: { abrir: (s: string) => llamadas.push(`abrir:${s}`), cerrar: () => llamadas.push("cerrar") } });
  assert.equal(abrirLibroEn("mapa"), true);
  cerrarLibro();
  assert.deepEqual(llamadas, ["abrir:mapa", "cerrar"]);
  paginaCon(null, undefined);
  assert.equal(abrirLibroEn("mapa"), false);
  assert.doesNotThrow(() => cerrarLibro());
});
