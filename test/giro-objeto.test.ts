// A thing that turns by itself (`giraEje` + `giraVpm` in an object's state): the pure decision (render/giro.ts), the schema, what the page
// draws, the round trip through a saved world, and the promises that keep it cheap (client only, still with «reduce motion», still far away).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { FileStorage } from "../packages/server/src/datos.ts";
import type { ClientPart, PlacedObject } from "../packages/feature/src/index.ts";
import { defineSchema, validate } from "../packages/schema/src/index.ts";
import { objetos, GIRA_EJES, GIRA_VPM_MAX } from "../features/objetos/feature.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { aDibujo, crearCliente } from "../features/objetos/client.ts";
import { debeGirar, giroDe, radianesDeGiro, EJES_GIRO, GIRO_ALCANCE_M, GIRO_VPM_MAX } from "../packages/render/src/giro.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };

const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")!.modelo;
const base = { modelo: BLOQUE, x: 1, y: 0, z: 2, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, nombre: "Portal", decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, solido: false };
const cerca = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

test("giroDe: an axis and a speed make a spin; no axis, 0 or garbage make none; the speed is held to its bound", () => {
  assert.deepEqual(giroDe("y", 17), { eje: "y", vpm: 17 });
  assert.deepEqual(giroDe("x", -5.5), { eje: "x", vpm: -5.5 });
  assert.equal(giroDe("ninguno", 17), undefined);
  assert.equal(giroDe("", 17), undefined);
  assert.equal(giroDe(undefined, 17), undefined);
  assert.equal(giroDe("y", 0), undefined);
  assert.equal(giroDe("y", "abc"), undefined);
  assert.equal(giroDe("y", NaN), undefined);
  assert.equal(giroDe("y", Infinity), undefined);
  assert.deepEqual(giroDe("z", 5000), { eje: "z", vpm: GIRO_VPM_MAX });
  assert.deepEqual(giroDe("z", -5000), { eje: "z", vpm: -GIRO_VPM_MAX });
});

test("radianesDeGiro: 60 turns a minute is one turn a second; the sign is the direction; it wraps and stays small in a long session", () => {
  assert.equal(radianesDeGiro(60, 0), 0);
  assert.ok(cerca(radianesDeGiro(60, 250), Math.PI / 2), "a quarter of a turn after 250 ms");
  assert.ok(cerca(radianesDeGiro(60, 500), Math.PI));
  assert.ok(cerca(radianesDeGiro(-60, 250), -Math.PI / 2), "negative = the other way");
  assert.ok(cerca(radianesDeGiro(60, 1000), 0), "a whole turn is back at the start");
  const hora = 3_600_000 + 125;
  assert.ok(Math.abs(radianesDeGiro(17.3, hora)) < 2 * Math.PI, "always inside one turn");
  assert.ok(cerca(radianesDeGiro(60, hora * 1000 + 250), Math.PI / 2, 1e-6), "no precision lost after a thousand hours");
});

test("debeGirar: still with «reduce motion», far away, behind you, hidden or with no spin; otherwise it runs", () => {
  const g = giroDe("y", 10), ok = { giro: g, reducido: false, distancia2: 100, delante: true };
  assert.equal(debeGirar(ok), true);
  assert.equal(debeGirar({ ...ok, reducido: true }), false, "accesibilidad.menosMovimiento stops it");
  assert.equal(debeGirar({ ...ok, giro: undefined }), false);
  assert.equal(debeGirar({ ...ok, delante: false }), false, "behind the camera: nothing to see, no reason to wake the page");
  assert.equal(debeGirar({ ...ok, oculto: true }), false);
  assert.equal(debeGirar({ ...ok, distancia2: GIRO_ALCANCE_M ** 2 }), true, "right at the edge");
  assert.equal(debeGirar({ ...ok, distancia2: GIRO_ALCANCE_M ** 2 + 1 }), false);
});

test("what the render and the feature must agree on stays equal (features cannot import render)", () => {
  assert.equal(GIRA_VPM_MAX, GIRO_VPM_MAX);
  assert.deepEqual([...GIRA_EJES].filter((e) => e !== "ninguno"), [...EJES_GIRO]);
  const render = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
  assert.equal(Number(/const ANIMATE_WITHIN_M = (\d+)/.exec(render)?.[1]), GIRO_ALCANCE_M, "a spin reaches as far as a clip's animation");
  for (const [eje, vpm] of [["x", 3], ["y", -90], ["z", 400], ["y", 0], ["y", "x"]] as const) {
    const d = aDibujo({ ...base, giraEje: eje, giraVpm: vpm }).gira, r = giroDe(eje, vpm);
    assert.deepEqual(d, r, `${eje} ${vpm}: the page and the renderer read the state the same way`);
  }
});

