// P17: a quest counts the right and wrong answers to the questions of its dialogues, per attempt, and the end card says what to review.
// The judgement (`juzgar`, pure), the counters and their reset, the list of missed questions (grouped by `tema`, most missed first), what is
// saved (junk dropped, the 4 KB of a store value), the formats (`tema`, `neutra`), the card's rows and summary, and the whole thing over the
// real plug (the server decides; the page only shows; a restart keeps it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { signer } from "../packages/server/src/secret.ts";
import { STORE_VALUE_MAX } from "../packages/feature/src/index.ts";
import { cargarAventura, leerMision, leerPnj } from "../features/misiones/formato.ts";
import type { Aventura, Fichero } from "../features/misiones/formato.ts";
import { calcular, filas, resumen, temasAFallar } from "../features/misiones/evaluacion.ts";
import { aceptar, contarFallos, cuentaDe, evaluacionDe, FALLOS_MAX, juzgar, leerProgreso, nuevoProgreso, opcionesDe, recortar, registrar } from "../features/misiones/maquina.ts";
import type { Progreso } from "../features/misiones/maquina.ts";
import { misiones as misionesDecl } from "../features/misiones/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";

const T0 = Date.parse("2026-12-03T10:00:00Z");
type Doc = { id: string; [campo: string]: unknown };
const ficheros = (dir: string, xs: Doc[]): Fichero[] => xs.map((x) => ({ fichero: `${dir}/${x.id}.json`, texto: JSON.stringify(x) }));
const quien = (r: { ok: boolean; issues?: { path: string; message: string }[] }) => (r.ok ? [] : (r.issues ?? []).map((i) => `${i.path}: ${i.message}`));

const avanza = (mision: string) => ({ tipo: "avanzar_paso", mision });
const adios = { texto: "Adiós.", accion: { tipo: "despedir" } };
/** One question node for quest `m`: the right option goes to `ok`, two wrong ones to `mal`, and «¿Puede repetirlo?» is neutral. */
const pregunta = (m: string, texto: string, ok: string) => ({ texto, opciones: [{ texto: "La buena", accion: avanza(m), ir: ok }, { texto: "Mala A", ir: "mal" }, { texto: "Mala B", ir: "mal" }, { texto: "¿Puede repetirlo?", neutra: true, ir: "q1" }] });
const seguir = { texto: "Bien.", opciones: [adios] };
const dialogo = {
  entradas: [
    { si: { mision: "examen", estado: "activa", paso: "q1" }, nodo: "q1" },
    { si: { mision: "examen", estado: "activa", paso: "q2" }, nodo: "q2" },
    { si: { mision: "examen", estado: "activa", paso: "q3" }, nodo: "q3" },
    { si: { mision: "examen", estado: "disponible" }, nodo: "pide" },
    { nodo: "nada" },
  ],
  nodos: {
    pide: { texto: "¿Hace el examen?", opciones: [{ texto: "Acepto.", accion: { tipo: "dar_mision", mision: "examen" } }, adios] },
    q1: pregunta("examen", "Pregunta 1", "ok"), q2: pregunta("examen", "Pregunta 2", "ok"), q3: pregunta("examen", "Pregunta 3", "ok"),
    mal: { texto: "No.", opciones: [{ texto: "Otra vez.", ir: "q1" }] }, // not a question: it has no avanzar_paso
    ok: seguir, nada: seguir,
  },
};
const profe = { formato: "pnj@1", id: "profe", nombre: "Profe", posicion: { x: 0, z: 0 }, dialogo };
const EVAL = { titulo: "Evaluación", base: 100, minimo: 0, resta: { respuestas_erroneas: 5 }, muestra: ["preguntas", "aciertos_primera", "respuestas_erroneas"] };
const EXAMEN = {
  formato: "mision@1", id: "examen", titulo: "El examen", descripcion: "Tres preguntas.", repetible: true,
  pasos: [
    { id: "q1", tipo: "habla_con", texto: "Pregunta de los ríos", pnj: "profe", tema: "Los ríos" },
    { id: "q2", tipo: "habla_con", texto: "Pregunta de los mares", pnj: "profe", tema: "Los ríos" }, // two questions, one topic
    { id: "q3", tipo: "habla_con", texto: "Pregunta de la luna", pnj: "profe" }, // no `tema`: it shows its own text
  ],
  evaluacion: EVAL,
};
const aventura = (misiones: Doc[] = [EXAMEN], pnj: Doc[] = [profe]) => ({ misiones: ficheros("misiones", misiones), pnj: ficheros("pnj", pnj), cosas: [] as Fichero[] });
const cargar = (misiones?: Doc[], pnj?: Doc[]): Aventura => { const r = cargarAventura(aventura(misiones, pnj)); assert.deepEqual(r.issues, []); return r.aventura; };

