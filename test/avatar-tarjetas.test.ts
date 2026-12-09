// The avatar chooser's list as data (apps/plaza/avatar-tarjetas.ts): the cards, which one you wear, the keyboard step over a grid,
// and the credit of a house avatar. The picker's DOM is checked in the browser (tools/e2e-piernas/avatar-selector.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import catalogo from "../activos/avatares/catalogo.json" with { type: "json" };
import { actual, autoresDeCasa, pasoEnRejilla, tarjetasDe } from "../apps/plaza/avatar-tarjetas.ts";
import { creditoDeCasa } from "../apps/plaza/catalogo-avatares.ts";

const casas = catalogo.modelos.map((m) => ({ id: m.id, nombre: m.nombre }));
const MUNDO = [{ id: "cian", nombre: "Cian", sha256: "a".repeat(64), url: "", miniatura: "http://x/a/" + "b".repeat(64) + ".png", licencia: "CC-BY-4.0", creditoUrl: "https://creativecommons.org/licenses/by/4.0/", credito: "Someone (CC BY)" }];

test("one card per house avatar, then one per world avatar, each with its licence and what choosing it sends", () => {
  const t = tarjetasDe(casas, casas.length, MUNDO);
  assert.equal(t.length, casas.length + 1);
  assert.deepEqual(t.slice(0, casas.length).map((x) => x.seccion), casas.map(() => "casa"));
  assert.deepEqual(t[0].elegir, { tipo: "casa", modelo: 0 });
  assert.equal(t[0].clave, "casa:0");
  assert.match(t[0].miniatura ?? "", /^\/retratos\/.+-busto\.webp$/, "a house avatar shows its bust portrait");
  const w = t[casas.length];
  assert.equal(w.seccion, "mundo");
  assert.equal(w.licencia, "CC BY 4.0");
  assert.equal(w.clave, `subido:${"a".repeat(64)}`);
  assert.deepEqual(w.elegir, { tipo: "subido", sha: "a".repeat(64) });
  assert.equal(w.creditoUrl, "https://creativecommons.org/licenses/by/4.0/");
});

test("uploads pushed after the house models are never cards of their own", () => {
  const conSubidos = [...casas, { nombre: "Uploaded avatar" }];
  assert.equal(tarjetasDe(conSubidos, casas.length, []).length, casas.length);
});

test("which card you wear: the recorded choice (wrapped), an upload by hash, or the per-entity default", () => {
  const n = casas.length, def = (k: number) => 2 % k;
  assert.equal(actual({ tipo: "casa", modelo: 1 }, n, def), "casa:1");
  assert.equal(actual({ tipo: "casa", modelo: n + 1 }, n, def), "casa:1", "an index past the end wraps like the renderer's");
  assert.equal(actual({ tipo: "casa", modelo: -1 }, n, def), `casa:${n - 1}`);
  assert.equal(actual({ tipo: "subido", sha: "c".repeat(64) }, n, def), `subido:${"c".repeat(64)}`);
  assert.equal(actual(undefined, n, def), `casa:${2 % n}`, "no choice yet: the default the renderer draws");
  assert.equal(actual({ tipo: "modelo" }, n, def), null, "a body of the world has no card");
  assert.equal(actual(undefined, 0, def), null, "no house catalogue: no card");
});

test("the house credit is the author's name, without the wallet tail some authors carry", () => {
  assert.equal(creditoDeCasa("nomad-for-the-oracles")?.autor, "PabloFM");
  assert.equal(creditoDeCasa("astrodisco")?.autor, "Polygonal Mind");
  assert.equal(creditoDeCasa("astrodisco")?.licencia, "CC0");
  assert.equal(creditoDeCasa("nope"), null);
  assert.deepEqual(autoresDeCasa(tarjetasDe(casas, casas.length, [])).sort(), ["PabloFM", "Polygonal Mind"]);
});

test("arrows move over a grid of 3 columns and stop at the edges; Home and End jump; other keys are not ours", () => {
  assert.equal(pasoEnRejilla("ArrowRight", 0, 5, 3), 1);
  assert.equal(pasoEnRejilla("ArrowLeft", 0, 5, 3), 0);
  assert.equal(pasoEnRejilla("ArrowDown", 1, 5, 3), 4);
  assert.equal(pasoEnRejilla("ArrowDown", 2, 5, 3), 4, "the last row is shorter: land on its last card");
  assert.equal(pasoEnRejilla("ArrowDown", 4, 5, 3), 4);
  assert.equal(pasoEnRejilla("ArrowUp", 4, 5, 3), 1);
  assert.equal(pasoEnRejilla("Home", 3, 5, 3), 0);
  assert.equal(pasoEnRejilla("End", 0, 5, 3), 4);
  assert.equal(pasoEnRejilla("Enter", 0, 5, 3), null);
  assert.equal(pasoEnRejilla("ArrowRight", 0, 0, 3), null);
});
