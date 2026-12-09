// QA mode brings the engine's checklist as an adventure to any world (packages/server/src/qa-aventura.ts). One step per test; answering «How did it go?» at the judge
// (Passes / Partly / Fails) is the verdict of that test. The answer carries `qa: { prueba, veredicto }`, the server tells the page (event `prueba`)
// and the page reports it to the session log, which keeps it only on a server in QA mode. Here: the adventure, the server reader, the format check, the plug
// (the answer reaches the page) and the session log (QA mode only, only known verdicts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { aventuraQA, CLAVES_QA, conAventuraQA, JUECES_QA, MISIONES_QA } from "../packages/server/src/qa-aventura.ts";
import { MAX_PRUEBAS_PER_SESSION, Sesiones, SHAPES, VEREDICTOS_PRUEBA } from "../packages/server/src/sesiones.ts";
import { cargarAventura, leerPnj, VEREDICTOS_QA } from "../features/misiones/formato.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";

const cargada = (idioma = "en") => { const q = aventuraQA(idioma, { x: 10, z: -4 }); const r = cargarAventura({ misiones: q.misiones, pnj: q.pnj, cosas: [] }); assert.deepEqual(r.issues, []); return r.aventura; };

test("QA mode's adventure loads in both languages: one step per test, each answered with three QA verdicts, skippable", () => {
  for (const idioma of ["en", "es"]) {
    const A = cargada(idioma);
    const pasos = MISIONES_QA.flatMap((id) => A.misiones.get(id)!.pasos.map((p) => ({ mision: id, id: p.id, juez: A.pnjs.get((p as { pnj: string }).pnj)! })));
    assert.deepEqual(pasos.map((p) => p.id), [...CLAVES_QA], "every test of the list is a step, in order, none twice");
    assert.ok(CLAVES_QA.length >= 16);
    for (const p of pasos) {
      const nodo = p.juez.dialogo.nodos[`prueba-${p.id}`];
      assert.ok(nodo, `the judge has a node for ${p.id}`);
      const conVeredicto = nodo.opciones.filter((o) => o.qa);
      assert.deepEqual(conVeredicto.map((o) => o.qa), VEREDICTOS_QA.map((veredicto) => ({ prueba: p.id, veredicto })), `${p.id}: one answer per verdict`);
      for (const o of nodo.opciones) assert.deepEqual(o.accion, { tipo: "avanzar_paso", mision: p.mision }, `${p.id}: answering completes the step`);
      assert.ok(nodo.opciones.some((o) => !o.qa), `${p.id}: it can be skipped`);
      assert.match(nodo.texto, /\?/, "it asks");
      assert.ok(p.juez.dialogo.entradas.some((e) => e.nodo === `prueba-${p.id}` && e.si[0]?.paso === p.id), `${p.id}: the judge asks it when its step is the one to do`);
    }
    assert.deepEqual(JUECES_QA.map((j) => A.pnjs.get(j)!.posicion), [{ x: 13, y: 0, z: -4 }, { x: 7, y: 0, z: -4 }], "the judges stand by where people appear");
    const q = aventuraQA(idioma), palabras: string[] = [];
    const recoger = (v: unknown, clave = ""): void => { if (typeof v === "string") { if (["titulo", "descripcion", "texto", "nombre", "oficio", "aceptada", "completada"].includes(clave)) palabras.push(v); } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) recoger(x, k); };
    for (const f of [...q.misiones, ...q.pnj]) recoger(JSON.parse(f.texto));
    assert.ok(palabras.length > 40);
    assert.equal(palabras.some((w) => /misi[oó]n|quest/i.test(w)), false, "what people read says «adventure» (or neither)");
  }
  assert.match(cargada("es").misiones.get(MISIONES_QA[0])!.titulo, /Pruebas de QA/);
  assert.match(cargada("fr").misiones.get(MISIONES_QA[0])!.titulo, /QA tests/, "other languages read the English checklist");
});

test("the server's adventure reader: outside QA mode nothing changes; in QA mode any world gets the judge; the world's own files win", () => {
  const mundo = (c: string) => (c === "pnj" ? [{ fichero: "pnj/lumen.json", texto: "{}" }] : c === "misiones" ? [{ fichero: `misiones/${MISIONES_QA[0]}.json`, texto: "SUYA" }] : []);
  assert.equal(conAventuraQA(mundo, { qa: false, idioma: "en" }), mundo, "off: the very same reader");
  const on = conAventuraQA(mundo, { qa: true, idioma: "en", centro: { x: 0, z: 2 } });
  assert.deepEqual(on("pnj").map((f) => f.fichero), ["pnj/lumen.json", ...JUECES_QA.map((j) => `pnj/${j}.json`)]);
  assert.deepEqual(on("misiones").map((f) => f.fichero), MISIONES_QA.map((m) => `misiones/${m}.json`));
  assert.equal(on("misiones")[0].texto, "SUYA", "a world's own file of that name wins");
  assert.deepEqual(on("cosas"), []);
  const vacio = conAventuraQA(() => [], { qa: true, idioma: "es", centro: null });
  assert.equal(vacio("misiones").length, 2);
  assert.equal(vacio("pnj").length, 2);
});