// ---------- the machine: what the player answers, step by step ----------
/** The player at the node `nodo` of `profe` chooses option `i` (0-based): judge, count, and let the step complete when it is the right one — as the server does. */
function contesta(p: Progreso, A: Aventura, nodo: string, i: number, ahora = T0) {
  const n = A.pnjs.get("profe")!, vistas = opcionesDe(n.dialogo.nodos[nodo], p, A), op = vistas[i];
  const juicios = juzgar(p, A, { pnj: "profe" }, vistas, op, ahora);
  contarFallos(p, juicios);
  const acierto = juicios.some((j) => j.veredicto === "acierto");
  const hechos = op.accion?.tipo === "avanzar_paso" ? registrar(p, A, { tipo: "avanzar", pnj: "profe", mision: op.accion.mision, ahora, ...(acierto ? { pregunta: true as const } : {}) }) : [];
  return { juicios, hechos };
}
const BUENA = 0, MALA_A = 1, MALA_B = 2, REPITE = 3;
const veredictos = (j: { mision: string; veredicto: string }[]) => j.map((x) => `${x.mision}:${x.veredicto}`);

test("pure: juzgar — the right option is an acierto, an option with no action a fallo, the neutral one and leaving nothing", () => {
  const A = cargar(), p = nuevoProgreso();
  assert.ok(aceptar(p, A.misiones.get("examen")!, A, T0).ok);
  const n = A.pnjs.get("profe")!, vistas = opcionesDe(n.dialogo.nodos.q1, p, A);
  const j = (i: number) => juzgar(p, A, { pnj: "profe" }, vistas, vistas[i], T0);
  assert.deepEqual(j(BUENA), [{ mision: "examen", paso: "q1", veredicto: "acierto" }]);
  assert.deepEqual(j(MALA_A), [{ mision: "examen", paso: "q1", veredicto: "fallo" }]);
  assert.deepEqual(j(MALA_B), [{ mision: "examen", paso: "q1", veredicto: "fallo" }]);
  assert.deepEqual(j(REPITE), [], "«¿puede repetirlo?» is neutral: not wrong");
  // leaving is never wrong, even in a question node
  const sale = [...vistas, { texto: "Me voy.", si: [], accion: { tipo: "despedir" as const } }];
  assert.deepEqual(juzgar(p, A, { pnj: "profe" }, sale, sale[4], T0), []);
  // the same options without `neutra` would have counted: the flag is what makes the difference
  const sinFlag = { ...vistas[REPITE], neutra: undefined };
  assert.deepEqual(veredictos(juzgar(p, A, { pnj: "profe" }, vistas, sinFlag as typeof sinFlag, T0)), ["examen:fallo"]);
  // pure: nothing was counted by looking
  assert.equal(p.cuenta, undefined);
  assert.equal(p.activas.examen.fallos, undefined);
});

test("pure: juzgar — a node that is no question of the quest counts nothing (no such option, quest not active or done, no step it completes, a step that waits)", () => {
  const A = cargar(), p = nuevoProgreso(), m = A.misiones.get("examen")!;
  const n = A.pnjs.get("profe")!;
  // the quest is not active: the node asks nothing of this player
  const todas = [...n.dialogo.nodos.q1.opciones];
  assert.deepEqual(juzgar(p, A, { pnj: "profe" }, todas, todas[MALA_A], T0), []);
  assert.ok(aceptar(p, m, A, T0).ok);
  // «mal» is not a question: no avanzar_paso option in it
  const mal = opcionesDe(n.dialogo.nodos.mal, p, A);
  assert.deepEqual(juzgar(p, A, { pnj: "profe" }, mal, mal[0], T0), []);
  // the same options said by another person: the step pending is with «profe», so nothing it says completes it
  assert.deepEqual(juzgar(p, A, { pnj: "otro" }, todas, todas[MALA_A], T0), []);
  // a quest whose pending step is with someone else: the node has an avanzar_paso for it, but no step of it to complete here
  const aparte = { ...EXAMEN, pasos: [{ id: "q1", tipo: "habla_con", texto: "Con otro", pnj: "otro" }, ...EXAMEN.pasos.slice(1)] };
  const B0 = cargar([aparte], [profe, { ...profe, id: "otro", nombre: "Otro", posicion: { x: 9, z: 9 }, dialogo: { entradas: [{ nodo: "nada" }], nodos: { nada: seguir } } }]), q0 = nuevoProgreso();
  assert.ok(aceptar(q0, B0.misiones.get("examen")!, B0, T0).ok);
  assert.deepEqual(juzgar(q0, B0, { pnj: "profe" }, todas, todas[MALA_A], T0), []);
  // done: the quest is no longer active, so its old questions count nothing
  contesta(p, A, "q1", BUENA); contesta(p, A, "q2", BUENA); contesta(p, A, "q3", BUENA);
  assert.equal(p.activas.examen, undefined);
  assert.deepEqual(juzgar(p, A, { pnj: "profe" }, todas, todas[MALA_A], T0), []);
  // a step that still waits is not pending yet
  const espera = { ...EXAMEN, pasos: [{ ...EXAMEN.pasos[0], espera: 30 }, ...EXAMEN.pasos.slice(1)] };
  const B = cargar([espera]), q = nuevoProgreso();
  assert.ok(aceptar(q, B.misiones.get("examen")!, B, T0).ok);
  const v = opcionesDe(B.pnjs.get("profe")!.dialogo.nodos.q1, q, B);
  assert.deepEqual(juzgar(q, B, { pnj: "profe" }, v, v[MALA_A], T0 + 1000), []);
  assert.deepEqual(veredictos(juzgar(q, B, { pnj: "profe" }, v, v[MALA_A], T0 + 31_000)), ["examen:fallo"]);
});

