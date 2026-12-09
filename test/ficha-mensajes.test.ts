// docs/FICHA-TECNICA.md's message table is the wire contract an outsider (or an LLM) reads: every message id of `MSG` must have a row there,
// and the sizes the rows of the conditions-of-entry messages, PONG and LEYENDO quote are checked against the encoders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  encodePong, encodePedirCondiciones, encodeAceptar, encodeLeyendo, ACEPTAR_MAX, LEYENDO_POR_MENSAJE, WS_FRAME_MAX,
} from "../packages/net/src/index.ts";

const leer = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const fuente = leer("../packages/net/src/index.ts");
const ficha = leer("../docs/FICHA-TECNICA.md");

/** The `MSG` constant, read as text: `{ INPUT: 1, SNAPSHOT: 2, … }` -> [[“INPUT”, 1], …]. */
function mensajes(): [string, number][] {
  const m = /export const MSG = \{([^}]*)\} as const;/.exec(fuente);
  assert.ok(m, "could not find `export const MSG = { … } as const;` in packages/net/src/index.ts: if it moved, update test/ficha-mensajes.test.ts");
  const out = [...m[1].matchAll(/([A-Z_0-9]+)\s*:\s*(\d+)/g)].map((x): [string, number] => [x[1], Number(x[2])]);
  assert.ok(out.length >= 17, `read only ${out.length} message ids from MSG`);
  return out;
}

test("ficha: every MSG id has a row in docs/FICHA-TECNICA.md's message table", () => {
  for (const [nombre, id] of mensajes()) {
    assert.ok(ficha.includes(`| ${nombre} (${id})`), `add a row for MSG.${nombre} (${id}) to docs/FICHA-TECNICA.md (table «Presupuesto de tamaño de mensajes»: direction, cap, what it is for, margin, biggest real size, state)`);
  }
});

test("ficha: no row names a message id the wire does not have, and the id matches its name", () => {
  const ids = new Map(mensajes());
  const tabla = ficha.split("\n").filter((l) => /^\| [A-Z_]+ \(\d+\)/.test(l));
  assert.ok(tabla.length >= ids.size, "the message table has fewer rows than MSG has ids");
  for (const l of tabla) {
    const [, nombre, id] = /^\| ([A-Z_]+) \((\d+)\)/.exec(l)!;
    assert.equal(ids.get(nombre), Number(id), `docs/FICHA-TECNICA.md row «${nombre} (${id})» does not match MSG.${nombre} = ${ids.get(nombre)} in packages/net/src/index.ts`);
  }
});

test("ficha: the sizes quoted for PONG, CONDICIONES (ask), ACEPTAR and LEYENDO are the encoders' real ones", () => {
  assert.equal(encodePong(0xffffffff).length, 5, "PONG row says 5");
  assert.equal(encodePedirCondiciones().length, 1, "CONDICIONES (13), pedir row says 1");
  assert.equal(ACEPTAR_MAX, 900, "ACEPTAR row says 900");
  assert.ok(ACEPTAR_MAX < WS_FRAME_MAX, "ACEPTAR must stay under the 1024 cut");
  assert.equal(WS_FRAME_MAX - ACEPTAR_MAX, 124, "ACEPTAR row says 124 bytes under the cut");
  assert.equal(encodeAceptar({ versiones: { casa: "ejemplo-1" }, datos: ["informe"] })!.length, 55, "ACEPTAR row: the example is 55");
  assert.equal(encodeAceptar({ versiones: {}, datos: [] })!.length, 28, "ACEPTAR row: refusing everything is 28");
  const versiones = { casa: "v".repeat(40), comunidad: "v".repeat(40) }, id = "d".repeat(32);
  assert.equal(encodeAceptar({ versiones, datos: Array(21).fill(id) })!.length, 866, "ACEPTAR row: the biggest that fits is 866 (2 layers, 21 ids)");
  assert.equal(encodeAceptar({ versiones, datos: Array(22).fill(id) }), null, "ACEPTAR row: a 22nd id does not fit");
  assert.equal(encodeLeyendo([{ entidad: 5, leyendo: true }])!.length, 4, "LEYENDO row: one change is 4");
  assert.equal(LEYENDO_POR_MENSAJE, 300, "LEYENDO row says 300 entities per message");
  assert.equal(encodeLeyendo(Array.from({ length: LEYENDO_POR_MENSAJE }, (_, i) => ({ entidad: i, leyendo: true })))!.length, 901, "LEYENDO row: a full list is 901");
  assert.equal(WS_FRAME_MAX - 901, 123, "LEYENDO row says 123 bytes under the cut");
});
