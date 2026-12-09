// H2: class totals per question, with no names, for whoever may direct the world. The pure part (the stored shape, the small-group rule,
// the order of the rows, the worst-case size) and the whole thing over the real plug: the server counts when a question is answered, keeps
// ONLY counts (one store key per quest, exact keys asserted), shows them to who may direct and to nobody else, starts from zero on request,
// and a world with no questions writes nothing new.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { STORE_VALUE_MAX } from "../packages/feature/src/index.ts";
import type { FeatureStorage, Saved, StorageOp } from "../packages/feature/src/index.ts";
import { cargarAventura } from "../features/misiones/formato.ts";
import type { Fichero } from "../features/misiones/formato.ts";
import { CLASE_MIN, CLASE_FILAS_MAX, claveClase, filas, leerTotales, sumarAcierto, sumarFallo } from "../features/misiones/clase.ts";
import { misiones as misionesDecl } from "../features/misiones/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { textoDirector } from "../features/director/textos.ts";
import { readFileSync } from "node:fs";

type Doc = { id: string; [campo: string]: unknown };
const ficheros = (dir: string, xs: Doc[]): Fichero[] => xs.map((x) => ({ fichero: `${dir}/${x.id}.json`, texto: JSON.stringify(x) }));
const avanza = (mision: string) => ({ tipo: "avanzar_paso", mision });
const adios = { texto: "Adiós.", accion: { tipo: "despedir" } };
const pregunta = (m: string, texto: string) => ({ texto, opciones: [{ texto: "La buena", accion: avanza(m), ir: "ok" }, { texto: "Mala A", ir: "mal" }, { texto: "Mala B", ir: "mal" }] });
const dialogo = {
  entradas: [
    { si: { mision: "examen", estado: "activa", paso: "q1" }, nodo: "q1" }, { si: { mision: "examen", estado: "activa", paso: "q2" }, nodo: "q2" }, { si: { mision: "examen", estado: "activa", paso: "q3" }, nodo: "q3" },
    { si: { mision: "examen", estado: "disponible" }, nodo: "pide" }, { nodo: "nada" },
  ],
  nodos: {
    pide: { texto: "¿Hace el examen?", opciones: [{ texto: "Acepto.", accion: { tipo: "dar_mision", mision: "examen" } }, adios] },
    q1: pregunta("examen", "Pregunta 1"), q2: pregunta("examen", "Pregunta 2"), q3: pregunta("examen", "Pregunta 3"),
    mal: { texto: "No.", opciones: [{ texto: "Otra vez.", ir: "q1" }] }, ok: { texto: "Bien.", opciones: [adios] }, nada: { texto: "Nada.", opciones: [adios] },
  },
};
const profe = { formato: "pnj@1", id: "profe", nombre: "Profe", posicion: { x: 0, z: 0 }, dialogo };
const EXAMEN = {
  formato: "mision@1", id: "examen", titulo: "El examen", descripcion: "Tres preguntas.", repetible: true,
  pasos: [
    { id: "q1", tipo: "habla_con", texto: "Pregunta de los ríos", pnj: "profe", tema: "Los ríos" },
    { id: "q2", tipo: "habla_con", texto: "Pregunta de los mares", pnj: "profe", tema: "Los mares" },
    { id: "q3", tipo: "habla_con", texto: "Pregunta de la luna", pnj: "profe" }, // no `tema`: it shows its own text
  ],
};
const MALA = 1, BUENA = 0;