test("pure: juzgar — a node with nothing to get wrong asks no question (a lone `avanzar_paso` option, even with leaving)", () => {
  const solo = { texto: "Informe.", opciones: [{ texto: "Aquí lo tiene.", accion: avanza("examen"), ir: "ok" }, adios] };
  const A = cargar([EXAMEN], [{ ...profe, dialogo: { ...dialogo, nodos: { ...dialogo.nodos, q1: solo } } }]), p = nuevoProgreso();
  assert.ok(aceptar(p, A.misiones.get("examen")!, A, T0).ok);
  const v = opcionesDe(A.pnjs.get("profe")!.dialogo.nodos.q1, p, A);
  assert.deepEqual(juzgar(p, A, { pnj: "profe" }, v, v[0], T0), []);
  const hechos = contesta(p, A, "q1", 0);
  assert.equal(hechos.hechos.length, 1, "the step still completes");
  assert.equal(p.cuenta, undefined, "and nothing is counted: a world that never asked a question saves what it always saved");
});

test("pure: juzgar — a node shared by two quests judges each its own; the right answer of one is nothing for the other", () => {
  const otra = { ...EXAMEN, id: "repaso", titulo: "El repaso", evaluacion: undefined, pasos: [{ id: "r1", tipo: "habla_con", texto: "Repaso", pnj: "profe" }] };
  const juntas = { ...dialogo, entradas: [{ si: { mision: "examen", estado: "activa", paso: "q1" }, nodo: "dos" }, { si: { mision: "repaso", estado: "activa" }, nodo: "dos" }, ...dialogo.entradas.slice(1)],
    nodos: { ...dialogo.nodos, dos: { texto: "¿Y esto?", opciones: [{ texto: "Buena de examen", accion: avanza("examen"), ir: "ok" }, { texto: "Buena de repaso", accion: avanza("repaso"), ir: "ok" }, { texto: "Mala", ir: "mal" }, { texto: "Repita", neutra: true, ir: "dos" }] } } };
  const A = cargar([EXAMEN, otra], [{ ...profe, dialogo: juntas }]), p = nuevoProgreso();
  assert.ok(aceptar(p, A.misiones.get("examen")!, A, T0).ok); assert.ok(aceptar(p, A.misiones.get("repaso")!, A, T0).ok);
  const v = opcionesDe(A.pnjs.get("profe")!.dialogo.nodos.dos, p, A), j = (i: number) => veredictos(juzgar(p, A, { pnj: "profe" }, v, v[i], T0));
  assert.deepEqual(j(2), ["examen:fallo", "repaso:fallo"], "a wrong answer is wrong for both");
  assert.deepEqual(j(0), ["examen:acierto"], "the right one of the exam: nothing for the other quest (its option has an action)");
  assert.deepEqual(j(1), ["repaso:acierto"]);
  assert.deepEqual(j(3), [], "neutral for both");
  // counted per quest
  contarFallos(p, juzgar(p, A, { pnj: "profe" }, v, v[2], T0));
  assert.deepEqual([cuentaDe(p, "examen").respuestas_erroneas, cuentaDe(p, "repaso").respuestas_erroneas], [1, 1]);
});

test("machine: counters — preguntas, aciertos_primera and respuestas_erroneas appear only once used; a step missed first does not count as right-first-time", () => {
  const A = cargar(), p = nuevoProgreso(), m = A.misiones.get("examen")!;
  assert.ok(aceptar(p, m, A, T0).ok);
  assert.equal(p.cuenta, undefined, "no key until it happens");
  // q1: right at once
  let r = contesta(p, A, "q1", BUENA);
  assert.equal(r.hechos.length, 1);
  assert.deepEqual(cuentaDe(p, "examen"), { marcas: 0, marcas_erroneas: 0, desmarcados: 0, preguntas: 1, aciertos_primera: 1 });
  // q2: two wrong (one repeated), a neutral, then right: a question answered, not first time
  contesta(p, A, "q2", MALA_A); contesta(p, A, "q2", MALA_A); contesta(p, A, "q2", REPITE);
  assert.deepEqual([cuentaDe(p, "examen").respuestas_erroneas, cuentaDe(p, "examen").preguntas], [2, 1], "the neutral one counted nothing, the right one is not yet");
  assert.deepEqual(p.activas.examen.fallos, { q2: 2 });
  contesta(p, A, "q2", BUENA);
  assert.deepEqual([cuentaDe(p, "examen").preguntas, cuentaDe(p, "examen").aciertos_primera, cuentaDe(p, "examen").respuestas_erroneas], [2, 1, 2]);
});

