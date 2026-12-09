// derribado Y45b — the page and the PVP join: the label over who is down, the «Levantar» / «Pedir ayuda» / «Reaparecer ya» buttons
// (the piece's own actions of the action bar), the Entorno switch (permiso + encendido), and a PVP fall to Aletargado that the piece
// holds (no 10 s timer) until a companion lifts the person or they reappear. Headless, deterministic, pages pumped by 20 Hz ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { stateHash } from "../packages/sim/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearLucha, HZ } from "../features/lucha/server.ts";
import { crearCliente as clienteLucha } from "../features/lucha/client.ts";
import { ENFRIAMIENTO_TICKS } from "../features/lucha/feature.ts";
import { INCAPACITADO_S } from "../features/lucha/estados.ts";
import { crearDerribado } from "../features/derribado/server.ts";
import { crearCliente as clienteDerribado, rotulo } from "../features/derribado/client.ts";
import { TIEMPO_S } from "../features/derribado/feature.ts";
import { derribado as decl } from "../features/derribado/feature.ts";
import { lucha as declLucha } from "../features/lucha/feature.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const PUNTO = { x: -20, y: 0, z: 5 };

/** n people, pvp on, the piece on (`opts`) or off (null); `puede` = everybody may flip the switch. */
function mundo(n: number, opts: Parameters<typeof crearDerribado>[0], puede = false) {
  const log: string[] = [], archivos = new Map<string, unknown>();
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas: [], semilla: 7, pvp: true }), crearDerribado(opts, io)], log: (l) => log.push(l), identitySign: sign, ...(puede ? { puede: () => true } : {}) });
  const pages = Array.from({ length: n }, (_, i) => {
    const eventos: { f: string; event: string; msg: Record<string, unknown> }[] = [], labels: string[] = [];
    const t = inst.join(i), dc = clienteDerribado(), lc = clienteLucha(() => {});
    const s = new ClientSession(t, { features: [lc.part, ...dc.parts], identity: keeper(), view: { label: (e, text, ms) => labels.push(`${e}|${text}|${ms}`), bounce() {}, place() {}, tag() {} } });
    s.features.tap((f, event, msg) => { eventos.push({ f, event, msg: msg as Record<string, unknown> }); });
    return { t, s, d: dc.derribado, l: lc.lucha, eventos, labels };
  });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  const evs = (p: (typeof pages)[number], f: string, event: string) => p.eventos.filter((x) => x.f === f && x.event === event).map((x) => x.msg);
  const accion = (p: (typeof pages)[number], id: string) => p.s.features.actions().find((a) => a.feature === "derribado" && a.id === id)!;
  /** Page `a` strikes page `b` (PVP) up to Aletargado. */
  const tumbar = (a: (typeof pages)[number], b: (typeof pages)[number]) => {
    for (let i = 0; i < 4; i++) { a.l.golpear(`p:${b.s.entity}`); pump(ENFRIAMIENTO_TICKS + 1); }
    pump(2);
  };
  return { inst, pages, pump, place, evs, accion, tumbar, log, archivos };
}

test("derribado page: both declarations meet the plug's rules (the new lucha event and the piece's `encendido`)", () => {
  assert.deepEqual(decl.issues, []);
  assert.deepEqual(declLucha.issues, []);
  assert.equal(decl.events?.encendido?.announce, "silent");
  assert.ok(declLucha.events?.aletargado?.announce !== "silent", "the person who falls is told in words");
});

