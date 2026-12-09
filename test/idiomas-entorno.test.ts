// R-1 (second slice): the world's language reaches entorno/ too. A translation of `entorno/<file>` is
// aventura/idiomas/<lang>.entorno.<file>; the server reads it instead of the English file, saves keep both in step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TALLER } from "../packages/server/src/mundo-carpeta.ts";
import { paridad, palabrasDe, rutaTraducida } from "../packages/server/src/idiomas.ts";
import { inventario } from "../packages/server/src/mundo-zip.ts";
import { entornoEnIdioma } from "../packages/server/src/entorno-idioma.ts";
import { leerDisparadores } from "../features/disparadores/server.ts";

const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const ES = {
  schema: "numinia-engine/disparadores@1",
  disparadores: [{ id: "boton-rojo", nombre: "Botón rojo", tipo: "boton", x: 4, y: 0, z: -3, radio: 3, frase: "E: pulsar", cooldown: 2, receptores: [{ accion: "muestra", objeto: "Farolillo" }] }],
};
/** A world folder from the Taller: aventura/ + entorno/, `idioma` as asked, and (optionally) the Spanish cable. */
function mundo(idioma: string | null, conTraduccion: boolean): { aventura: string; entorno: string } {
  const raiz = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "idiomas-entorno-"));
  cpSync(join(TALLER, "aventura"), join(raiz, "aventura"), { recursive: true });
  cpSync(join(TALLER, "entorno"), join(raiz, "entorno"), { recursive: true });
  const fp = join(raiz, "aventura", "ficha.json"), f = json(fp);
  if (idioma) f.idioma = idioma;
  writeFileSync(fp, JSON.stringify(f));
  if (idioma) { const tp = join(raiz, "aventura", rutaTraducida(idioma, "ficha.json")); if (existsSync(tp)) writeFileSync(tp, JSON.stringify({ ...json(tp), idioma })); } // the sheet's own parity check wants `idioma` on both sides
  const t = join(raiz, "aventura", rutaTraducida("es", "entorno/disparadores.json"));
  if (conTraduccion) writeFileSync(t, JSON.stringify(ES, null, 2)); // the test brings its own copy (the template's is checked in idiomas.test.ts)
  else rmSync(t, { force: true });
  return { aventura: join(raiz, "aventura"), entorno: join(raiz, "entorno") };
}
const nombres = (d: unknown) => leerDisparadores(d).disparadores.map((x) => x.nombre);

test("palabrasDe: only the words come back from the English file; ids, numbers and new lines stay", () => {
  const base = { id: "a", titulo: "Hi", lista: [{ id: "x", nombre: "Red", n: 1 }, { id: "y", nombre: "Blue", n: 2 }], notas: "n" };
  const nuevo = { id: "a", titulo: "Hola", lista: [{ id: "y", nombre: "Azul", n: 5 }, { id: "z", nombre: "Verde", n: 3 }], notas: "notas" };
  assert.deepEqual(palabrasDe(base, nuevo), { id: "a", titulo: "Hi", lista: [{ id: "y", nombre: "Blue", n: 5 }, { id: "z", nombre: "Verde", n: 3 }], notas: "n" });
  assert.deepEqual(palabrasDe(undefined, nuevo), nuevo, "no English file: the data as it is");
  assert.deepEqual(palabrasDe({ frases: ["a", "b"] }, { frases: ["uno", "dos"] }), { frases: ["a", "b"] }, "lists without ids pair by place when they have the same length");
  assert.deepEqual(palabrasDe({ frases: ["a"] }, { frases: ["uno", "dos"] }), { frases: ["uno", "dos"] }, "a list that changed length is not guessed");
});

test("a Spanish world reads the Spanish cable; English and a world without the translation read the English one", () => {
  const es = mundo("es", true), leerEs = entornoEnIdioma(es.entorno, es.aventura);
  assert.deepEqual(nombres(leerEs.leer("disparadores.json")), ["Botón rojo"]);
  assert.equal((leerEs.leer("disparadores.json") as typeof ES).disparadores[0].frase, "E: pulsar");
  assert.equal(leerEs.leer("pesca.json") !== undefined, true, "a file with no translation: the English one");
  assert.equal(leerEs.leer("no-existe.json"), undefined);
  const en = mundo(null, true);
  assert.deepEqual(nombres(entornoEnIdioma(en.entorno, en.aventura).leer("disparadores.json")), ["Red button"], "English by default, even if the translation is there");
  const sin = mundo("es", false);
  assert.deepEqual(nombres(entornoEnIdioma(sin.entorno, sin.aventura).leer("disparadores.json")), ["Red button"], "idioma es but no translation (or a broken one): English, the world still loads");
});