test("machine: a right answer is counted only when its step completes (waits, a step not pending); the quest's last answer is in its card", () => {
  const A = cargar(), p = nuevoProgreso(), m = A.misiones.get("examen")!;
  assert.ok(aceptar(p, m, A, T0).ok);
  // `pregunta` on an event that completes nothing (another person) counts nothing
  assert.deepEqual(registrar(p, A, { tipo: "avanzar", pnj: "otro", mision: "examen", ahora: T0, pregunta: true }), []);
  assert.equal(p.cuenta, undefined);
  contesta(p, A, "q1", MALA_B); contesta(p, A, "q1", BUENA);
  contesta(p, A, "q2", BUENA);
  const fin = contesta(p, A, "q3", MALA_A);
  assert.equal(fin.hechos.length, 0);
  const ult = contesta(p, A, "q3", BUENA);
  assert.equal(ult.hechos[0].completada, true);
  const ev = evaluacionDe(p, "examen")!;
  assert.deepEqual(ev.cont, { preguntas: 3, aciertos_primera: 1, respuestas_erroneas: 2 }, "the last right answer is already counted when the card is made");
  assert.deepEqual(ev.repasar, [{ tema: "Los ríos", n: 1 }, { tema: "Pregunta de la luna", n: 1 }], "q1 (tema) first in the file, q3 shows its text");
  assert.equal(ev.puntos, 100 - 2 * 5);
  assert.equal(p.activas.examen, undefined, "the list of misses goes with the attempt");
  assert.deepEqual(cuentaDe(p, "examen").respuestas_erroneas, 2, "the counters stay after the quest, like the other counters");
});

test("machine: a new attempt starts at zero — counters, misses and the old card", () => {
  const A = cargar(), p = nuevoProgreso(), m = A.misiones.get("examen")!;
  assert.ok(aceptar(p, m, A, T0).ok);
  contesta(p, A, "q1", MALA_A); contesta(p, A, "q1", BUENA); contesta(p, A, "q2", BUENA); contesta(p, A, "q3", BUENA);
  assert.ok(evaluacionDe(p, "examen"));
  assert.deepEqual([cuentaDe(p, "examen").preguntas, cuentaDe(p, "examen").respuestas_erroneas], [3, 1]);
  assert.ok(aceptar(p, m, A, T0 + 900_000).ok);
  assert.equal(p.cuenta, undefined, "no counters until the new attempt answers something");
  assert.equal(p.evaluaciones, undefined);
  assert.equal(p.activas.examen.fallos, undefined);
  contesta(p, A, "q1", BUENA);
  assert.deepEqual(cuentaDe(p, "examen"), { marcas: 0, marcas_erroneas: 0, desmarcados: 0, preguntas: 1, aciertos_primera: 1 });
});

test("pure: the list to review groups the misses by `tema` (a step without one stands for its text), most missed first, ties in file order, at most 3", () => {
  const paso = (id: string, tema?: string) => ({ id, tipo: "habla_con", texto: `Texto de ${id}`, pnj: "profe", ...(tema ? { tema } : {}) });
  const m = cargar([{ ...EXAMEN, pasos: [paso("a", "Ríos"), paso("b", "Mares"), paso("c", "Ríos"), paso("d"), paso("e", "Lunas")] }], [{ ...profe, dialogo: { entradas: [{ nodo: "nada" }], nodos: { nada: seguir } } }]).misiones.get("examen")!;
  assert.deepEqual(temasAFallar(m, {}), []);
  assert.deepEqual(temasAFallar(m, { a: 1, c: 2, b: 2 }), [{ tema: "Ríos", n: 3 }, { tema: "Mares", n: 2 }], "two steps of one topic add up");
  assert.deepEqual(temasAFallar(m, { e: 1, d: 1, b: 1 }), [{ tema: "Mares", n: 1 }, { tema: "Texto de d", n: 1 }, { tema: "Lunas", n: 1 }], "ties: the order of the quest file");
  assert.equal(temasAFallar(m, { a: 1, b: 1, d: 1, e: 1 }).length, 3, "at most 3");
  assert.deepEqual(temasAFallar(m, { zzz: 4, a: 1 }), [{ tema: "Ríos", n: 1 }], "a step the quest no longer has is ignored");
  assert.deepEqual(temasAFallar(m, { a: 0, b: -2 }), []);
});