// ---------- the pure part ----------
test("pure: totals — only the three counts are kept, junk from a damaged store is dropped, counts never pass the cap and first-try never passes the answered", () => {
  assert.deepEqual(leerTotales(undefined), {});
  assert.deepEqual(leerTotales([1, 2]), {});
  assert.deepEqual(leerTotales({ q1: { respondidas: 3, a_la_primera: 9, fallos: 2, quien: "abc", cuando: 123 }, q2: "x", q3: null, q4: [1], ["__proto__"]: { respondidas: 1 }, q5: { respondidas: -4, a_la_primera: 1.5, fallos: "7" } }),
    { q1: { respondidas: 3, a_la_primera: 3, fallos: 2 }, q5: { respondidas: 0, a_la_primera: 0, fallos: 0 } }, "extra keys gone, first-try ≤ answered, non-whole or negative → 0");
  const t = leerTotales({});
  sumarAcierto(t, "q1", true); sumarAcierto(t, "q1", false); sumarFallo(t, "q1"); sumarFallo(t, "q2");
  assert.deepEqual(t, { q1: { respondidas: 2, a_la_primera: 1, fallos: 1 }, q2: { respondidas: 0, a_la_primera: 0, fallos: 1 } });
  const tope = leerTotales({ q1: { respondidas: 999_999, a_la_primera: 999_999, fallos: 999_999 } });
  sumarAcierto(tope, "q1", true); sumarFallo(tope, "q1");
  assert.deepEqual(tope, { q1: { respondidas: 999_999, a_la_primera: 999_999, fallos: 999_999 } });
});

const mision = (id: string, titulo: string, pasos: { id: string; tema?: string; texto?: string }[]) => { const r = cargarAventura({ misiones: ficheros("misiones", [{ formato: "mision@1", id, titulo, descripcion: "d", pasos: pasos.map((p) => ({ tipo: "habla_con", texto: p.texto ?? `Texto ${p.id}`, pnj: "profe", ...p })) }]), pnj: ficheros("pnj", [{ ...profe, dialogo: { entradas: [{ nodo: "nada" }], nodos: { nada: dialogo.nodos.nada } } }]), cosas: [] }); assert.deepEqual(r.issues, []); return r.aventura.misiones.get(id)!; };

test("pure: the small-group rule — fewer than 3 right answers shows «pocos datos» and sends no number; 3 shows them (the constant lives in one place)", () => {
  assert.equal(CLASE_MIN, 3);
  const m = mision("m", "M", [{ id: "a" }, { id: "b" }, { id: "c" }]);
  const [dos, tres, cero] = filas([m], () => ({ a: { respondidas: 2, a_la_primera: 1, fallos: 7 }, b: { respondidas: 3, a_la_primera: 1, fallos: 4 }, c: { respondidas: 0, a_la_primera: 0, fallos: 5 } })).sort((x, y) => x.paso.localeCompare(y.paso));
  assert.deepEqual([dos.pocos, dos.respondidas, dos.a_la_primera, dos.fallos], [true, 0, 0, 0], "2 right answers: no numbers at all, not even the wrong ones");
  assert.deepEqual([tres.pocos, tres.respondidas, tres.a_la_primera, tres.fallos], [false, 3, 1, 4]);
  assert.deepEqual([cero.pocos, cero.respondidas, cero.fallos], [true, 0, 0], "only wrong answers and no right one: still too little");
});

test("pure: rows — quests in file order, inside each the lowest first-try rate first, those with «pocos datos» last, the topic (or the step's text), stale steps ignored", () => {
  const m1 = mision("uno", "Uno", [{ id: "a", tema: "Ríos" }, { id: "b", tema: "Mares" }, { id: "c", texto: "Pregunta de la luna" }, { id: "d" }, { id: "e", tema: "Poca" }]);
  const m2 = mision("dos", "Dos", [{ id: "z", tema: "Z" }]);
  const dato = (v: Record<string, unknown>) => (id: string) => v[id];
  const fs = filas([m1, m2], dato({
    uno: { a: { respondidas: 10, a_la_primera: 8, fallos: 3 }, b: { respondidas: 10, a_la_primera: 2, fallos: 9 }, c: { respondidas: 4, a_la_primera: 1, fallos: 1 }, d: { respondidas: 10, a_la_primera: 2, fallos: 12 }, e: { respondidas: 1, a_la_primera: 1, fallos: 0 }, fantasma: { respondidas: 50, a_la_primera: 0, fallos: 50 } },
    dos: { z: { respondidas: 5, a_la_primera: 5, fallos: 0 } },
  }));
  assert.deepEqual(fs.map((f) => `${f.mision}:${f.paso}`), ["uno:d", "uno:b", "uno:c", "uno:a", "uno:e", "dos:z"], "d and b tie at 20 % (d has more misses), c 25 %, a 80 %, e has too little; «fantasma» is not a step of the quest any more");
  assert.deepEqual(fs.map((f) => f.tema), ["Texto d", "Mares", "Pregunta de la luna", "Ríos", "Poca", "Z"]);
  assert.deepEqual(filas([m1], () => undefined), [], "nothing answered: no rows");
  const largo = "á".repeat(60), m3 = mision("tres", "Tres", [{ id: "a", texto: largo }]);
  assert.ok(new TextEncoder().encode(filas([m3], () => ({ a: { respondidas: 3, a_la_primera: 3, fallos: 0 } }))[0].tema).length <= 40);
});