test("saving a cable in a Spanish world keeps both files: Spanish in the translation, English words in the English file", () => {
  const m = mundo("es", true), io = entornoEnIdioma(m.entorno, m.aventura);
  const actual = io.leer("disparadores.json") as typeof ES;
  const nuevo = { ...actual, disparadores: [...actual.disparadores, { id: "zona-azul", nombre: "Zona azul", tipo: "zona", x: 1, y: 0, z: 1, radio: 2, receptores: [{ accion: "muestra", objeto: "Farolillo" }] }] };
  io.escribir("disparadores.json", nuevo, { nuevo: false });
  const base = json(join(m.entorno, "disparadores.json")), trad = json(join(m.aventura, rutaTraducida("es", "entorno/disparadores.json")));
  assert.equal(base.disparadores[0].nombre, "Red button", "the English file keeps its English words");
  assert.equal(base.disparadores[0].frase, "E: press");
  assert.deepEqual(base.disparadores.map((d: { id: string }) => d.id), ["boton-rojo", "zona-azul"]);
  assert.deepEqual(trad.disparadores.map((d: { nombre: string }) => d.nombre), ["Botón rojo", "Zona azul"], "the translation has the new cable: a restart does not lose it");
  assert.deepEqual(paridad(base, trad), [], "still only words apart");
  assert.deepEqual(nombres(io.leer("disparadores.json")), ["Botón rojo", "Zona azul"], "and it reads back");
});

test("saving without a translation writes the English file as always; a broken translation is never overwritten", () => {
  const sin = mundo("es", false);
  entornoEnIdioma(sin.entorno, sin.aventura).escribir("disparadores.json", { ...ES, disparadores: [] }, { nuevo: false });
  assert.deepEqual(json(join(sin.entorno, "disparadores.json")).disparadores, []);
  assert.equal(existsSync(join(sin.aventura, rutaTraducida("es", "entorno/disparadores.json"))), false, "no translation file is made out of nothing");
  const rota = mundo("es", true), t = join(rota.aventura, rutaTraducida("es", "entorno/disparadores.json"));
  writeFileSync(t, "{ not json");
  entornoEnIdioma(rota.entorno, rota.aventura).escribir("disparadores.json", { ...ES, disparadores: [] }, { nuevo: false });
  assert.equal(readFileSync(t, "utf8"), "{ not json", "the hand-written translation is left as it was");
});

test("tools/aventura.ts checks entorno translations: a faithful one passes, one that moves a number or has no English file fails", () => {
  const m = mundo("es", true), correr = () => spawnSync(process.execPath, ["tools/aventura.ts", m.aventura], { encoding: "utf8" });
  const ok = correr();
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, /idioma: es; translations: es \(\d+ files\)/);
  assert.match(ok.stdout, /entorno translated: disparadores\.json/);
  const t = join(m.aventura, rutaTraducida("es", "entorno/disparadores.json")), v = json(t);
  v.disparadores[0].x = 5; writeFileSync(t, JSON.stringify(v));
  const mal = correr();
  assert.equal(mal.status, 1);
  assert.match(mal.stdout, /idiomas\/es\.entorno\.disparadores\.json\/disparadores\/0\/x: must be the same value in every language/);
  v.disparadores[0].x = 4; writeFileSync(t, JSON.stringify(v));
  writeFileSync(join(m.aventura, rutaTraducida("es", "entorno/fantasma.json")), JSON.stringify({}));
  const sinBase = correr();
  assert.equal(sinBase.status, 1);
  assert.match(sinBase.stdout, /there is no entorno\/fantasma\.json to translate/);
});

test("the Taller carries the Spanish cable, faithful to the English one, and the world zip carries it inside aventura/", () => {
  const es = json(join(TALLER, "aventura", rutaTraducida("es", "entorno/disparadores.json"))), en = json(join(TALLER, "entorno", "disparadores.json"));
  assert.deepEqual(paridad(en, es), []);
  assert.equal(es.disparadores[0].nombre, "Botón rojo", "the name the Spanish missions and Lumen use");
  assert.equal(es.disparadores[0].frase, "E: pulsar");
  const rutas = inventario({ datos: join(TALLER, "no-hay"), subidas: null, aventura: join(TALLER, "aventura"), entorno: join(TALLER, "entorno") }).map((i) => i.ruta);
  assert.ok(rutas.includes("aventura/idiomas/es.entorno.disparadores.json"), "inside the zip");
});
