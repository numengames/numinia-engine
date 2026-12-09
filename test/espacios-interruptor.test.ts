// espacios Y50b: the Entorno switch, headless. Who may flip it (only who directs or rules), the first time with no spaces
// (one appears beside who turns it on and espacios.json is written), off keeps owners and things and stops the privacy,
// a world with the file but `activa: false` stays off, «which space is mine» reaches only its owner, and a world with no
// file at all costs nothing. The rules of the spaces themselves are in test/espacios.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import { PASO_TICKS } from "../features/espacios/feature.ts";
import { crearCliente } from "../features/espacios/client.ts";
import funciones from "../features/servidor.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
type Archivos = Map<string, unknown>;

/** n pages; page 0 directs. `archivos`: the world's folder in memory (espacios.json when given). */
function mundo(n: number, archivos: Archivos = new Map()) {
  const log: string[] = [];
  let gm = -1;
  const io = (f: string) => archivos.get(f);
  const escribir = (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); };
  const partes = conMundo(funciones.filter((p) => p.feature.id === "espacios" || p.feature.id === "chat"), io, (l) => log.push(l), escribir);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, ...partes.filter((p) => p.feature.id === "espacios")], log: (l) => log.push(l), identitySign: sign, puede: (_w, accion, e) => accion === "dirigir" && e === gm });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), cli = crearCliente();
    const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, tag() {} } });
    return { t, s, c: cli.espacios };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  pump(4);
  gm = pages[0].s.entity;
  return { inst, pages, pump, place, log, archivos };
}

test("a world with no espacios.json: off, nothing published, the verbs say it is off; the page knows it is off", () => {
  const W = mundo(2);
  const [gm, otro] = W.pages;
  assert.equal(gm.c.interruptor.activa(), false);
  assert.equal(gm.c.lista().length, 0);
  assert.equal(otro.c.interruptor.estado.puede, false, "the others do not");
  gm.c.mirar("rincon-1"); W.pump(3);
  assert.match(gm.c.ultimoRechazo(), /apagados/);
  assert.equal(W.archivos.size, 0, "off writes nothing");
});

test("the switch: only who directs; the first time one space appears beside them and espacios.json is written; the others see it", () => {
  const W = mundo(2);
  const [gm, otro] = W.pages;
  otro.c.interruptor.poner(true); W.pump(3);
  assert.match(otro.c.ultimoRechazo(), /Encender o apagar una pieza/);
  assert.equal(W.archivos.size, 0);
  W.place(gm.s.entity, 20, 5); W.place(otro.s.entity, 22, 5); W.pump(2);
  assert.deepEqual(gm.c.interruptor.poner(true), { ok: true }); W.pump(4);
  const f = W.archivos.get("espacios.json") as { schema: string; activa: boolean; espacios: { id: string; x: number; z: number; radio: number; tope: number }[] };
  assert.equal(f.schema, "numinia-engine/espacios@1");
  assert.equal(f.activa, true);
  assert.equal(f.espacios.length, 1);
  assert.deepEqual([f.espacios[0].id, f.espacios[0].x, f.espacios[0].z, f.espacios[0].radio], ["rincon-1", 30, 5, 6]);
  assert.equal(gm.c.interruptor.activa(), true);
  assert.equal(otro.c.interruptor.activa(), true);
  assert.equal(otro.c.lista().length, 1, "everybody near sees it");
  gm.c.interruptor.poner(true); W.pump(3);
  assert.match(gm.c.ultimoRechazo(), /ya están encendidos/);
});