test("pure: the worst case — 16 question steps with 32-byte ids and every count at its cap — fits the 4 KB of a store value, with room", () => {
  const ids = Array.from({ length: 16 }, (_, i) => `${"p".repeat(30)}${String(i).padStart(2, "0")}`);
  const t = leerTotales({});
  for (const id of ids) { t[id] = { respondidas: 999_999, a_la_primera: 999_999, fallos: 999_999 }; sumarAcierto(t, id, true); sumarFallo(t, id); }
  const bytes = new TextEncoder().encode(JSON.stringify(t)).length;
  assert.equal(Object.keys(t).length, 16);
  assert.ok(bytes <= STORE_VALUE_MAX / 2, `${bytes} B`);
});

test("pure: more questions than the wire carries are cut at the limit, never more", () => {
  const ms = Array.from({ length: 20 }, (_, i) => mision(`m${i}`, `M${i}`, Array.from({ length: 16 }, (_, j) => ({ id: `p${j}` }))));
  const todo = Object.fromEntries(Array.from({ length: 16 }, (_, j) => [`p${j}`, { respondidas: 5, a_la_primera: 5, fallos: 0 }]));
  assert.equal(filas(ms, () => todo).length, CLASE_FILAS_MAX);
});

test("declaration: the class intents and events say how to reach them without a gesture (spoken name, announce or silent)", () => {
  for (const k of ["resultadosClase", "reiniciarClase"]) assert.ok(misionesDecl.intents![k].spoken, `${k} has a spoken name`);
  assert.equal(misionesDecl.events!.claseFila.announce, "silent");
  assert.ok(typeof misionesDecl.events!.clase.announce === "object" && typeof misionesDecl.events!.claseCero.announce === "object");
  // the wire carries no person: the fields of the rows are the question and the three numbers, nothing else
  assert.deepEqual(Object.keys(misionesDecl.events!.claseFila.fields).sort(), ["fallos", "mision", "n", "paso", "pocos", "primera", "respondidas", "tema", "titulo"]);
});

