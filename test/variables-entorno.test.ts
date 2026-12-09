// The table of environment variables stays complete: every variable the code reads has an entry with a
// description, no entry outlives its reader, and the generated md is current. Fix: `npm run variables:entorno`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { escanear, generar, leerMeta, SALIDA } from "../tools/variables-entorno.ts";

const lecturas = escanear();
const meta = leerMeta();
const COMANDO = "run `npm run variables:entorno`, then fill the new entry in docs/variables-entorno.json";

test("the scan finds the variables the server and the agent read", () => {
  const nombres = new Set(lecturas.map((l) => l.nombre));
  for (const n of ["MOTOR_MUNDO", "MOTOR_SECRET", "MOTOR_QA_TRAZA", "CEREBRO_CLAVE", "PORT", "E2E_SERVER_PORT"]) assert.ok(nombres.has(n), `${n} not found by the scan`);
  assert.ok(!nombres.has("PROD"), "import.meta.env is not the process environment");
  assert.ok(lecturas.length >= 100, `only ${lecturas.length} variables found: did the scan break?`);
});

test("every variable the code reads has an entry with a description", () => {
  const sin = lecturas.filter((l) => !meta[l.nombre]?.what?.trim()).map((l) => `${l.nombre} (${l.donde})`);
  assert.deepEqual(sin, [], `no description for: ${sin.join(", ")}. ${COMANDO}`);
});

test("every entry is complete (default, where, secret)", () => {
  for (const [n, m] of Object.entries(meta)) {
    assert.ok(m.default?.trim(), `${n}: empty default`);
    assert.ok(["server", "tool", "test", "deploy"].includes(m.where), `${n}: where must be server|tool|test|deploy`);
    assert.equal(typeof m.secret, "boolean", `${n}: secret must be true or false`);
  }
});

test("no entry for a variable the code no longer reads", () => {
  const leidas = new Set(lecturas.map((l) => l.nombre));
  const huerfanas = Object.keys(meta).filter((n) => !leidas.has(n));
  assert.deepEqual(huerfanas, [], `entries nobody reads: ${huerfanas.join(", ")}: remove them from docs/variables-entorno.json`);
});

test("docs/extender/variables-de-entorno.md is what the generator writes", () => {
  assert.equal(readFileSync(SALIDA, "utf8"), generar(lecturas, meta), "docs/extender/variables-de-entorno.md is stale: run `npm run variables:entorno`");
});

test("a secret's value never appears in the table", () => {
  const md = generar(lecturas, meta);
  assert.ok(!/\b(Bearer|sk-ant-)/.test(md));
  for (const n of Object.keys(meta).filter((k) => meta[k].secret)) assert.ok(md.includes(`\`${n}\``), `${n} missing from the table`);
});