test("pure: the card — the question counters are rows like any other (and take points), «Para repasar» lists the topics, «Todas a la primera» when none; no questions, no line", () => {
  const A = cargar(), m = A.misiones.get("examen")!, ev = m.evaluacion!;
  assert.deepEqual(ev.muestra, ["preguntas", "aciertos_primera", "respuestas_erroneas"]);
  const r = calcular(m, ev, { preguntas: 3, aciertos_primera: 1, respuestas_erroneas: 3 }, undefined, [], 0, { q1: 2, q3: 1 });
  assert.deepEqual(r.repasar, [{ tema: "Los ríos", n: 2 }, { tema: "Pregunta de la luna", n: 1 }]);
  assert.equal(r.puntos, 85);
  const fs = filas(m, ev, r);
  assert.deepEqual(fs.map((f) => [f.tipo, f.etiqueta, f.texto, f.resta]), [
    ["contador", "Preguntas respondidas", "3", 0], ["contador", "Acertadas a la primera", "1", 0], ["contador", "Respuestas erróneas", "3", 15],
    ["repaso", "Para repasar", "Los ríos (2), Pregunta de la luna (1)", 0],
  ]);
  assert.equal(resumen(fs), "Preguntas respondidas: 3; Acertadas a la primera: 1; Respuestas erróneas: 3; Para repasar: Los ríos (2), Pregunta de la luna (1)");
  const bien = filas(m, ev, calcular(m, ev, { preguntas: 3, aciertos_primera: 3 }, undefined, [], 0, undefined));
  assert.deepEqual(bien.at(-1), { tipo: "repaso", clave: "repaso", etiqueta: "Todas a la primera", valor: 0, texto: "", resta: 0 });
  assert.equal(resumen(bien), "Preguntas respondidas: 3; Acertadas a la primera: 3; Respuestas erróneas: 0; Todas a la primera");
  // a quest that asked no question: no key, no line (the card is the one it always was)
  const sin = calcular(m, ev, {}, undefined, [], 0, undefined);
  assert.equal("repasar" in sin, false);
  assert.equal(filas(m, ev, sin).some((f) => f.tipo === "repaso"), false);
  // the world's language: the words come from the catalogue (formato.ts), the author's own labels still win
  const en = cargarAventura(aventura(), { idioma: "en" }).aventura.misiones.get("examen")!.evaluacion!;
  assert.deepEqual([en.etiquetas["repaso-titulo"], en.etiquetas["repaso-ninguno"], en.etiquetas.preguntas], ["To review", "All right first time", "Questions answered"]);
  const propio = cargar([{ ...EXAMEN, evaluacion: { ...EVAL, etiquetas: { preguntas: "Contestadas" } } }]).misiones.get("examen")!;
  assert.equal(filas(propio, propio.evaluacion!, r)[0].etiqueta, "Contestadas");
});

// ---------- what is saved ----------
test("saved: the misses and the topics go to the store and come back; junk is dropped, never thrown; a world without questions saves the same bytes", () => {
  const A = cargar(), p = nuevoProgreso();
  assert.ok(aceptar(p, A.misiones.get("examen")!, A, T0).ok);
  const sin = JSON.stringify(p);
  assert.doesNotMatch(sin, /fallos|preguntas|repasar/, "nothing new until a question is answered");
  contesta(p, A, "q1", MALA_A); contesta(p, A, "q1", MALA_B);
  assert.deepEqual(leerProgreso(JSON.parse(JSON.stringify(p))), p);
  const hecha = nuevoProgreso();
  assert.ok(aceptar(hecha, A.misiones.get("examen")!, A, T0).ok);
  contesta(hecha, A, "q1", MALA_A); contesta(hecha, A, "q1", BUENA); contesta(hecha, A, "q2", BUENA); contesta(hecha, A, "q3", BUENA);
  assert.deepEqual(leerProgreso(JSON.parse(JSON.stringify(hecha))).evaluaciones, hecha.evaluaciones);
  // junk
  const v = JSON.parse(JSON.stringify(p));
  v.activas.examen.fallos = { q1: 3, "Mal Id": 2, q2: 0, q3: -1, q4: 1.5, q5: "x", q6: 500 };
  assert.deepEqual(leerProgreso(v).activas.examen.fallos, { q1: 3, q6: 99 }, "bad ids and counts dropped, a count capped at 99");
  for (const fallos of [[1, 2], "x", 7, null, {}, { q1: 0 }]) { v.activas.examen.fallos = fallos; assert.equal(leerProgreso(v).activas.examen.fallos, undefined, JSON.stringify(fallos)); }
  const w = JSON.parse(JSON.stringify(hecha));
  w.evaluaciones.examen.repasar = [{ tema: "A", n: 2 }, { tema: "", n: 1 }, { tema: "B", n: 0 }, { tema: 4, n: 1 }, null, "x", { tema: "C", n: 1.5 }, { tema: "D", n: 1 }, { tema: "E", n: 1 }, { tema: "F", n: 1 }];
  assert.deepEqual(leerProgreso(w).evaluaciones!.examen.repasar, [{ tema: "A", n: 2 }, { tema: "D", n: 1 }, { tema: "E", n: 1 }], "at most 3, malformed ones dropped");
  for (const repasar of ["x", 3, { tema: "A", n: 1 }, null]) { w.evaluaciones.examen.repasar = repasar; assert.equal("repasar" in leerProgreso(w).evaluaciones!.examen, false, JSON.stringify(repasar)); }
  w.evaluaciones.examen.repasar = []; assert.deepEqual(leerProgreso(w).evaluaciones!.examen.repasar, [], "an empty list is meaningful: all right first time");
  w.evaluaciones.examen.repasar = [{ tema: "x".repeat(200), n: 1 }];
  assert.ok(new TextEncoder().encode(leerProgreso(w).evaluaciones!.examen.repasar![0].tema).length <= 40, "a long topic is cut");
  // the question counters pass the read like any other counter by name
  const c = leerProgreso({ ...JSON.parse(JSON.stringify(hecha)), cuenta: { examen: { marcas: 0, marcas_erroneas: 0, desmarcados: 0, preguntas: 3, aciertos_primera: 2, respuestas_erroneas: -4 } } });
  assert.deepEqual(c.cuenta!.examen, { marcas: 0, marcas_erroneas: 0, desmarcados: 0, preguntas: 3, aciertos_primera: 2 });
});

