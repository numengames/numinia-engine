// The traveller's book (libro-logica.ts): what the Adventures section shows from the quest book, the selected row, the ring, the arrow
// keys of the rail, the badges with their progress and whether this device can read a page aloud. Pure: no DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import { ahorasDe } from "../apps/plaza/misiones.ts";
import type { Mision } from "../apps/plaza/misiones.ts";
import { anilloDash, elegirAventura, estadoVoz, indiceConTecla, porcentaje, vistaAventuras, vistaInsignias } from "../apps/plaza/libro-logica.ts";
fijarIdioma("es");

const paso = (n: number, texto: string, o: Partial<Mision["lista"][number]> = {}) => ({ n, texto, hecho: false, donde: "", ...o });
const mision = (id: string, estado: "activa" | "hecha", pasos: ReturnType<typeof paso>[], o: Partial<Mision> = {}): Mision => ({
  id, titulo: `T-${id}`, descripcion: `d-${id}`, estado, paso: pasos.findIndex((p) => !p.hecho), pasos: pasos.length, seguida: false, recompensa: "", lista: pasos, ...o,
});
const LIBRO: Mision[] = [
  mision("a", "activa", [paso(0, "uno", { hecho: true }), paso(1, "dos", { donde: "La plaza" }), paso(2, "tres", { espera: 7, listoEn: 10_000 })], { recompensa: "Insignia «Sello» y Objeto «Brújula»" }),
  mision("b", "activa", [paso(0, "x", { donde: "Teo" })], { seguida: true, recompensa: "Insignia «Mano»" }),
  mision("c", "hecha", [paso(0, "fin", { hecho: true })], { recompensa: "Insignia «Farol»" }),
];
const ahoras = ahorasDe([{ mision: "a", paso: 1 }, { mision: "b", paso: 0 }]);

test("vistaAventuras: the followed adventure goes first, steps carry done / now / locked, the countdown only on a locked step, the road counts every step", () => {
  const v = vistaAventuras(LIBRO, ahoras, 4_000);
  assert.deepEqual(v.activas.map((a) => a.id), ["b", "a"]);
  assert.deepEqual(v.hechas.map((a) => a.id), ["c"]);
  const a = v.activas[1];
  assert.deepEqual(a.pasos.map((p) => p.estado), ["hecho", "ahora", "bloqueado"]);
  assert.deepEqual(a.pasos.map((p) => p.falta), [0, 0, 6]); // 10 s − 4 s, rounded up
  assert.equal(a.pasos[1].donde, "La plaza");
  assert.equal(a.pasos[0].donde, ""); // a place only while the step is to do now
  assert.deepEqual([a.hechos, a.total], [1, 3]);
  assert.deepEqual(a.recompensas, [{ tipo: "insignia", nombre: "Sello" }, { tipo: "objeto", nombre: "Brújula" }]);
  assert.deepEqual(v.hechas[0].pasos.map((p) => p.estado), ["hecho"]); // a done quest: every step done
  assert.deepEqual(v.camino, { hechos: 2, total: 5 });
});

test("elegirAventura: keeps your choice while it exists; else the followed one, the first active, the first done; empty book → «»", () => {
  const v = vistaAventuras(LIBRO, ahoras);
  assert.equal(elegirAventura(v, "c"), "c");
  assert.equal(elegirAventura(v, "zzz"), "b");
  assert.equal(elegirAventura(v, ""), "b");
  assert.equal(elegirAventura(vistaAventuras([LIBRO[2]], new Set()), ""), "c");
  assert.equal(elegirAventura(vistaAventuras([], new Set()), "a"), "");
});

test("anilloDash / porcentaje: the ring fills n of m, never beyond, and an empty adventure is empty", () => {
  assert.ok(Math.abs(anilloDash(1, 2).relleno - anilloDash(1, 2).largo / 2) < 1e-9);
  assert.equal(anilloDash(5, 3).relleno, anilloDash(5, 3).largo);
  assert.equal(anilloDash(0, 0).relleno, 0);
  assert.equal(porcentaje(1, 3), 33);
  assert.equal(porcentaje(9, 3), 100);
  assert.equal(porcentaje(1, 0), 0);
});

test("indiceConTecla: arrows walk the rail and wrap, Home/End jump, other keys and an unknown focus mean nothing", () => {
  assert.equal(indiceConTecla(5, 0, "ArrowDown"), 1);
  assert.equal(indiceConTecla(5, 4, "ArrowRight"), 0);
  assert.equal(indiceConTecla(5, 0, "ArrowUp"), 4);
  assert.equal(indiceConTecla(5, 2, "ArrowLeft"), 1);
  assert.equal(indiceConTecla(5, 2, "Home"), 0);
  assert.equal(indiceConTecla(5, 2, "End"), 4);
  assert.equal(indiceConTecla(5, 2, "a"), -1);
  assert.equal(indiceConTecla(5, -1, "ArrowDown"), -1);
  assert.equal(indiceConTecla(0, 0, "ArrowDown"), -1);
});

test("vistaInsignias: the real badges of the book, earned first, an unearned one shows how far its active adventure is", () => {
  const v = vistaInsignias(LIBRO);
  assert.deepEqual(v.map((i) => [i.nombre, i.conseguida]), [["Farol", true], ["Sello", false], ["Mano", false]]); // «Brújula» is an item, not a badge
  assert.equal(v[0].progreso, null);
  assert.deepEqual(v[1].progreso, { hechos: 1, total: 3 });
  assert.deepEqual(v[2].progreso, { hechos: 0, total: 1 });
});

test("estadoVoz: no API, no voices or no voice in the page's language disable «Escuchar» with a reason; a voice of the language enables it", () => {
  assert.deepEqual(estadoVoz(null, "es"), { ok: false, motivo: "sin-api" });
  assert.deepEqual(estadoVoz([], "es"), { ok: false, motivo: "sin-voces" });
  assert.deepEqual(estadoVoz([{ lang: "en-US" }], "es"), { ok: false, motivo: "sin-idioma" });
  const e = estadoVoz([{ lang: "en-US" }, { lang: "es_ES" }], "es");
  assert.ok(e.ok && e.voz.lang === "es_ES");
  assert.ok(estadoVoz([{ lang: "EN-gb" }], "en").ok);
});
