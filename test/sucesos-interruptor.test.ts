// sucesos Y48b: the Entorno switch, headless. A world with no sucesos.json is off and costs nothing (the orders say how to turn it on);
// only who directs or rules may flip it (and only they are told they may); the first time with no events one sleeping example
// appears beside them and sucesos.json is written; off stops what ran and keeps the list; a file with `activa: false` stays off;
// a restart keeps the switch; a world made before the switch (a file with events and no `activa`) stays on.
// The rules of the events themselves are in test/sucesos.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import { PASO_TICKS } from "../features/sucesos/feature.ts";
import { leerSucesos } from "../features/sucesos/esquema.ts";
import { crearCliente } from "../features/sucesos/client.ts";
import funciones from "../features/servidor.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
type Archivos = Map<string, unknown>;
const LLUVIA = { id: "lluvia", nombre: "Lluvia de estrellas", x: 0, z: 0, anuncio: "Llueven estrellas", duracion: 10, aviso: 2, recompensa: { texto: "Polvo", cosa: "polvo", cuanto: 3 } };

/** n pages; page 0 directs. `archivos`: the world's folder in memory. */
function mundo(n: number, archivos: Archivos = new Map(), conCarpeta = true) {
  const log: string[] = [];
  let gm = -1;
  const io = (f: string) => archivos.get(f);
  const escribir = conCarpeta ? (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } : undefined;
  const partes = conMundo(funciones.filter((p) => p.feature.id === "sucesos" || p.feature.id === "chat"), io, (l) => log.push(l), escribir);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, ...partes.filter((p) => p.feature.id === "sucesos")], log: (l) => log.push(l), identitySign: sign, puede: (_w, accion, e) => accion === "dirigir" && e === gm });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), cli = crearCliente();
    const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, tag() {} } });
    return { t, s, c: cli.sucesos };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  pump(4);
  gm = pages[0].s.entity;
  return { inst, pages, pump, place, log, archivos };
}

test("a world with no sucesos.json: off, nothing published, every order says how to turn it on; the page knows it is off and writes nothing", () => {
  const W = mundo(2);
  const [gm, otro] = W.pages;
  assert.equal(gm.c.interruptor.activa(), false);
  assert.equal(gm.c.lista().length, 0);
  assert.equal(otro.c.interruptor.estado.puede, false, "the others are told they may not");
  for (const orden of [() => gm.c.mirar("ejemplo"), () => gm.c.lanzar("ejemplo")]) { orden(); W.pump(3); assert.match(gm.c.aviso(), /apagados.*Entorno/, "the refusal says where to turn it on"); }
  gm.s.features.send("chat", "decir", { texto: "/evento ejemplo", alcance: "cerca" }); W.pump(3);
  assert.match(gm.c.aviso(), /apagados.*Entorno/);
  W.pump(PASO_TICKS * 3);
  assert.equal(W.archivos.size, 0, "off writes nothing");
});

test("the switch: only who directs; the first time one sleeping example appears beside them and sucesos.json is written; the others see it", () => {
  const W = mundo(2);
  const [gm, otro] = W.pages;
  otro.c.interruptor.poner(true); W.pump(3);
  assert.match(otro.c.aviso(), /Encender o apagar una pieza/);
  assert.equal(W.archivos.size, 0);
  assert.equal(otro.c.interruptor.activa(), false);
  W.place(gm.s.entity, 20, 5); W.place(otro.s.entity, 22, 5); W.pump(2);
  assert.deepEqual(gm.c.interruptor.poner(true), { ok: true }); W.pump(4);
  const f = W.archivos.get("sucesos.json") as { schema: string; activa: boolean; sucesos: { id: string; x: number; z: number; radio: number; duracion: number }[] };
  assert.equal(f.schema, "numinia-engine/sucesos@1");
  assert.equal(f.activa, true);
  assert.equal(f.sucesos.length, 1);
  assert.deepEqual([f.sucesos[0].id, f.sucesos[0].x, f.sucesos[0].z], ["ejemplo", 30, 5]);
  assert.deepEqual(leerSucesos(f).problemas, [], "what the switch writes is a valid file");
  assert.equal(gm.c.interruptor.activa(), true);
  assert.equal(otro.c.interruptor.activa(), true);
  assert.equal(otro.c.lista().length, 1, "everybody near sees it");
  assert.equal(otro.c.uno("ejemplo")!.fase, "dormido", "the example sleeps until the director launches it");
  gm.c.interruptor.poner(true); W.pump(3);
  assert.match(gm.c.aviso(), /ya están encendidos/);
});