// ---------- over the real plug ----------
const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
class MemoryStorage implements FeatureStorage {
  readonly d = new Map<string, Saved>();
  load(f: string): Saved | null { return this.d.get(f) ?? null; }
  record(f: string, version: number, op: StorageOp): void {
    const s = this.d.get(f) ?? { version, state: [], store: [] };
    if (op.op === "k") s.store = [...s.store.filter(([k]) => k !== op.key), [op.key, op.value]];
    if (op.op === "kd") s.store = s.store.filter(([k]) => k !== op.key);
    this.d.set(f, s);
  }
  /** What the misiones store holds under the class keys. */
  clase(): [string, unknown][] { return (this.d.get("misiones")?.store ?? []).filter(([k]) => k.startsWith("r:")); }
  todo(): string { return JSON.stringify(this.d.get("misiones")?.store ?? []); }
}
function plaza(o: { storage?: MemoryStorage; misiones?: Doc[]; pnj?: Doc[] } = {}) {
  const storage = o.storage ?? new MemoryStorage();
  let director = -1; // the entity that may direct (set by `dirige`)
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: { misiones: ficheros("misiones", o.misiones ?? [EXAMEN]), pnj: ficheros("pnj", o.pnj ?? [profe]), cosas: [] }, reloj: () => 1_000_000 }), log: () => {}, identitySign: sign, storage, now: () => 1_000_000, puede: (_w, accion, e) => accion === "dirigir" && e === director });
  type Pagina = { s: ClientSession; t: ReturnType<Instance["join"]>; m: ReturnType<typeof crearCliente>["misiones"]; k: Keeper };
  const paginas: Pagina[] = [];
  const abrir = (): Pagina => {
    const k = keeper(), t = inst.join(paginas.length), cli = crearCliente();
    const s = new ClientSession(t, { features: cli.parts, identity: k, view: { label() {}, bounce() {}, place() {}, tag() {}, marcador() {} } });
    const p = { s, t, m: cli.misiones, k };
    paginas.push(p);
    return p;
  };
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of paginas) p.t.flush(); inst.tick(); for (const p of paginas) p.t.flush(); } };
  const ir = (p: Pagina, x: number, z: number) => { inst.sim.tf.cols.x[p.s.entity] = fx(x); inst.sim.tf.cols.z[p.s.entity] = fx(z); pump(12); };
  const eventos = (p: Pagina, nombre: string) => p.s.features.log.filter((e) => e.feature === "misiones" && e.event === nombre);
  const habla = (p: Pagina, opcion: number) => { p.m.hablar("profe"); pump(3); p.m.elegir(opcion); pump(3); };
  const elige = (p: Pagina, opcion: number) => { p.m.elegir(opcion); pump(3); };
  /** One student takes the exam and answers its three questions as `plan` says: per question «b» = right at once, «mb» = wrong then right, «mmb»… */
  const examen = (p: Pagina, plan: string[]) => {
    ir(p, 1, 0);
    habla(p, 1); p.m.adios(); pump(2);
    for (const q of plan) {
      habla(p, (q[0] === "m" ? MALA : BUENA) + 1);
      for (let i = 1; i < q.length; i++) { elige(p, 1); elige(p, (q[i] === "m" ? MALA : BUENA) + 1); }
      p.m.adios(); pump(2);
    }
  };
  const dirige = (p: Pagina) => { director = p.s.entity; };
  return { inst, storage, abrir, pump, ir, eventos, examen, dirige, habla };
}
const filasDe = (p: { m: { clase: { estado: { filas: { paso: string }[] } } } }) => p.m.clase.estado.filas;

test("over the plug: the server counts right, first-try and wrong answers per question, in ONE key per quest with exactly three numbers per step and nobody's name, id or time", () => {
  const W = plaza();
  const profesora = W.abrir(), a = W.abrir(), b = W.abrir(), c = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.examen(a, ["b", "mb", "mmb"]); // q1 first try; q2 one wrong; q3 two wrong
  assert.deepEqual(W.storage.clase().map(([k]) => k), [claveClase("examen")], "one key for the quest");
  W.examen(b, ["b", "b", "b"]);
  W.examen(c, ["mb", "b", "b"]);
  const [[k, v]] = W.storage.clase();
  assert.equal(k, "r:examen");
  assert.deepEqual(v, { q1: { respondidas: 3, a_la_primera: 2, fallos: 1 }, q2: { respondidas: 3, a_la_primera: 2, fallos: 1 }, q3: { respondidas: 3, a_la_primera: 2, fallos: 2 } });
  // exact keys at both levels: nothing about a person or a moment can hide in there
  assert.deepEqual(Object.keys(v as object), ["q1", "q2", "q3"]);
  for (const c1 of Object.values(v as Record<string, object>)) assert.deepEqual(Object.keys(c1).sort(), ["a_la_primera", "fallos", "respondidas"]);
  // and the stored value mentions none of the guests, in any form
  const guardado = JSON.stringify(v);
  for (const p of [a, b, c]) { assert.ok(p.s.who, "it has an identity"); assert.equal(guardado.includes(p.s.who!.id), false); assert.equal(guardado.includes(p.s.who!.nombre), false); }
  assert.equal(guardado.includes("1000000"), false, "no time of answer");
  // the whole store of misiones apart from the progress and the class totals holds nothing else new
  assert.deepEqual(JSON.parse(W.storage.todo()).map(([k]: [string]) => k.split(":")[0]).filter((x: string) => x !== "p").sort(), ["r"]);
});

