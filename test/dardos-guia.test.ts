// The darts' start guide in AR (packages/render/src/dardos-guia.ts): one step at a time; a player ahead gets the checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearGuia, crearCartelGuia, lineasPaso, lineasCheck, textoSaltar, PASOS_GUIA, CHECK_S } from "../packages/render/src/dardos-guia.ts";

test("guía: los pasos van en orden; colgar la diana y los tres dardos no se adelantan", () => {
  const g = crearGuia();
  assert.equal(g.paso(), 0);
  assert.equal(g.hecho("cogido"), 0, "taking a dart before the board hangs does not count");
  assert.equal(g.hecho("colgada"), 1);
  assert.equal(g.hecho("recogidos"), 0, "the button before throwing does not skip to the end");
  assert.equal(g.paso(), 1);
  for (const e of ["mesa", "cogido", "lanzado", "tres", "recogidos"] as const) assert.equal(g.hecho(e), 1, e);
  assert.equal(g.terminada(), true);
  assert.equal(g.hecho("colgada"), 0, "over: nothing more");
});

test("guía: quien va por delante se lleva los checks (01-12)", () => {
  const g = crearGuia(); g.hecho("colgada");
  assert.equal(g.hecho("cogido"), 2, "a dart taken without moving the table: table + take, both ticked");
  assert.equal(g.paso(), 3);
  const h = crearGuia(); h.hecho("colgada");
  assert.equal(h.hecho("lanzado"), 3, "a throw first: table, take and throw ticked");
  assert.equal(h.hecho("recogidos"), 0, "the three darts are never overtaken");
  assert.equal(h.hecho("tres"), 1); assert.equal(h.hecho("recogidos"), 1); assert.equal(h.terminada(), true);
});

test("guía: saltar la deja terminada (tecla, botón HTML o agente)", () => {
  const g = crearGuia(); g.saltar();
  assert.equal(g.terminada(), true); assert.equal(g.paso(), PASOS_GUIA.length);
});

test("guía: el cartel dice «Paso n de N», da la bienvenida y acaba en «¡Listo!»", () => {
  const b = lineasPaso(0, "es", true);
  assert.equal(b[0], "Bienvenido a Dardos");
  assert.match(b[1], new RegExp(`^Tutorial · Paso 1 de ${PASOS_GUIA.length} +◉ ○`));
  assert.equal(lineasPaso(2, "es")[0], `Tutorial · Paso 3 de ${PASOS_GUIA.length}`, "the top always says it is a tutorial (01-12)");
  assert.match(lineasPaso(2, "es")[1], /^● ● ◉ ○/);
  assert.equal(lineasPaso(2, "en")[0], `Tutorial · Step 3 of ${PASOS_GUIA.length}`);
  assert.equal(lineasPaso(PASOS_GUIA.length, "es")[0], "¡Listo!");
  assert.equal(lineasPaso(0, "en", true)[0], "Welcome to Darts");
  for (const p of PASOS_GUIA) assert.ok(p.es.every((l) => l.length <= 46) && p.en.every((l) => l.length <= 46), "short lines: a 3D sign has no room");
});

test("guía: solo la primera vez — quien ya la vio (o la saltó) empieza con ella terminada", () => {
  const g = crearGuia(true);
  assert.equal(g.terminada(), true); assert.equal(g.hecho("colgada"), 0, "nothing to advance");
  assert.equal(crearGuia(false).paso(), 0);
});

test("guía: la mesa es el paso 2 (01-12) y el botón dice «Saltar guía»", () => {
  assert.deepEqual(PASOS_GUIA.map((p) => p.evento), ["colgada", "mesa", "cogido", "lanzado", "tres", "recogidos"]);
  assert.equal(textoSaltar("es"), "Saltar guía"); assert.equal(textoSaltar("en"), "Skip guide");
});

test("guía: cada paso hecho se tacha solo, uno tras otro, antes de enseñar el siguiente (01-12)", () => {
  const c = crearCartelGuia();
  assert.equal(c.enCheck(0), null, "nothing closed: the sign shows the step on");
  c.cerrar(1, 2, 10); // a dart taken without moving the table: «mesa» and «cogido» closed at once
  assert.deepEqual(c.enCheck(10), { paso: 1, inicio: 10 }, "first the table's check");
  assert.equal(c.enCheck(10 + CHECK_S * 0.9)?.paso, 1);
  assert.deepEqual(c.enCheck(10 + CHECK_S * 1.1), { paso: 2, inicio: 10 + CHECK_S }, "then the dart's, on its own beat");
  assert.equal(c.enCheck(10 + CHECK_S * 2.1), null, "then the next step shows");
  assert.equal(c.libreEn(), 10 + 2 * CHECK_S);
  c.cerrar(3, 1, 10.5 + 2 * CHECK_S); assert.equal(c.enCheck(10.6 + 2 * CHECK_S)?.paso, 3);
  const d = crearCartelGuia(); d.cerrar(0, 1, 5); d.cerrar(1, 1, 5.2);
  assert.equal(d.enCheck(5.3)?.paso, 0, "a step closed during a check waits its turn");
  assert.equal(d.enCheck(5 + CHECK_S + 0.1)?.paso, 1);
});

test("guía: el cartel del check dice qué hiciste, con su punto lleno", () => {
  const l = lineasCheck(1, "es");
  assert.equal(l[0], "✓ ¡Paso 2 hecho!"); assert.match(l[1], /^● ● ○/); assert.deepEqual(l.slice(2), PASOS_GUIA[1].es);
  assert.equal(lineasCheck(1, "en")[0], "✓ Step 2 done!");
  for (const x of [...lineasPaso(0, "es", true), ...lineasPaso(5, "en"), ...lineasCheck(5, "es")]) assert.ok(x.length <= 46, x);
});