test("saved: the list of misses is capped over the whole progress (FALLOS_MAX), the counters keep counting — and the worst case fits a 4 KB store value", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `${"p".repeat(30)}${String(i).padStart(2, "0")}`); // 32-byte step ids: the longest legal
  const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
  const p = nuevoProgreso();
  for (let i = 0; i < 4; i++) p.activas[`q${i}`] = { paso: 0, tiene: [], hechos: [] };
  let total = 0;
  for (const q of Object.keys(p.activas)) for (const paso of ids(16)) { contarFallos(p, [{ mision: q, paso, veredicto: "fallo" }]); total++; }
  assert.equal(Object.values(p.activas).reduce((t, a) => t + Object.keys(a.fallos ?? {}).length, 0), FALLOS_MAX, "listed steps stop at the cap");
  assert.equal(Object.values(p.cuenta!).reduce((t, c) => t + (c.respuestas_erroneas ?? 0), 0), total, "every wrong answer still counts");
  for (let i = 0; i < 200; i++) contarFallos(p, [{ mision: "q0", paso: ids(16)[0], veredicto: "fallo" }]);
  assert.equal(p.activas.q0.fallos![ids(16)[0]], 99, "a listed step stops at 99");
  assert.ok(bytes(p) <= STORE_VALUE_MAX);
  // a heavy progress: 4 saved cards (6 counters with long names, 8 phases), the counters of 8 quests — plus everything P17 can add
  const largo = "á".repeat(20), nombres = (n: number, pre: string) => Array.from({ length: n }, (_, i) => `${pre}${"c".repeat(20)}${i}`);
  const lleno = nuevoProgreso();
  lleno.evaluaciones = Object.fromEntries(nombres(4, "tarjeta-").map((k) => [k, { ms: 360_000_000, fases: Array(8).fill(360_000_000), cont: Object.fromEntries(nombres(6, "contador_").map((c) => [c, 9999])), puntos: 9999 }]));
  lleno.cuenta = Object.fromEntries(nombres(8, "cuenta-").map((k) => [k, { marcas: 9999, marcas_erroneas: 9999, desmarcados: 9999 }]));
  const sin = bytes(lleno);
  assert.ok(sin <= STORE_VALUE_MAX, `without P17's lists: ${sin} bytes`);
  for (const r of Object.values(lleno.evaluaciones)) r.repasar = [1, 2, 3].map(() => ({ tema: largo, n: 9999 }));
  for (const c of Object.values(lleno.cuenta)) Object.assign(c, { preguntas: 9999, aciertos_primera: 9999, respuestas_erroneas: 9999 });
  const con = bytes(lleno);
  assert.ok(con - sin <= 1500, `what the counters and the topics add to it: ${con - sin} bytes`);
  // …and the misses of 4 attempts in course on top: too big to store as it is, so the lists give way (never the counters, never the book)
  for (let i = 0; i < 4; i++) lleno.activas[`q${i}`] = { ...p.activas[`q${i}`], t0: 1e12, tb: Array(8).fill(1e12) };
  assert.ok(bytes(lleno) > STORE_VALUE_MAX, `the full thing does not fit: ${bytes(lleno)} bytes (else this test proves nothing)`);
  recortar(lleno);
  assert.ok(bytes(lleno) <= STORE_VALUE_MAX, `after recortar: ${bytes(lleno)} bytes of ${STORE_VALUE_MAX}`);
  assert.equal(Object.values(lleno.activas).some((a) => a.fallos), false, "the misses of the attempts in course went first");
  assert.equal(Object.keys(lleno.evaluaciones).length, 4, "no card was lost");
  assert.equal(Object.values(lleno.cuenta).every((c) => c.respuestas_erroneas === 9999), true, "no counter was lost");
  assert.deepEqual(leerProgreso(JSON.parse(JSON.stringify(lleno))), lleno, "and it reads back whole");
  // a progress that fits is not touched; `contarFallos` itself trims when the count that tips it over comes
  const antes = JSON.stringify(p); recortar(p); assert.equal(JSON.stringify(p), antes);
  const justo = JSON.parse(JSON.stringify(lleno)) as Progreso;
  for (const k of Object.keys(justo.evaluaciones!)) (justo.evaluaciones![k] as { repasar?: unknown }).repasar = [{ tema: largo, n: 9999 }, { tema: largo, n: 9999 }, { tema: largo, n: 9999 }];
  justo.activas.q0 = { paso: 0, tiene: [], hechos: [], tb: Array(16).fill(1e12), t0: 1e12 };
  contarFallos(justo, [{ mision: "q0", paso: ids(1)[0], veredicto: "fallo" }]);
  assert.ok(bytes(justo) <= STORE_VALUE_MAX, `${bytes(justo)}`);
});