test("derribado page: a PVP fall shows the label over them, «Levantar» only for the others, «Pedir ayuda» and «Reaparecer ya» only for them", () => {
  const W = mundo(3, { reaparicion: PUNTO });
  const [A, B, C] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.place(C.s.entity, 2, 0); W.pump(14);
  for (const p of W.pages) for (const id of ["levantar", "pedirAyuda", "rendirse"]) assert.ok(W.accion(p, id), `${id} is in the action bar`);
  assert.deepEqual(W.pages.map((p) => [p.d.estoy(), p.d.hayQuienLevantar()]), [[false, false], [false, false], [false, false]]);
  W.tumbar(A, B);
  const b = B.s.entity;
  assert.ok(B.d.estoy() && !A.d.estoy() && A.d.hayQuienLevantar() && C.d.hayQuienLevantar());
  // what the bar shows
  const dispo = (p: typeof A) => ["levantar", "pedirAyuda", "rendirse"].map((id) => W.accion(p, id).disponible!());
  assert.deepEqual(dispo(A), [true, false, false], "the one who struck sees «Levantar»");
  assert.deepEqual(dispo(B), [false, true, true], "the downed one sees «Pedir ayuda» and «Reaparecer ya», not «Levantar»");
  assert.deepEqual(dispo(C), [true, false, false]);
  // the label, on the downed person's own page too
  for (const p of [A, B, C]) assert.ok(p.labels.some((l) => l === `${b}|${rotulo()}|120000`) || p.labels.some((l) => l.endsWith(`|${rotulo()}|120000`) && l.startsWith(`${b}|`)), "label «Derribado» over them");
  // «Levantar» without a name: the nearest in reach; a far page is refused with the reason in words
  W.place(C.s.entity, 60, 60); W.pump(2);
  C.d.levantar(); W.pump(2);
  assert.ok(W.evs(C, "derribado", "rechazado").length >= 1, "too far (or out of sight): refused, said in words");
  assert.equal(B.d.estoy(), true);
  W.place(C.s.entity, 2, 0); W.pump(2);
  assert.equal(C.d.levantar().ok, true); W.pump(3);
  assert.equal(B.d.estoy(), false, "lifted");
  assert.ok(B.labels.some((l) => l === `${b}||1`), "the label is cleared when they stand");
  assert.deepEqual(dispo(A), [false, false, false], "nothing to lift any more");
});

test("derribado page: «Pedir ayuda» and «Reaparecer ya» ask the server; the second puts them on the reappearance spot", () => {
  const W = mundo(2, { reaparicion: PUNTO });
  const [A, B] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.pump(14);
  W.tumbar(A, B);
  assert.equal(B.d.estoy(), true);
  W.accion(B, "pedirAyuda").run(); W.pump(3);
  assert.equal(W.evs(A, "derribado", "ayuda").length, 1, "who is near hears the call");
  W.accion(B, "rendirse").run(); W.pump(4);
  assert.equal(B.d.estoy(), false);
  assert.equal(W.evs(B, "derribado", "reaparece").length, 1);
  const x = W.inst.sim.tf.cols.x[B.s.entity] / 65536, z = W.inst.sim.tf.cols.z[B.s.entity] / 65536;
  assert.ok(Math.hypot(x - PUNTO.x, z - PUNTO.z) < 1.5, `on the spot (${x}, ${z})`);
  assert.equal(B.l.nivelEstado(), 0, "the Estado ladder is back to ninguno");
});

test("derribado PVP: Aletargado is held by the piece — no 10 s timer; a companion lifts them and the ladder goes back to ninguno", () => {
  const W = mundo(3, { reaparicion: PUNTO });
  const [A, B, C] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.place(C.s.entity, 2, 0); W.pump(14);
  W.tumbar(A, B);
  const b = B.s.entity;
  assert.equal(W.evs(B, "lucha", "aletargado").length, 1, "they are told, once");
  assert.equal(W.evs(B, "derribado", "derribado").length, 1);
  W.pump(INCAPACITADO_S * HZ + 10);
  assert.equal(W.evs(B, "lucha", "reaparece").length, 0, "lucha's own timer no longer decides");
  assert.equal(B.d.estoy(), true, "still down after the ladder's 10 s");
  A.l.golpear(`p:${b}`); W.pump(3);
  assert.ok(W.evs(A, "lucha", "rechazado").some((r) => String(r.motivo).includes("aletargada")), "nobody strikes someone who is already down");
  C.d.levantar(); W.pump(3);
  assert.equal(B.d.estoy(), false);
  assert.equal(W.evs(B, "lucha", "reaparece").length, 1, "lucha tells the page the rung is over");
  assert.equal(B.l.estadoDe(b), "ninguno");
  // standing again with Estado ninguno: the first blow is the first rung
  A.l.golpear(`p:${b}`); W.pump(3);
  assert.equal(W.evs(B, "lucha", "estado").at(-1)!.estado, "desestabilizado");
});