test("over the plug: whoever may direct sees the totals (no names); anyone else is refused with the house message and receives nothing", () => {
  const W = plaza();
  const profesora = W.abrir(), a = W.abrir(), b = W.abrir(), c = W.abrir(), curiosa = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.examen(a, ["b", "mb", "b"]); W.examen(b, ["b", "b", "b"]); W.examen(c, ["mb", "mb", "b"]);
  const rr = profesora.m.clase.pedir(); assert.ok(rr.ok, JSON.stringify(rr)); W.pump(3);
  const fs = profesora.m.clase.estado.filas;
  assert.equal(profesora.m.clase.estado.listo, true);
  assert.equal(profesora.m.clase.estado.minimo, 3);
  assert.deepEqual(fs.map((f) => [f.paso, f.tema, f.pocos, f.respondidas, f.primera, f.fallos]), [
    ["q2", "Los mares", false, 3, 1, 2], // 1 of 3 first time: the lowest rate comes first
    ["q1", "Los ríos", false, 3, 2, 1],
    ["q3", "Pregunta de la luna", false, 3, 3, 0],
  ]);
  assert.ok(fs.every((f) => f.mision === "examen" && f.titulo === "El examen"));
  assert.deepEqual(Object.keys(fs[0]).sort(), ["fallos", "mision", "paso", "pocos", "primera", "respondidas", "tema", "titulo"], "a row has no person in it");
  assert.match(profesora.s.features.announcements.map((x) => x.text).join("\n"), /Resultados de la clase: 3 preguntas\./);
  // somebody who may not direct: refused with the director's own words, and nothing of the totals reaches her
  assert.equal(W.eventos(curiosa, "rechazado").length, 0);
  assert.ok(curiosa.m.clase.pedir().ok, "the page may ask (the server decides)"); W.pump(3);
  assert.deepEqual(W.eventos(curiosa, "rechazado").map((e) => e.msg.motivo), [textoDirector(undefined, "no_puedes")], "the house message of the director");
  assert.equal(curiosa.m.clase.estado.listo, false);
  assert.deepEqual(curiosa.m.clase.estado.filas, []);
  for (const p of [curiosa, a, b, c]) for (const ev of ["clase", "claseFila", "claseCero"]) assert.equal(W.eventos(p, ev).length, 0, `${ev} never reaches a player who may not direct`);
  // and a student cannot reset
  assert.ok(a.m.clase.reiniciar().ok); W.pump(3);
  assert.deepEqual(W.eventos(a, "rechazado").map((e) => e.msg.motivo), [textoDirector(undefined, "no_puedes")]);
  assert.equal(W.storage.clase().length, 1, "the totals are still there");
});

test("over the plug: the small-group rule — with 2 right answers the director sees «pocos datos» and no number on the wire; the third brings the numbers", () => {
  const W = plaza();
  const profesora = W.abrir(), a = W.abrir(), b = W.abrir(), c = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.examen(a, ["mb", "b", "b"]); W.examen(b, ["b", "b", "mmb"]);
  profesora.m.clase.pedir(); W.pump(3);
  assert.deepEqual(profesora.m.clase.estado.filas.map((f) => [f.paso, f.pocos, f.respondidas, f.primera, f.fallos]), [["q1", true, 0, 0, 0], ["q2", true, 0, 0, 0], ["q3", true, 0, 0, 0]]);
  for (const e of W.eventos(profesora, "claseFila")) assert.deepEqual([e.msg.pocos, e.msg.respondidas, e.msg.primera, e.msg.fallos], [true, 0, 0, 0], "on the wire too");
  // the store keeps the real counts (they are only counts: nothing to hide there); the rule is about what is SHOWN
  assert.deepEqual((W.storage.clase()[0][1] as Record<string, unknown>).q1, { respondidas: 2, a_la_primera: 1, fallos: 1 });
  W.examen(c, ["b", "b", "b"]);
  profesora.m.clase.pedir(); W.pump(3);
  assert.deepEqual(profesora.m.clase.estado.filas.map((f) => [f.paso, f.pocos, f.respondidas, f.primera, f.fallos]), [["q3", false, 3, 2, 2], ["q1", false, 3, 2, 1], ["q2", false, 3, 3, 0]]);
});