// ---------- formats ----------
test("formats: step `tema` and option `neutra` — each mistake says where and how to fix it; absent changes nothing", () => {
  const conTema = (tema: unknown) => quien(leerMision({ ...EXAMEN, pasos: [{ ...EXAMEN.pasos[0], tema }, ...EXAMEN.pasos.slice(1)] }));
  assert.deepEqual(conTema("Los ríos"), []);
  assert.deepEqual(conTema("á".repeat(20)), [], "40 bytes is the limit");
  for (const malo of ["á".repeat(21), "", "  ", 4, null, ["x"], { a: 1 }]) {
    const e = conTema(malo);
    assert.ok(e.some((s) => s.startsWith("pasos[0].tema:") && /de 1 a 40 bytes/.test(s) && /Acórtelo o quítelo/.test(s)), JSON.stringify(malo) + " → " + e.join("|"));
  }
  const ok = leerMision({ ...EXAMEN, pasos: [{ ...EXAMEN.pasos[0], tema: "  Los ríos  " }] });
  assert.ok(ok.ok && ok.value.pasos[0].tema === "Los ríos", "trimmed");
  const sin = leerMision({ ...EXAMEN, pasos: [{ id: "a", tipo: "habla_con", texto: "t", pnj: "profe" }] });
  assert.ok(sin.ok && !("tema" in sin.value.pasos[0]), "no `tema`: the key does not even exist");
  // `neutra`
  const conNeutra = (neutra: unknown) => quien(leerPnj({ ...profe, dialogo: { ...dialogo, nodos: { ...dialogo.nodos, q1: { texto: "P", opciones: [{ texto: "Otra vez", neutra, ir: "ok" }] } } } }));
  assert.deepEqual(conNeutra(true), []);
  assert.deepEqual(conNeutra(false), [], "false is the same as absent");
  for (const malo of ["sí", 1, null, {}]) assert.ok(conNeutra(malo).some((s) => /nodos\.q1\.opciones\[0\]\.neutra:/.test(s) && /true/.test(s)), JSON.stringify(malo));
  const l = leerPnj(profe);
  assert.ok(l.ok && l.value.dialogo.nodos.q1.opciones[REPITE].neutra === true && !("neutra" in l.value.dialogo.nodos.q1.opciones[MALA_A]));
  assert.ok(l.ok && !("neutra" in l.value.dialogo.nodos.q1.opciones[MALA_A]), "absent stays absent");
  // the counters need no declaration: `muestra` takes them with their house labels
  assert.deepEqual(quien(leerMision(EXAMEN)), []);
});

// ---------- over the real plug ----------
const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
function plaza(o: { storage?: FileStorage; misiones?: Doc[]; pnj?: Doc[] } = {}) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: aventura(o.misiones, o.pnj), reloj: () => T0 }), log: () => {}, identitySign: sign, storage: o.storage, now: () => T0 });
  type Pagina = { s: ClientSession; t: ReturnType<Instance["join"]>; m: ReturnType<typeof crearCliente>["misiones"]; k: Keeper };
  const paginas: Pagina[] = [];
  const abrir = (k: Keeper = keeper()): Pagina => {
    const t = inst.join(paginas.length), cli = crearCliente();
    const s = new ClientSession(t, { features: cli.parts, identity: k, view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
    const p = { s, t, m: cli.misiones, k };
    paginas.push(p);
    return p;
  };
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of paginas) p.t.flush(); inst.tick(); for (const p of paginas) p.t.flush(); } };
  const ir = (p: Pagina, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); pump(12); };
  const eventos = (p: Pagina, nombre: string) => p.s.features.log.filter((e) => e.feature === "misiones" && e.event === nombre);
  /** Talk to the teacher and choose the option (1-based) of the question now open; leave the conversation by hand when it is not over. */
  const habla = (p: Pagina, opcion: number, texto?: string) => {
    p.m.hablar("profe"); pump(3);
    const d = p.m.dialogo()!;
    if (texto) assert.equal(d.opciones[opcion - 1], texto);
    p.m.elegir(opcion); pump(3);
  };
  const elige = (p: Pagina, opcion: number) => { p.m.elegir(opcion); pump(3); };
  return { inst, abrir, pump, ir, eventos, habla, elige };
}

