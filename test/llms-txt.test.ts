// llms-txt: the one-page map every AI reads first must stay a map. No wall-of-text lines (the detail lives in
// docs/extender/<piece>.md), every path it names exists, and the contract sections stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname, "..");
const texto = readFileSync(join(raiz, "llms.txt"), "utf8");
const lineas = texto.split("\n");

const MAX_LINEA = 400;

test("llms.txt: no line is longer than 400 characters (move the detail to docs/extender/<piece>.md and leave a pointer)", () => {
  const largas = lineas
    .map((l, i) => ({ n: i + 1, largo: l.length, ini: l.slice(0, 50) }))
    .filter((l) => l.largo > MAX_LINEA);
  assert.deepEqual(
    largas,
    [],
    `llms.txt lines over ${MAX_LINEA} characters: ${largas.map((l) => `line ${l.n} (${l.largo}) «${l.ini}…»`).join("; ")}. ` +
      "Put the detail in docs/extender/<piece>.md (create it and add one line to docs/EXTENDER.md if none exists) and keep one short bullet here.",
  );
});

test("llms.txt: every docs/, features/, packages/, apps/, tools/, test/ and skills/ path it names exists", () => {
  const re = /\b(?:docs|features|packages|apps|tools|test|skills)\/[A-Za-z0-9_.\-/]*[A-Za-z0-9_]/g;
  const faltan: string[] = [];
  lineas.forEach((l, i) => {
    for (const m of l.matchAll(re)) {
      const ini = m.index ?? 0;
      const sig = l[ini + m[0].length];
      if (sig === "<" || sig === "*") continue; // a pattern such as features/<id>/, not a path
      if (/[.-]$/.test(m[0])) continue;
      if (!existsSync(join(raiz, m[0]))) faltan.push(`line ${i + 1}: ${m[0]}`);
    }
  });
  assert.deepEqual(faltan, [], `llms.txt names paths that do not exist: ${faltan.join(", ")}. Fix the path or drop the mention.`);
});

test("llms.txt: the contract sections stay, and the first four keep their order", () => {
  const secciones = lineas.filter((l) => l.startsWith("## ")).map((l) => l.slice(3));
  const quedan = ["Layers", "Packages", "Commands", "Contracts you must not break", "Limits and numbers"];
  const orden: number[] = [];
  for (const q of quedan) {
    const i = secciones.findIndex((s) => s === q || s.startsWith(q + " ("));
    assert.ok(i >= 0, `llms.txt lost its section «${q}»: it is part of the contract AIs rely on`);
    orden.push(i);
  }
  assert.deepEqual([...orden].sort((a, b) => a - b), orden, "the sections must stay in this order: " + quedan.join(", "));
  assert.ok(lineas[0].startsWith("# numinia-engine"), "first line is the title");
});

test("llms.txt: every doc/extender page it points at is listed in docs/EXTENDER.md or is an older page", () => {
  const indice = readFileSync(join(raiz, "docs", "EXTENDER.md"), "utf8");
  const nuevas = ["rueda-de-movimientos", "salto-y-avatares-de-la-casa", "densidad-y-marcos-de-la-interfaz", "funciones-de-un-mundo", "mapa-y-ficha", "graboso", "entorno-y-elementos", "pantallas-web", "simulador-de-economia"];
  for (const n of nuevas) {
    assert.ok(texto.includes(`docs/extender/${n}.md`), `llms.txt should point at docs/extender/${n}.md`);
    assert.ok(indice.includes(`extender/${n}.md`), `docs/EXTENDER.md should list extender/${n}.md`);
  }
});