test("the format: `qa` takes a known verdict and a test key, and a bad one says how to fix it", () => {
  const con = (qa: unknown) => leerPnj({ formato: "pnj@1", id: "j", nombre: "J", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "¿Cómo ha ido?", opciones: [{ texto: "Pasa", qa }] } } } });
  const ok = con({ prueba: "escaleras", veredicto: "pasa" });
  assert.ok(ok.ok && ok.value.dialogo.nodos.a.opciones[0].qa?.prueba === "escaleras");
  const issues = (r: ReturnType<typeof con>) => (r.ok ? [] : r.issues.map((i) => `${i.path}: ${i.message}`));
  assert.ok(issues(con({ prueba: "escaleras", veredicto: "bien" })).some((s) => /opciones\[0\]\.qa\.veredicto: uno de: pasa, en_parte, no_pasa/.test(s)));
  assert.ok(issues(con({ prueba: "Escaleras!", veredicto: "pasa" })).some((s) => /opciones\[0\]\.qa\.prueba: un id/.test(s)));
  assert.ok(issues(con({ prueba: "x", veredicto: "pasa", otro: 1 })).some((s) => /otro/.test(s)));
  assert.ok(issues(con("pasa")).length > 0);
  const sin = leerPnj({ formato: "pnj@1", id: "j", nombre: "J", posicion: { x: 0, z: 0 }, dialogo: { entradas: [{ nodo: "a" }], nodos: { a: { texto: "Hola", opciones: [{ texto: "Adiós" }] } } } });
  assert.ok(sin.ok && !("qa" in sin.value.dialogo.nodos.a.opciones[0]), "absent stays absent");
});

// ---------- over the real plug: the answer reaches the page that chose it ----------
const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };

test("over the plug: answering at the judge completes the step and tells only that page the verdict (the skip says nothing)", () => {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: (() => { const q = aventuraQA("en", { x: 10, z: -4 }); return { misiones: q.misiones, pnj: q.pnj, cosas: [] }; })(), reloj: () => Date.parse("2026-12-07T10:00:00Z") }), log: () => {}, identitySign: sign });
  const cli = crearCliente(), otro = crearCliente();
  const t1 = inst.join(0), t2 = inst.join(1);
  const s1 = new ClientSession(t1, { features: cli.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
  const s2 = new ClientSession(t2, { features: otro.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t1.flush(); t2.flush(); inst.tick(); t1.flush(); t2.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s1.entity] = fx(11); inst.sim.tf.cols.z[s1.entity] = fx(-4); // by the judge
  pump(12);
  const vistas: [string, string][] = [], ajenas: [string, string][] = [];
  cli.misiones.alPrueba((p, v) => vistas.push([p, v]));
  otro.misiones.alPrueba((p, v) => ajenas.push([p, v]));
  const habla = (opcion: number) => { cli.misiones.hablar(JUECES_QA[0]); pump(3); cli.misiones.elegir(opcion); pump(3); };
  habla(1); // «Start the QA tests»
  assert.equal(cli.misiones.libro().length, 1, "the adventure is accepted");
  cli.misiones.adios(); pump(2);
  habla(1); // andar: Passes
  habla(2); // correr: Partly
  habla(3); // salto: Fails
  habla(4); // doble-salto: Skip it
  assert.deepEqual(vistas, [["andar", "pasa"], ["correr", "en_parte"], ["salto", "no_pasa"]]);
  assert.deepEqual(ajenas, [], "nobody else hears of it");
  assert.equal(cli.misiones.libro()[0].paso, 4, "four steps done, the fifth is next");
});

// ---------- the session log ----------
const tmp = () => join(process.env.TMPDIR ?? "/tmp", `qa-aventura-${process.pid}-${Math.random().toString(36).slice(2)}`);

test("the session log keeps a `prueba` report only with the QA mark, a plain key and a known verdict, within its own budget", async () => {
  assert.deepEqual([...VEREDICTOS_PRUEBA], [...VEREDICTOS_QA], "the page's and the server's lists are the same");
  assert.ok("prueba" in SHAPES);
  const dir = tmp();
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-07T10:00:00Z") });
  s.abrir(1);
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "pasa", qa: "movimiento" }), true);
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "pasa" }), false, "no QA mark (a server not in QA mode drops it): not written");
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "genial", qa: "x" }), false, "unknown verdict");
  assert.equal(s.informe(1, { k: "prueba", clave: "Esca leras", veredicto: "pasa", qa: "x" }), false, "not a plain key");
  assert.equal(s.informe(1, { k: "prueba", veredicto: "pasa", qa: "x" }), false, "no key");
  assert.equal(s.informe(1, { k: "prueba", clave: "escaleras", veredicto: "no_pasa", qa: "x", extra: "no" }), true, "the latest is another line; unknown keys are cut");
  for (let i = 0; i < MAX_PRUEBAS_PER_SESSION; i++) s.informe(1, { k: "prueba", clave: "andar", veredicto: "pasa", qa: "x" });
  assert.equal(s.informe(1, { k: "prueba", clave: "andar", veredicto: "pasa", qa: "x" }), false, "the budget is its own");
  assert.equal(s.informe(1, { k: "pulso", modo: "plano", cuadros: 600 }), true, "and it does not push out the pulses");
  await s.vaciar();
  const fichero = readdirSync(dir).find((f) => /^sesiones-.*\.jsonl$/.test(f))!;
  const lineas = readFileSync(join(dir, fichero), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
  assert.deepEqual(lineas.slice(0, 2).map((l) => [l.k, l.clave, l.veredicto, l.qa, "extra" in l]), [["prueba", "escaleras", "pasa", "movimiento", false], ["prueba", "escaleras", "no_pasa", "x", false]]);
  assert.ok(lineas.every((l) => typeof l.sesion === "string" && typeof l.t === "string"));
});
