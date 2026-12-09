// DOC1: text the player or an agent reads must not drift from the code.
//  (a) a setting's note is a caveat true TODAY, never a promise («Llega con H5», «todavía no»): the engine's registry, its Spanish
//      notes and any `nota:` a feature declares in its own source;
//  (b) every docs/extender/*.md file is listed in the index of docs/EXTENDER.md (a piece nobody can find is a piece nobody uses).
// The checks are pure functions over data, so the last tests feed them a bad text and prove they notice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AJUSTES_MOTOR, ES_NOTAS } from "../packages/client/src/ajustes-motor.ts";

/** Words of a promise: a note says what is true now, not what will arrive. English and Spanish. */
const PROMESA = /llega con|llegará|todav[ií]a no|pr[oó]ximamente|arrives with|coming soon|not yet|will arrive/i;

/** Notes of a list of settings (English as declared, Spanish from `esNotas`) that read like a promise. */
export function notasConPromesa(lista: readonly { grupo?: string; id: string; nota?: string }[], esNotas: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  for (const d of lista) {
    const k = `${d.grupo}.${d.id}`;
    if (d.nota && PROMESA.test(d.nota)) out.push(`${k} (English note in packages/client/src/ajustes-motor.ts): «${d.nota}» promises something: say what is true today or delete the note`);
  }
  for (const [k, n] of Object.entries(esNotas)) {
    if (PROMESA.test(n)) out.push(`${k} (ES_NOTAS in packages/client/src/ajustes-motor.ts): «${n}» promises something: say what is true today or delete the note`);
  }
  return out;
}

/** Lines of a source text that declare a `nota:` which reads like a promise (a feature's own settings). */
export function lineasConPromesa(fichero: string, texto: string): string[] {
  const out: string[] = [];
  texto.split("\n").forEach((l, i) => { if (/\bnota\s*:\s*[T("'`]/.test(l) && PROMESA.test(l)) out.push(`${fichero}:${i + 1}: a setting note promises something: say what is true today or delete the note`); });
  return out;
}

/** The docs/extender files whose name the index never mentions. */
export function sinIndice(ficheros: readonly string[], indice: string): string[] {
  return ficheros.filter((f) => !indice.includes(`extender/${f}`)).map((f) => `docs/extender/${f}: add ONE line to the index of docs/EXTENDER.md ("- [Title](extender/${f})")`);
}

test("settings notes: none of the engine's (English or Spanish) promises what has not arrived", () => {
  assert.deepEqual(notasConPromesa(AJUSTES_MOTOR as { grupo?: string; id: string; nota?: string }[], ES_NOTAS), []);
});

test("settings notes: no feature declares a note that promises what has not arrived", () => {
  const faltas: string[] = [];
  for (const dir of readdirSync("features", { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of readdirSync(`features/${dir.name}`)) {
      if (!f.endsWith(".ts")) continue;
      faltas.push(...lineasConPromesa(`features/${dir.name}/${f}`, readFileSync(`features/${dir.name}/${f}`, "utf8")));
    }
  }
  assert.deepEqual(faltas, []);
});

test("docs/EXTENDER.md lists every docs/extender/*.md", () => {
  const ficheros = readdirSync("docs/extender").filter((f) => f.endsWith(".md")).sort();
  assert.ok(ficheros.length > 40, "the folder was read");
  assert.deepEqual(sinIndice(ficheros, readFileSync("docs/EXTENDER.md", "utf8")), []);
});

test("the guards notice: a promise in a note, in the Spanish table, in a feature's source, and a file the index forgot", () => {
  assert.equal(notasConPromesa([{ grupo: "sonido", id: "x", nota: "Arrives with H5: nothing sounds yet." }], {}).length, 1);
  assert.equal(notasConPromesa([{ grupo: "sonido", id: "x", nota: "Reloads the page when changed." }], { "sonido.x": "Llega con H5: todavía no suena nada." }).length, 1);
  assert.equal(notasConPromesa([{ grupo: "interfaz", id: "aparato", nota: "Reloads the page when changed." }], { "interfaz.aparato": "Recarga la página al cambiarlo." }).length, 0);
  assert.equal(lineasConPromesa("features/x/feature.ts", "  { id: 'a', nota: T(\"Coming soon\", \"Próximamente\") },\n  { id: 'b', nota: \"Cambia al recargar\" },").length, 1);
  const falta = sinIndice(["a.md", "b.md"], "- [A](extender/a.md)");
  assert.equal(falta.length, 1);
  assert.match(falta[0] as string, /docs\/extender\/b\.md: add ONE line/);
});