test("on: the permission to launch is only for who directs; off: what ran stops and disappears, the list stays in the file; on again gives it back asleep", () => {
  const W = mundo(2, new Map([["sucesos.json", { activa: false, sucesos: [LLUVIA] }]]));
  const [gm, otro] = W.pages;
  W.place(gm.s.entity, 1, 1); W.place(otro.s.entity, 2, 2); W.pump(2);
  assert.equal(gm.c.interruptor.activa(), false);
  gm.c.interruptor.poner(true); W.pump(4);
  assert.equal((W.archivos.get("sucesos.json") as { activa: boolean }).activa, true);
  assert.equal(gm.c.lista().length, 1, "the file's own event, no extra example");
  otro.c.lanzar("lluvia"); W.pump(3);
  assert.match(otro.c.aviso(), /quien dirige/);
  assert.equal(otro.c.uno("lluvia")!.fase, "dormido");
  gm.c.lanzar("lluvia"); W.pump(3);
  assert.equal(otro.c.uno("lluvia")!.fase, "anunciado");
  W.pump(PASO_TICKS * 3);
  assert.equal(otro.c.uno("lluvia")!.fase, "curso");
  gm.c.interruptor.poner(false); W.pump(4);
  assert.equal((W.archivos.get("sucesos.json") as { activa: boolean }).activa, false);
  assert.equal(((W.archivos.get("sucesos.json") as { sucesos: unknown[] }).sucesos).length, 1, "the list stays");
  assert.equal(otro.c.interruptor.activa(), false);
  assert.equal(otro.c.lista().length, 0, "nothing published while off");
  W.pump(PASO_TICKS * 30);
  assert.equal(otro.c.lista().length, 0, "and nothing runs: no reward is given while off");
  otro.c.mirar("lluvia"); W.pump(3);
  assert.match(otro.c.aviso(), /apagados/);
  gm.c.interruptor.poner(true); W.pump(4);
  assert.equal(otro.c.uno("lluvia")!.fase, "dormido", "it comes back asleep (persistence across the switch is Y48d)");
});

test("a file with `activa: false` stays off; a file listing only wrong events is not overwritten by the switch; a world made before the switch (events, no `activa`) is on", () => {
  const apagado: Archivos = new Map([["sucesos.json", { activa: false, sucesos: [LLUVIA] }]]);
  const W = mundo(1, apagado);
  assert.equal(W.pages[0].c.interruptor.activa(), false);
  assert.equal(W.pages[0].c.lista().length, 0);
  const malo: Archivos = new Map([["sucesos.json", { activa: false, sucesos: [{ id: "mal", x: 0 }] }]]);
  const M = mundo(1, malo);
  M.pages[0].c.interruptor.poner(true); M.pump(4);
  assert.match(M.pages[0].c.aviso(), /ninguno vale/);
  assert.equal(M.pages[0].c.interruptor.activa(), false);
  assert.equal((malo.get("sucesos.json") as { sucesos: unknown[] }).sucesos.length, 1, "the file is left as it was");
  const viejo = mundo(1, new Map([["sucesos.json", { sucesos: [LLUVIA] }]]));
  assert.equal(viejo.pages[0].c.interruptor.activa(), true);
  assert.equal(viejo.pages[0].c.lista().length, 1);
});

test("a restart keeps the switch and the list (the same folder, a new instance); every key the switch did not touch is kept", () => {
  const W = mundo(1, new Map([["sucesos.json", { schema: "numinia-engine/sucesos@1", activa: false, nota: "no se toca", sucesos: [LLUVIA] }]]));
  W.pages[0].c.interruptor.poner(true); W.pump(4);
  const f = W.archivos.get("sucesos.json") as { nota: string; activa: boolean };
  assert.equal(f.nota, "no se toca"); assert.equal(f.activa, true);
  const W2 = mundo(1, W.archivos);
  assert.equal(W2.pages[0].c.interruptor.activa(), true);
  assert.equal(W2.pages[0].c.lista().length, 1);
});

test("a world with no folder to write: the switch lasts in the server's store (the part keeps it itself)", () => {
  const W = mundo(1, new Map(), false);
  W.place(W.pages[0].s.entity, 3, 3); W.pump(2);
  assert.deepEqual(W.pages[0].c.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal(W.pages[0].c.interruptor.activa(), true);
  assert.equal(W.pages[0].c.lista().length, 1);
  assert.equal(W.archivos.size, 0, "nothing to write to");
});

test("an event that is running announces to who is near and gives its reward once the switch is on (the chain of the event is untouched by the switch)", () => {
  const W = mundo(2, new Map([["sucesos.json", { sucesos: [{ ...LLUVIA, duracion: 4, aviso: 1 }] }]]));
  const [gm, otro] = W.pages;
  W.place(gm.s.entity, 1, 1); W.place(otro.s.entity, 2, 2); W.pump(2);
  gm.c.lanzar("lluvia"); W.pump(2);
  assert.match(otro.c.ultimoAnuncio(), /Llueven estrellas/);
  let t = 0; while (!otro.c.ultimaRecompensa() && t++ < PASO_TICKS * 40) W.pump(1);
  assert.deepEqual([otro.c.ultimaRecompensa()?.cosa, otro.c.ultimaRecompensa()?.cuanto], ["polvo", 3]);
});
