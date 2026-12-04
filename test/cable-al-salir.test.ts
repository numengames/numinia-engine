// The cable's `al_salir` on a zone: receivers that run when the zone's LAST person leaves (the other half of
// «when someone enters»). Headless. Entering still fires per person; leaving fires once, when the zone empties, with
// the person who walked out as `quien`; it never spends a use, waits for a cooldown or cares whether the zone is
// spent. A world without `al_salir` behaves as before (the fingerprint test of test/disparadores.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearDisparadores, leerDisparador, leerDisparadores, serializarDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { fraseDeCable } from "../features/disparadores/cable-frase.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const ZONA = { id: "plaza", nombre: "Plaza", tipo: "zona", x: -20, z: 0, radio: 3, receptores: [{ accion: "muestra", objeto: "Farola" }], al_salir: [{ accion: "oculta", objeto: "Farola" }] };

function mundo(n: number, lista: unknown[] = [ZONA], escribir?: (d: ReturnType<typeof leerDisparadores>["disparadores"]) => void) {
  const log: string[] = [];
  const leido = leerDisparadores({ disparadores: lista });
  assert.deepEqual(leido.problemas, []);
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer, crearObjetos(), crearDisparadores({ disparadores: leido.disparadores, escribir })], log: (l) => log.push(l), identitySign: sign, puede: (_w, accion) => accion === "construir" });
  const pages = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), d = clienteDisparadores(), o = clienteObjetos();
    const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, o.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    return { t, s, d: d.disparadores, o: o.constructor };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  pump(3);
  // a lamp called «Farola», shown by default, to see what the receivers do
  assert.ok(pages[0]!.o.colocar("bloque").ok); pump(2);
  pages[0]!.s.features.send("objetos", "nombrar", { id: pages[0]!.o.estado.seleccionado!, nombre: "Farola", decorado: false }); pump(2);
  const farola = (i = 0) => { for (const [, v] of pages[i]!.s.features.stateOf("objetos")) if (v.nombre === "Farola") return v; return null; };
  const eventos = (i: number, ev: string) => pages[i]!.s.features.log.filter((l) => l.feature === "disparadores" && l.event === ev);
  return { inst, pages, pump, place, log, farola, eventos };
}

test("al_salir: fires once, when the LAST person leaves; someone still inside keeps the lamp on", () => {
  const { pages: [a, b], pump, place, farola, eventos } = mundo(2);
  place(a.s.entity, -40, 0); place(b.s.entity, -40, 0); pump(3);
  assert.equal(farola()?.oculto, false);
  place(a.s.entity, -20, 0); pump(3);
  assert.equal(eventos(0, "disparado").length, 1, "entering announces as before");
  place(b.s.entity, -19, 1); pump(3);
  assert.equal(farola()?.oculto, false, "the receiver of entering ran for both (muestra twice is harmless)");
  const anuncios = eventos(0, "disparado").length; // a's and b's entries
  place(a.s.entity, -40, 0); pump(3);
  assert.equal(farola()?.oculto, false, "a left but b is still there: nothing happens");
  assert.equal(eventos(0, "disparado").length, anuncios, "and nothing is announced either");
  place(b.s.entity, -40, 0); pump(3);
  assert.equal(farola()?.oculto, true, "the last one walked out: al_salir hid it");
  const sale = eventos(0, "disparado").at(-1)!.msg;
  assert.match(String(sale.texto), / sale de Plaza$/);
  assert.equal(Number(sale.quien), b.s.entity, "quien is the person who walked out last");
  // and it comes back when someone enters again
  place(a.s.entity, -20, 0); pump(3);
  assert.equal(farola()?.oculto, false);
});

