// The feature index (docs/FUNCIONES.md) lists every features/<id>/ that has a feature.ts and equals what its generator writes.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FICHERO, ORDEN, filas, generar, primeraFrase } from "../tools/indice-funciones.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const carpetas = readdirSync(join(RAIZ, "features"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(RAIZ, "features", d.name, "feature.ts"))).map((d) => d.name).sort();

test("docs/FUNCIONES.md mentions every features/<id>/ folder that has a feature.ts", () => {
  const texto = readFileSync(join(RAIZ, FICHERO), "utf8");
  assert.ok(carpetas.length > 0);
  for (const c of carpetas) assert.ok(texto.includes(`\`features/${c}/\``), `${FICHERO} does not list features/${c}/: run \`${ORDEN}\``);
});

test("docs/FUNCIONES.md equals the generator's output", async () => {
  assert.equal(readFileSync(join(RAIZ, FICHERO), "utf8"), await generar(RAIZ), `${FICHERO} is stale: run \`${ORDEN}\``);
});

test("every row has an id, a purpose and a feature of its own; folders without feature.ts are skipped", async () => {
  const rows = await filas(RAIZ);
  assert.ok(rows.length >= carpetas.length, "at least one row per folder");
  assert.deepEqual([...new Set(rows.map((r) => r.carpeta))], carpetas);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, "feature ids are unique");
  for (const r of rows) assert.ok(r.proposito.length > 0, `${r.id} has no purpose`);
  assert.ok(!rows.some((r) => r.carpeta === "cliente.ts" || r.carpeta === "mundo.ts"));
});

test("primeraFrase takes the first sentence and caps long ones", () => {
  assert.equal(primeraFrase("Una frase que ya dice bastante de la pieza entera. Otra cosa."), "Una frase que ya dice bastante de la pieza entera.");
  assert.equal(primeraFrase("Caer no es morir. La tercera etapa de la vida de una persona."), "Caer no es morir. La tercera etapa de la vida de una persona.");
  assert.equal(primeraFrase("sin punto"), "sin punto");
  assert.ok(primeraFrase("x".repeat(400)).length <= 160);
});