test("over the plug: «start from zero» — the director clears every quest's totals (a new class), is told once, a student after it counts from scratch; the quest progress of the students is untouched", () => {
  const W = plaza();
  const profesora = W.abrir(), a = W.abrir(), b = W.abrir(), c = W.abrir(), d = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.examen(a, ["b", "b", "b"]); W.examen(b, ["mb", "b", "b"]); W.examen(c, ["b", "b", "b"]);
  profesora.m.clase.pedir(); W.pump(3);
  assert.equal(filasDe(profesora).length, 3);
  assert.equal(a.m.libro()[0].estado, "hecha");
  assert.ok(profesora.m.clase.reiniciar().ok); W.pump(3);
  assert.equal(W.storage.clase().length, 0, "no totals left in the store");
  assert.equal(W.eventos(profesora, "claseCero").length, 1);
  assert.match(profesora.s.features.announcements.map((x) => x.text).join("\n"), /Resultados de la clase a cero/);
  assert.deepEqual(filasDe(profesora), [], "the page's totals are cleared too");
  assert.equal(a.m.libro()[0].estado, "hecha", "what each student did is theirs and stays");
  assert.equal(a.m.evaluacion("examen"), null);
  W.examen(d, ["b", "mb", "b"]);
  profesora.m.clase.pedir(); W.pump(3);
  assert.deepEqual(profesora.m.clase.estado.filas.map((f) => [f.paso, f.pocos]), [["q1", true], ["q2", true], ["q3", true]], "a new class of one: «pocos datos»");
  assert.deepEqual(W.storage.clase()[0][1], { q1: { respondidas: 1, a_la_primera: 1, fallos: 0 }, q2: { respondidas: 1, a_la_primera: 0, fallos: 1 }, q3: { respondidas: 1, a_la_primera: 1, fallos: 0 } });
});

test("over the plug: totals survive a restart of the server (they are in the world's store), and a quest the world no longer has is cleared by the reset all the same", () => {
  const storage = new MemoryStorage();
  const W = plaza({ storage });
  const profesora = W.abrir(), a = W.abrir(), b = W.abrir(), c = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.examen(a, ["b", "b", "b"]); W.examen(b, ["b", "b", "mb"]); W.examen(c, ["b", "b", "b"]);
  const W2 = plaza({ storage });
  const p2 = W2.abrir(); W2.pump(3); W2.dirige(p2);
  p2.m.clase.pedir(); W2.pump(3);
  assert.deepEqual(p2.m.clase.estado.filas.map((f) => [f.paso, f.respondidas, f.fallos]), [["q3", 3, 1], ["q1", 3, 0], ["q2", 3, 0]]);
  // the world now has another quest only; the old totals are not shown, and «cero» removes them anyway
  const W3 = plaza({ storage, misiones: [{ ...EXAMEN, id: "otro", titulo: "Otro", pasos: EXAMEN.pasos.map((p) => ({ ...p })) }], pnj: [{ ...profe, dialogo: { ...dialogo, entradas: [{ nodo: "nada" }] } }] });
  const p3 = W3.abrir(); W3.pump(3); W3.dirige(p3);
  p3.m.clase.pedir(); W3.pump(3);
  assert.deepEqual(filasDe(p3), [], "a quest that is gone has no rows");
  p3.m.clase.reiniciar(); W3.pump(3);
  assert.equal(storage.clase().length, 0);
});

