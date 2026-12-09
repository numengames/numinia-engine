// The page asks for the hills when «naturaleza:mundo» OR «espacio-base:mundo» is on, whatever order the entries come in. It used to look at
// the first of the two only: a world with nature off and the espacio base on predicted a flat floor, so every snapshot walking uphill was a
// «correction» (the server had the body at y 0.2…5 m, the page at 0) and the avatar drew the jump pose on a slope.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pideTerrenoElEstado } from "../packages/sim/src/index.ts";
import { terrenoDelEstado } from "../packages/sim/src/terreno-malla.ts";

const nat = (activa: boolean): [string, Record<string, unknown>] => ["naturaleza:mundo", { activa, semilla: 1234 }];
const base = (activa: boolean): [string, Record<string, unknown>] => ["espacio-base:mundo", { activa, semilla: 42 }];

test("nature off and the base on, in either order: the page asks for the terrain (it used to stop at the first key)", () => {
  assert.equal(pideTerrenoElEstado([nat(false), base(true)]), true);
  assert.equal(pideTerrenoElEstado([base(true), nat(false)]), true);
});

test("each one alone, and both off or none: what the simulation would build is what the page asks for", () => {
  for (const estado of [[nat(true)], [base(true)], [nat(true), base(false)], [nat(false), base(true)], [nat(false), base(false)], [base(false)], [], [["entorno:zona", { suelo: "ninguno" }] as [string, Record<string, unknown>]]]) {
    assert.equal(pideTerrenoElEstado(estado), terrenoDelEstado(estado) !== null, JSON.stringify(estado));
  }
});