test("al_salir does not use up «un_solo_uso», does not wait for the cooldown and counts no use", () => {
  const z = { ...ZONA, un_solo_uso: true, cooldown: 600 };
  const { pages: [a], pump, place, farola, eventos } = mundo(1, [z]);
  place(a.s.entity, -40, 0); pump(3);
  place(a.s.entity, -20, 0); pump(3);
  const d = () => a.d.lista().find((x) => x.id === "plaza")!;
  assert.equal(d().usos, 1); assert.equal(d().agotado, true);
  assert.equal(farola()?.oculto, false);
  place(a.s.entity, -40, 0); pump(3);
  assert.equal(farola()?.oculto, true, "the way out runs although the zone is spent and in cooldown");
  assert.equal(d().usos, 1, "leaving is not a use");
  assert.equal(eventos(0, "disparado").length, 2, "one announce for entering, one for leaving");
  // a second round: the zone is spent, so entering does nothing (and does not show the lamp), but leaving still runs
  place(a.s.entity, -20, 0); pump(3);
  assert.equal(farola()?.oculto, true, "spent: entering shows nothing");
  place(a.s.entity, -40, 0); pump(3);
  assert.equal(d().usos, 1);
});

test("al_salir with someone who disconnects inside: the zone empties, the receivers run with nobody (quien 0) and the ones that need a person are left out", () => {
  const z = { ...ZONA, al_salir: [{ accion: "oculta", objeto: "Farola" }, { accion: "teletransporta", x: 5, y: 0, z: 5 }] };
  const { inst, pages: [a, b], pump, place, farola, eventos, log } = mundo(2, [z]);
  place(a.s.entity, -40, 0); place(b.s.entity, -20, 0); pump(3);
  assert.equal(farola()?.oculto, false);
  inst.disconnect(b.s.entity); pump(3);
  assert.equal(farola()?.oculto, true, "the zone emptied by a disconnect still hides the lamp");
  assert.equal(Number(eventos(0, "disparado").at(-1)!.msg.quien), 0, "nobody walked out");
  assert.match(String(eventos(0, "disparado").at(-1)!.msg.texto), /Plaza se ha quedado vacía$/);
  assert.equal(eventos(0, "teletransportado").length, 0, "nobody is teleported by a disconnect");
  assert.ok(log.some((l) => l.includes("se omiten los receptores que actúan sobre una persona")), "the log says what was left out");
});

test("al_salir: a person-bound receiver runs on the person who walked out (teletransporta)", () => {
  const z = { ...ZONA, receptores: [{ accion: "muestra", objeto: "Farola" }], al_salir: [{ accion: "teletransporta", x: 1, y: 0, z: 2 }] };
  const { pages: [a], pump, place, eventos } = mundo(1, [z]);
  place(a.s.entity, -40, 0); pump(3);
  place(a.s.entity, -20, 0); pump(3);
  assert.equal(eventos(0, "teletransportado").length, 0);
  place(a.s.entity, -40, 0); pump(3);
  assert.equal(eventos(0, "teletransportado").length, 1, "the one who left is taken to the exit point");
});

