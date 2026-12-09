// particulas@1 (H8b): a world's own emitters as files — valid ones load, bad ones say where and how to fix, the engine's
// built-in emitters are themselves valid files, and the template's example loads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { leerParticulas, leerEmisores, PARTICULAS, PARTICULAS_MAX } from "../packages/schema/src/particulas.ts";
import type { Emisor } from "../packages/schema/src/particulas.ts";
import { LLAMAS, CHISPAS, HUMO, POLVO } from "../packages/render/src/elementos.ts";
import type { EmisorDef } from "../packages/render/src/particulas.ts";

const base = () => ({
  formato: PARTICULAS, id: "chispas-azules", nombre: "Blue sparks", forma: "cono", radio: 0.25, ritmo: 10, vida: [0.8, 1.6], velocidad: [0, 3, 0], dispersion: 0.9,
  tamano: [[0, 1], [1, 0.3]], tamanoMax: 0.07, giro: [0, 0], color: [[0, 0.5, 0.7, 1], [1, 0.1, 0.2, 1]], alfa: [[0, 1], [0.7, 1], [1, 0]], mezcla: "aditiva", gravedad: -1.4, viento: 0.4,
});
const motivos = (o: unknown) => { const r = leerParticulas(o, "x.json"); return r.ok ? [] : r.issues.map((i) => `${i.path}: ${i.message}`); };

test("the file's emitter has the shape the renderer draws (the type is the renderer's)", () => {
  const r = leerParticulas(base());
  assert.ok(r.ok);
  const e: EmisorDef = r.value.emisor; // compile-time: assignable to what render draws
  const f: Emisor = LLAMAS; // and the other way round: the built-ins are valid emitters
  assert.equal(e.forma, "cono");
  assert.equal(f.forma, "cono");
  assert.equal(r.value.nombre, "Blue sparks");
});

test("the engine's own flames, sparks, smoke and dust, written as files, load (the format can say everything the built-ins say)", () => {
  for (const [id, def] of Object.entries({ llamas: LLAMAS, chispas: CHISPAS, humo: HUMO, polvo: POLVO })) {
    const r = leerParticulas({ formato: PARTICULAS, id, ...JSON.parse(JSON.stringify(def)) });
    assert.ok(r.ok, `${id}: ${r.ok ? "" : JSON.stringify(r.issues)}`);
  }
});

test("bad files say where and how to fix it; nothing throws", () => {
  assert.match(motivos(null)[0], /un objeto/);
  assert.match(motivos([])[0], /un objeto/);
  assert.deepEqual(motivos({ ...base(), formato: "otro" }), ["x.json.formato: ha de ser \"particulas@1\""]);
  assert.match(motivos({ ...base(), id: "Mal Id" })[0], /^x\.json\.id: minúsculas/);
  assert.match(motivos({ ...base(), forma: "cubo" })[0], /x\.json\.forma: una de: punto, esfera, cono, caja/);
  assert.match(motivos({ ...base(), mezcla: "x" })[0], /x\.json\.mezcla/);
  assert.match(motivos({ ...base(), ritmo: 0 })[0], /x\.json\.ritmo: un número de 0\.1 a 200/);
  assert.match(motivos({ ...base(), vida: [3, 1] })[0], /x\.json\.vida: el primero/);
  assert.match(motivos({ ...base(), vida: [1] })[0], /x\.json\.vida: dos números/);
  assert.match(motivos({ ...base(), alfa: [[0, 2]] })[0], /x\.json\.alfa\[0\]: el valor va de 0 a 1/);
  assert.match(motivos({ ...base(), alfa: [[0.5, 1], [0.2, 0]] })[0], /ordenadas/);
  assert.match(motivos({ ...base(), color: [[0, 1, 1]] })[0], /\[edad, r, g, b\]/);
  assert.match(motivos({ ...base(), tamano: [] })[0], /1 a 8 claves/);
  assert.match(motivos({ ...base(), forma: "caja" })[0], /x\.json\.caja: una forma «caja» necesita/);
  assert.match(motivos({ ...base(), colo: 1 })[0], /x\.json\.colo: no existe; aquí van:/);
  assert.match(motivos({ ...base(), ritmo: 200, vida: [1, 20] })[0], /4000 partículas vivas; el tope por emisor es 2000/);
  assert.match(motivos({ ...base(), nombre: "" })[0], /x\.json\.nombre/);
  const sinNada = leerParticulas({ formato: PARTICULAS, id: "a" });
  assert.ok(!sinNada.ok && sinNada.issues.length >= 12, "every missing required field is named, all at once");
  const lim = JSON.parse(readFileSync(new URL("../limits.json", import.meta.url), "utf8")).limits.find((l: { key: string; scope: string }) => l.key === "particles_per_emitter" && l.scope === "A");
  assert.equal(PARTICULAS_MAX, lim.value, "the file cap is limits.json particles_per_emitter, scope A");
});

test("a folder: emitters by id; a file named differently from its id, a duplicate and broken JSON are reported, notes beside are ignored", () => {
  const f = (fichero: string, o: unknown) => ({ fichero, texto: typeof o === "string" ? o : JSON.stringify(o) });
  const r = leerEmisores([
    f("particulas/chispas-azules.json", base()), f("particulas/otro.json", base()), f("particulas/roto.json", "{ no"),
    f("particulas/LEEME.md", "notes"), f("particulas/malo.json", { ...base(), id: "malo", ritmo: -1 }),
  ]);
  assert.deepEqual([...r.emisores.keys()], ["chispas-azules"]);
  assert.equal(r.problemas.length, 3);
  assert.match(r.problemas.join("\n"), /otro\.json: el fichero se llama como su id: «chispas-azules\.json»/);
  assert.match(r.problemas.join("\n"), /roto\.json: no es JSON/);
  assert.match(r.problemas.join("\n"), /malo\.json\.ritmo/);
});

test("the tabletop template ships an example emitter and it loads clean", () => {
  const dir = new URL("../plantillas/tabletop-rpg-room/aventura/particulas/", import.meta.url).pathname;
  const ficheros = readdirSync(dir).map((n) => ({ fichero: n, texto: readFileSync(dir + n, "utf8") }));
  const r = leerEmisores(ficheros);
  assert.deepEqual(r.problemas, []);
  assert.deepEqual([...r.emisores.keys()], ["brasas"]);
  assert.equal(r.emisores.get("brasas")!.emisor.mezcla, "aditiva");
});