test("off keeps the owner and the things and stops the privacy; on again gives them back; a restart keeps the switch and the list", () => {
  const W = mundo(3);
  const [gm, due, otro] = W.pages;
  W.place(gm.s.entity, 0, 0); W.pump(2);
  gm.c.interruptor.poner(true); W.pump(4);
  gm.c.asignar("rincon-1", due.s.entity); W.pump(3);
  W.place(due.s.entity, 10, 0); W.pump(2);
  assert.ok(due.c.colocar("rincon-1", "caja", 10, 0, 0).ok); W.pump(3);
  assert.equal(due.c.uno("rincon-1")!.cosas, 1);
  // the stranger walks into the private space: put back outside
  W.place(otro.s.entity, 10, 0); W.pump(PASO_TICKS + 2);
  assert.ok(Math.hypot(W.inst.sim.tf.cols.x[otro.s.entity] / 65536 - 10, W.inst.sim.tf.cols.z[otro.s.entity] / 65536) > 6, "the stranger was put outside");
  gm.c.interruptor.poner(false); W.pump(4);
  assert.equal((W.archivos.get("espacios.json") as { activa: boolean }).activa, false);
  assert.equal(otro.c.interruptor.activa(), false);
  assert.equal(otro.c.lista().length, 0, "nothing published while off");
  W.place(otro.s.entity, 10, 0); W.pump(PASO_TICKS + 2);
  assert.ok(Math.hypot(W.inst.sim.tf.cols.x[otro.s.entity] / 65536 - 10, W.inst.sim.tf.cols.z[otro.s.entity] / 65536) < 1, "off: nobody is moved");
  due.c.colocar("rincon-1", "caja", 11, 0, 0); W.pump(3);
  assert.match(due.c.ultimoRechazo(), /apagados/);
  gm.c.interruptor.poner(true); W.pump(4);
  assert.equal(due.c.uno("rincon-1")!.cosas, 1, "the thing is still there");
  assert.equal(due.c.uno("rincon-1")!.estado, "privado");
  // a restart: the same folder, a new instance
  const W2 = mundo(2, W.archivos);
  assert.equal(W2.pages[0].c.interruptor.activa(), true);
  assert.equal(W2.pages[1].c.lista().length, 1);
  assert.equal(W2.pages[1].c.uno("rincon-1")!.estado, "libre", "the list comes from the file (the owners and things live in the server's store, which this in-memory world does not keep)");
});

test("a file with `activa: false` stays off, and a file listing only wrong spaces is not overwritten by the switch", () => {
  const archivos: Archivos = new Map([["espacios.json", { activa: false, espacios: [{ id: "a", x: 0, z: 0 }] }]]);
  const W = mundo(1, archivos);
  assert.equal(W.pages[0].c.interruptor.activa(), false);
  W.pages[0].c.interruptor.poner(true); W.pump(4);
  assert.equal(W.pages[0].c.interruptor.activa(), true);
  assert.equal(W.pages[0].c.lista().length, 1, "the file's own space, no new one");
  assert.equal((archivos.get("espacios.json") as { espacios: unknown[] }).espacios.length, 1);
  const malo: Archivos = new Map([["espacios.json", { activa: false, espacios: [{ id: "mal", x: 0 }] }]]);
  const M = mundo(1, malo);
  M.pages[0].c.interruptor.poner(true); M.pump(4);
  assert.match(M.pages[0].c.ultimoRechazo(), /ninguno vale/);
  assert.equal(M.pages[0].c.interruptor.activa(), false);
  assert.equal((malo.get("espacios.json") as { espacios: unknown[] }).espacios.length, 1, "the file is left as it was");
});

test("«which space is mine» reaches only its owner, with the guest names as text", () => {
  const W = mundo(3);
  const [gm, due, otro] = W.pages;
  W.place(gm.s.entity, 0, 0); W.place(due.s.entity, 10, 0); W.place(otro.s.entity, 12, 0); W.pump(2);
  gm.c.interruptor.poner(true); W.pump(4);
  assert.equal(due.c.mio().espacio, null);
  gm.c.asignar("rincon-1", due.s.entity); W.pump(4);
  assert.equal(due.c.mio().espacio?.id, "rincon-1");
  assert.equal(otro.c.mio().espacio, null, "the other one is told nothing");
  due.c.invitar("rincon-1", otro.s.entity); W.pump(4);
  assert.equal(due.c.mio().invitados.length, 1);
  assert.ok(due.c.mio().invitados[0].length > 0);
  gm.c.liberar("rincon-1"); W.pump(4);
  assert.equal(due.c.mio().espacio, null, "freed: no longer yours");
  assert.deepEqual(due.c.mio().invitados, []);
});

test("the card's text (apps/plaza/espacios.ts): my space, private or open, how full; far away only the name; untrusted names stay text", async () => {
  const { lineas } = await import("../apps/plaza/espacios.ts");
  const e = { id: "rincon-1", nombre: "Rincón", x: 0, y: 0, z: 0, radio: 6, estado: "privado" as const, duenoNombre: "Ana", cosas: 3, tope: 20, invitados: 2 };
  const l = lineas({ id: "rincon-1", nombre: "Rincón", espacio: e }, ["Bea", "<b>Eli</b>"]);
  assert.match(l.titulo, /Rincón/);
  assert.match(l.estado, /3 (of|de) 20/);
  assert.match(l.invitados, /\(2\)/);
  assert.match(lineas({ id: "rincon-1", nombre: "Rincón", espacio: null }, []).estado, /Private|Privado/);
  assert.match(lineas({ id: "x", nombre: "", espacio: null }, []).titulo, /x/, "no name: the id");
  assert.match(lineas({ id: "x", nombre: "", espacio: null }, []).invitados, /\/espacio invitar/);
});