test("leerDisparador: al_salir is optional, only for a zone, a list of the same receivers; a bad line says where", () => {
  const base = { id: "z", tipo: "zona", x: 0, z: 0, receptores: [{ accion: "suena", sonido: "campana" }] };
  const sin = leerDisparador(base) as { alSalir: unknown[] };
  assert.deepEqual(sin.alSalir, [], "no al_salir: none");
  assert.deepEqual((leerDisparador({ ...base, al_salir: [] }) as { alSalir: unknown[] }).alSalir, []);
  assert.deepEqual((leerDisparador({ ...base, al_salir: null }) as { alSalir: unknown[] }).alSalir, []);
  const ok = leerDisparador({ ...base, al_salir: [{ accion: "oculta", objeto: "Farola" }] }) as { alSalir: unknown[] };
  assert.deepEqual(ok.alSalir, [{ accion: "oculta", objeto: "Farola" }]);
  assert.match(String(leerDisparador({ ...base, tipo: "boton", al_salir: [{ accion: "oculta", objeto: "F" }] })), /al_salir solo vale en una zona/);
  assert.match(String(leerDisparador({ ...base, tipo: "senal", senal: "x", al_salir: [{ accion: "oculta", objeto: "F" }] }, "en")), /only works in a zone/);
  assert.match(String(leerDisparador({ ...base, al_salir: "no" })), /lista de receptores/);
  assert.match(String(leerDisparador({ ...base, al_salir: [{ accion: "explota" }] })), /receptor 1 de al_salir: accion «explota»/);
  assert.match(String(leerDisparador({ ...base, al_salir: Array.from({ length: 9 }, () => ({ accion: "vuelve_a_seguro" })) })), /más de 8 receptores/);
  // the file written back reads the same, and a zone without al_salir writes no key
  const d = leerDisparadores({ disparadores: [ZONA, { ...ZONA, id: "otra", al_salir: undefined }] }).disparadores;
  const crudo = JSON.parse(JSON.stringify(serializarDisparadores(d))) as { disparadores: Record<string, unknown>[] };
  assert.deepEqual(crudo.disparadores[0]!.al_salir, [{ accion: "oculta", objeto: "Farola" }]);
  assert.equal("al_salir" in crudo.disparadores[1]!, false, "no key when there is nothing: files of today are written as today");
  assert.deepEqual(leerDisparadores(crudo).disparadores, d);
});

test("a live edit of the cable keeps its al_salir (the page cannot edit it yet), and the state shows it to the page", () => {
  const escrituras: ReturnType<typeof leerDisparadores>["disparadores"][] = [];
  const { pages: [a], pump } = mundo(1, [ZONA], (d) => escrituras.push(d));
  const d0 = a.d.lista().find((x) => x.id === "plaza")!;
  assert.deepEqual(d0.alSalir, [{ accion: "oculta", objeto: "Farola" }], "the page reads it");
  assert.ok(a.d.editarDisparador({ id: "plaza", nombre: "Plaza grande", tipo: "zona", senal: "", cooldown: 0, unSoloUso: false, receptores: [{ accion: "muestra", objeto: "Farola" }] }).ok); pump(3);
  assert.equal(a.d.lista().find((x) => x.id === "plaza")?.nombre, "Plaza grande");
  assert.deepEqual(a.d.lista().find((x) => x.id === "plaza")?.alSalir, [{ accion: "oculta", objeto: "Farola" }]);
  assert.deepEqual(escrituras.at(-1)!.find((x) => x.id === "plaza")?.alSalir, [{ accion: "oculta", objeto: "Farola" }], "and the file written back");
  // a zone turned into a button has no way out any more
  assert.ok(a.d.editarDisparador({ id: "plaza", nombre: "Plaza", tipo: "boton", senal: "", cooldown: 0, unSoloUso: false, receptores: [{ accion: "muestra", objeto: "Farola" }], mover: { x: 0, y: 0, z: 0 } }).ok); pump(3);
  assert.deepEqual(a.d.lista().find((x) => x.id === "plaza")?.alSalir, []);
});

test("the sentence says what happens on the way out (es/en); a button never does; no al_salir = the sentence of before", () => {
  const z = { nombre: "Plaza", tipo: "zona", receptores: [{ accion: "muestra", objeto: "Farola" }], alSalir: [{ accion: "oculta", objeto: "Farola" }, { accion: "suena", sonido: "campana" }] };
  assert.equal(fraseDeCable(z, "es"), "Cuando alguien entre en “Plaza”, muestra “Farola”. Cuando salga la última persona, oculta “Farola” y hace sonar “campana”.");
  assert.equal(fraseDeCable(z, "en"), "When someone enters “Plaza”, it shows “Farola”. When the last person leaves, it hides “Farola” and it plays the sound “campana”.");
  assert.equal(fraseDeCable({ ...z, alSalir: [] }, "es"), "Cuando alguien entre en “Plaza”, muestra “Farola”.");
  assert.equal(fraseDeCable({ ...z, tipo: "boton" }, "es"), "Cuando alguien pulse “Plaza”, muestra “Farola”.");
});