test("derribado PVP: nobody comes → the time runs out and the piece (not the ladder) puts them on the reappearance spot", () => {
  const W = mundo(2, { reaparicion: PUNTO, tiempoS: 12 });
  const [A, B] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.pump(14);
  W.tumbar(A, B);
  W.pump(12 * HZ + 5);
  assert.equal(B.d.estoy(), false);
  const x = W.inst.sim.tf.cols.x[B.s.entity] / 65536, z = W.inst.sim.tf.cols.z[B.s.entity] / 65536;
  assert.ok(Math.hypot(x - PUNTO.x, z - PUNTO.z) < 1.5, `on the spot (${x}, ${z})`);
  assert.equal(B.l.nivelEstado(), 0);
});

test("derribado PVP: a world without the piece keeps the old Aletargado path (10 s, last safe spot) and the piece's buttons stay hidden", () => {
  const W = mundo(2, null);
  const [A, B] = W.pages;
  W.pump(2);
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.pump(14);
  W.tumbar(A, B);
  assert.equal(W.evs(B, "derribado", "derribado").length, 0);
  assert.equal(B.d.estoy(), false);
  assert.deepEqual(["levantar", "pedirAyuda", "rendirse"].map((id) => W.accion(B, id).disponible!()), [false, false, false]);
  W.pump(INCAPACITADO_S * HZ + 4);
  assert.equal(W.evs(B, "lucha", "reaparece").length, 1, "the ladder's own return");
});

test("derribado switch: permiso + encendido reach the page; only who may flips it; turning it off lifts everybody and says so to all", () => {
  const W = mundo(3, { reaparicion: PUNTO }, true);
  const [A, B, C] = W.pages;
  W.pump(3);
  for (const p of W.pages) { assert.equal(p.d.interruptor.estado.puede, true, "permiso arrives"); assert.equal(p.d.interruptor.activa(), true, "encendido arrives on joining"); }
  W.place(A.s.entity, 0, 0); W.place(B.s.entity, 1, 0); W.place(C.s.entity, 2, 0); W.pump(14);
  W.tumbar(A, B);
  assert.equal(B.d.estoy(), true);
  assert.equal(A.d.interruptor.poner(false).ok, true); W.pump(3);
  for (const p of W.pages) assert.equal(p.d.interruptor.activa(), false, "every page follows the server");
  assert.equal(B.d.estoy(), false, "off: whoever was down stands where they are");
  assert.equal(W.evs(B, "lucha", "reaparece").length, 1, "and the ladder is over too");
  assert.equal((W.archivos.get("derribado.json") as { activa: boolean }).activa, false, "saved in the world's folder");
  // off: a fall is no longer held
  W.pump(ENFRIAMIENTO_TICKS + 1);
  W.tumbar(A, B);
  assert.equal(B.d.estoy(), false);
  assert.equal(A.d.interruptor.poner(true).ok, true); W.pump(3);
  for (const p of W.pages) assert.equal(p.d.interruptor.activa(), true);
});

test("derribado switch: without the right to direct the page's switch is refused by the server and nothing changes", () => {
  const W = mundo(2, { reaparicion: PUNTO }, false);
  const [A] = W.pages;
  W.pump(3);
  assert.equal(A.d.interruptor.estado.puede, false);
  A.d.interruptor.poner(false); W.pump(3);
  assert.ok(A.d.aviso().length > 0, "the refusal is said in words");
  assert.equal(A.d.interruptor.activa(), true);
});

test("derribado PVP: same seed, same events and same simulation hash", () => {
  const corrida = () => {
    const W = mundo(3, { reaparicion: PUNTO, tiempoS: 8 });
    W.pump(2);
    W.place(W.pages[0].s.entity, 0, 0); W.place(W.pages[1].s.entity, 1, 0); W.place(W.pages[2].s.entity, 2, 0); W.pump(14);
    W.tumbar(W.pages[0], W.pages[1]);
    W.pages[2].d.levantar(); W.pump(HZ * 2);
    return { h: stateHash(W.inst.sim), ev: W.pages.map((p) => p.eventos.map((x) => `${x.f}.${x.event}:${JSON.stringify(x.msg)}`)) };
  };
  const a = corrida(), b = corrida();
  assert.equal(a.h, b.h);
  assert.deepEqual(a.ev, b.ev);
  assert.ok(a.ev[1].some((l) => l.startsWith("derribado.derribado")));
  assert.ok(TIEMPO_S > 0);
});