test("over the plug: a world with no questions writes nothing new and sends the director an empty answer", () => {
  const informe = { texto: "Informe.", opciones: [{ texto: "Aquí lo tiene.", accion: avanza("examen"), ir: "ok" }] };
  const solo = { ...profe, dialogo: { entradas: [{ si: { mision: "examen", estado: "activa" }, nodo: "habla" }, { si: { mision: "examen", estado: "disponible" }, nodo: "pide" }, { nodo: "nada" }], nodos: { pide: dialogo.nodos.pide, habla: informe, ok: dialogo.nodos.ok, nada: dialogo.nodos.nada } } };
  const W = plaza({ misiones: [{ ...EXAMEN, pasos: [{ id: "q1", tipo: "habla_con", texto: "Informe", pnj: "profe" }] }], pnj: [solo as unknown as Doc] });
  const profesora = W.abrir(), a = W.abrir();
  W.pump(3); W.dirige(profesora);
  W.ir(a, 1, 0); W.habla(a, 1); a.m.adios(); W.pump(2); W.habla(a, 1);
  assert.equal(a.m.libro()[0].estado, "hecha");
  assert.deepEqual(W.storage.clase(), [], "the plain report counted nothing in the class totals");
  profesora.m.clase.pedir(); W.pump(3);
  assert.equal(profesora.m.clase.estado.listo, true);
  assert.deepEqual(filasDe(profesora), []);
});

// ---------- the page: only the director's button opens it, the panel is a lazy chunk, and what it reads is accessible ----------
test("page: the panel is reached only from the director's panel, loaded with import() (never in the start bundle), in its own box, with its look as a lazy chunk", async () => {
  const dir = readFileSync("apps/plaza/director.ts", "utf8"), main = readFileSync("apps/plaza/main.ts", "utf8"), html = readFileSync("apps/plaza/index.html", "utf8");
  assert.ok(!/^import [^t].* from "\.\/resultados-clase\.ts"/m.test(dir), "director.ts imports the panel only as a type");
  assert.ok(dir.includes('import("./resultados-clase.ts")'), "and loads it with import() when the button is used");
  assert.ok(!/from "\.\/resultados-clase\.ts"/.test(main), "main.ts never imports it");
  assert.ok(main.includes("clase: misiones.clase"), "the director gets the class controller of the quests' client");
  assert.match(html, /<section id="resultados-clase" hidden><\/section>/);
  assert.ok(readFileSync("apps/plaza/resultados-clase.ts", "utf8").includes('await import("./resultados-clase-estilo.ts")'), "its look is a side chunk");
  assert.ok(/id: "dj-clase"/.test(dir) && dir.includes("ligar(el(\"button\", { type: \"button\", id: \"dj-clase\" })"), "a plain button (reachable without a gesture), bilingual");
});

test("page: the panel's words and rules — accessible table, no HTML from the wire, no person anywhere in it", async () => {
  const src = readFileSync("apps/plaza/resultados-clase.ts", "utf8");
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(src), "a world's words never go in as HTML");
  for (const k of ["caption", 'scope', '"role", "status"', 'aria-live', '"role", "region"', 'Escape', "focus("]) assert.ok(src.includes(k), `the panel has ${k}`);
  assert.ok(!/(quien|jugador|player|alumno|student)\.(id|nombre|name)|\.who\b/i.test(src), "no player field is read");
  const m = await import("../apps/plaza/resultados-clase.ts");
  assert.equal(m.porcentaje({ respondidas: 10, primera: 7 }), 70);
  assert.equal(m.porcentaje({ respondidas: 3, primera: 1 }), 33);
  assert.equal(m.porcentaje({ respondidas: 0, primera: 0 }), 0);
  assert.equal(m.fallaMucho({ pocos: false, respondidas: 10, primera: 4, fallos: 9 }), true, "fewer than half at the first try: missed a lot");
  assert.equal(m.fallaMucho({ pocos: false, respondidas: 10, primera: 5, fallos: 2 }), false);
  assert.equal(m.fallaMucho({ pocos: true, respondidas: 0, primera: 0, fallos: 0 }), false, "«pocos datos» is never called anything");
});