test("the schema: the fields are optional with a still default, and the speed has a bound and a step", () => {
  assert.equal(objetos.issues.length, 0, JSON.stringify(objetos.issues));
  const s = defineSchema("objetos.state", objetos.version, objetos.state!.fields);
  const sin = validate(s, base);
  assert.ok(sin.ok, sin.ok ? "" : JSON.stringify(sin.issues));
  assert.equal(sin.value.giraEje, "ninguno"); assert.equal(sin.value.giraVpm, 0);
  const con = validate(s, { ...base, giraEje: "y", giraVpm: 17.5 });
  assert.ok(con.ok, con.ok ? "" : JSON.stringify(con.issues));
  assert.equal(con.value.giraEje, "y"); assert.ok(cerca(Number(con.value.giraVpm), 17.5, 0.05));
  assert.equal(validate(s, { ...base, giraEje: "w" }).ok, false, "an unknown axis is refused");
  assert.equal(validate(s, { ...base, giraEje: "y", giraVpm: GIRA_VPM_MAX + 1 }).ok, false, "too fast is refused");
});

test("a drawing carries `gira` only when the state asks for it: a world without the fields draws exactly what it drew", () => {
  const sin = aDibujo(base);
  assert.equal("gira" in sin, false);
  assert.equal("gira" in aDibujo({ ...base, giraEje: "ninguno", giraVpm: 30 }), false, "a speed without an axis does not turn");
  assert.equal("gira" in aDibujo({ ...base, giraEje: "y", giraVpm: 0 }), false, "an axis without a speed does not turn");
  assert.deepEqual(aDibujo({ ...base, giraEje: "y", giraVpm: 30 }).gira, { eje: "y", vpm: 30 });
  const { gira: _g, ...resto } = aDibujo({ ...base, giraEje: "y", giraVpm: 30 });
  assert.deepEqual(resto, sin, "everything else is untouched");
});

test("a saved world with a spinning thing: the page gets it over the wire; a thing saved before the fields existed still loads and does not turn; a copy keeps the spin", () => {
  const guardado = {
    version: 8, store: [["siguiente", 3]] as [string, unknown][],
    state: [
      ["g1", { value: { ...base, nombre: "Portal Engage", giraEje: "y", giraVpm: 17.2 } }],
      ["g2", { value: { ...base, nombre: "Tubo", x: 5, giraEje: "z", giraVpm: -6 } }],
      ["g3", { value: { ...base, nombre: "Antes de los campos", x: 9 } }],
    ] as [string, { value: Record<string, unknown> }][],
  };
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearObjetos()], log: () => {}, storage: { load: (f: string) => (f === "objetos" ? guardado : null), record() {} } as unknown as FileStorage, puede: () => true });
  const t = inst.join(0), cli = crearCliente(), drawn = new Map<string, PlacedObject>();
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place: (k, o) => { if (o) drawn.set(k, o); else drawn.delete(k); }, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = () => { for (let k = 0; k < 3; k++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  assert.equal(drawn.size, 3, `the three things reach the page: ${[...drawn.keys()]}`);
  const gira = (k: string) => { const g = drawn.get(k)?.gira; return g ? { eje: g.eje, vpm: Math.round(g.vpm * 10) / 10 } : undefined; }; // the wire keeps tenths: 17.2 comes back as 17.200000000000017
  assert.deepEqual(gira("g1"), { eje: "y", vpm: 17.2 });
  assert.deepEqual(gira("g2"), { eje: "z", vpm: -6 });
  assert.equal("gira" in (drawn.get("g3") ?? { gira: 1 }), false, "saved before the fields: it does not turn");
  cli.constructor.seleccionar("g1"); cli.constructor.duplicar(); pump();
  const copia = [...drawn.entries()].find(([k]) => !["g1", "g2", "g3"].includes(k));
  assert.deepEqual(copia && gira(copia[0]), { eje: "y", vpm: 17.2 }, "a duplicate turns too");
  cli.constructor.ajustar({ oculto: true }); pump();
  assert.deepEqual(gira("g1"), { eje: "y", vpm: 17.2 }, "adjusting a thing (hide, volume…) does not stop its spin");
  assert.equal(s.features.stateOf("objetos").get("g1")?.giraEje, "y");
});

test("the spin never reaches the simulation, the network or the render's pinned/static paths", () => {
  const render = readFileSync(new URL("../packages/render/src/index.ts", import.meta.url), "utf8");
  assert.match(render, /!s\.want\.fijo \|\| s\.want\.gira \|\|/, "a pinned thing that turns is not merged into the still pinned mesh");
  assert.match(render, /animatingNear \|\| vivosCerca \|\| girosCerca/, "the page draws only while something turns near");
  assert.match(render, /opts\.movimientoReducido\?\.\(\) \?\? false/, "«reduce motion» is read from the engine setting");
  const giro = readFileSync(new URL("../packages/render/src/giro.ts", import.meta.url), "utf8");
  assert.doesNotMatch(giro, /Math\.random|Date\./, "pure: time comes in as a number");
});