test("over the plug: the server counts the answers, the page's book shows the counters, the end card says what to review, a restart keeps it", async () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "preguntas-"));
  const s1 = new FileStorage(dir), W = plaza({ storage: s1 });
  const a = W.abrir(); W.pump(3);
  W.ir(a, 1, 0);
  W.habla(a, 1, "Acepto."); a.m.adios(); W.pump(2);
  assert.equal(a.m.libro()[0].cuenta, undefined, "nothing asked yet: no counters in the book");
  // q1: wrong, the neutral one, wrong again, then right
  W.habla(a, MALA_A + 1, "Mala A");
  assert.equal(a.m.dialogo()!.texto, "No.");
  assert.deepEqual([a.m.libro()[0].cuenta?.respuestas_erroneas, a.m.libro()[0].cuenta?.preguntas], [1, 0], "the book follows each wrong answer at once");
  W.elige(a, 1); // «Otra vez.»: a node that is not a question, counts nothing
  assert.equal(a.m.libro()[0].cuenta?.respuestas_erroneas, 1);
  W.elige(a, REPITE + 1); // neutral
  assert.equal(a.m.libro()[0].cuenta?.respuestas_erroneas, 1);
  W.elige(a, MALA_B + 1);
  W.elige(a, 1); W.elige(a, BUENA + 1); // back to the question, then the right one
  assert.equal(a.m.dialogo()!.texto, "Bien.");
  assert.deepEqual(a.m.libro()[0].cuenta, { marcas: 0, marcas_erroneas: 0, desmarcados: 0, preguntas: 1, aciertos_primera: 0, respuestas_erroneas: 2 });
  a.m.adios(); W.pump(2);
  // q2 and q3 at once; one wrong answer on the last, whose topic is its text
  W.habla(a, BUENA + 1); a.m.adios(); W.pump(2);
  W.habla(a, MALA_A + 1); W.elige(a, 1); W.elige(a, BUENA + 1);
  assert.equal(a.m.libro()[0].estado, "hecha");
  const ev = a.m.evaluacion("examen")!;
  assert.ok(ev);
  assert.deepEqual(ev.filas.map((f) => [f.tipo, f.etiqueta, f.texto, f.resta]), [
    ["contador", "Preguntas respondidas", "3", 0], ["contador", "Acertadas a la primera", "1", 0], ["contador", "Respuestas erróneas", "3", 15],
    ["repaso", "Para repasar", "Los ríos (2), Pregunta de la luna (1)", 0],
  ]);
  assert.equal(ev.puntos, 85);
  assert.equal(ev.resumen, "Preguntas respondidas: 3; Acertadas a la primera: 1; Respuestas erróneas: 3; Para repasar: Los ríos (2), Pregunta de la luna (1)");
  assert.match(a.s.features.announcements.map((x) => x.text).join("\n"), /Evaluación: 85 puntos\. Preguntas respondidas: 3;.*Para repasar: Los ríos \(2\)/);
  // a second tab and a restart: the card is part of the saved progress
  await s1.flush();
  const W2 = plaza({ storage: new FileStorage(dir) });
  const b = W2.abrir(a.k); W2.pump(6);
  assert.deepEqual(b.m.evaluacion("examen"), ev);
  // a repeat of the quest starts again from zero, on the same server
  const repetir = (W: ReturnType<typeof plaza>, p: ReturnType<typeof W2.abrir>) => { W.ir(p, 1, 0); W.habla(p, 1, "Acepto."); p.m.adios(); W.pump(2); };
  repetir(W2, b);
  assert.equal(b.m.libro()[0].cuenta, undefined, "a new attempt: the counters are gone");
  for (let i = 0; i < 3; i++) { W2.habla(b, BUENA + 1); b.m.adios(); W2.pump(2); }
  const ev2 = b.m.evaluacion("examen")!;
  assert.equal(ev2.puntos, 100);
  assert.equal(ev2.resumen, "Preguntas respondidas: 3; Acertadas a la primera: 3; Respuestas erróneas: 0; Todas a la primera");
});

test("over the plug: a quest whose conversations ask no question (only a plain «report» option) counts nothing, sends no new field and its card has no line about them", () => {
  const habla = { texto: "Informe.", opciones: [{ texto: "Aquí lo tiene.", accion: avanza("examen"), ir: "ok" }] };
  const solo = { ...profe, dialogo: { entradas: [{ si: { mision: "examen", estado: "activa" }, nodo: "habla" }, ...dialogo.entradas.slice(3)], nodos: { pide: dialogo.nodos.pide, habla, ok: seguir, nada: seguir } } };
  const sinPreguntas = { ...EXAMEN, pasos: [{ id: "q1", tipo: "habla_con", texto: "Informe", pnj: "profe" }], evaluacion: { muestra: ["tiempo"], resta: {}, tiempo: { referencia_min: 5, resta_por_minuto: 1 } } };
  const W = plaza({ misiones: [sinPreguntas], pnj: [solo as unknown as Doc] });
  const a = W.abrir(); W.pump(3);
  W.ir(a, 1, 0);
  W.habla(a, 1, "Acepto."); a.m.adios(); W.pump(2);
  W.habla(a, 1, "Aquí lo tiene.");
  assert.equal(a.m.libro()[0].estado, "hecha");
  const ev = a.m.evaluacion("examen")!;
  assert.ok(ev);
  assert.deepEqual(ev.filas.map((f) => f.tipo), ["tiempo"], "no line about questions");
  assert.equal(a.m.libro()[0].cuenta, undefined);
  for (const e of W.eventos(a, "mision")) for (const k of ["preguntas", "aciertos", "falladas"]) assert.equal(k in (e.msg ?? {}) && (e.msg as Record<string, unknown>)[k] !== 0, false, `${k} in the event of a quest with no question`);
});
