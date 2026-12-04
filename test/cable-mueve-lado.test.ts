// The cable's «mueve» receiver with an explicit side (`lado`: "a" | "b") — headless. A mover goes to THAT side and
// does nothing if it is already there (so a lever wired «wall A up, wall B down» never desyncs when pressed twice);
// without `lado` the receiver alternates as it always did. Also: the file reader, the sentence, the editor slot and
// the AI tool all know the field.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { crearDisparadores, leerDisparadores, leerReceptor, serializarDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { crearCliente as clienteMovedores } from "../features/movedores/client.ts";
import type { MovedorFichero } from "../features/movedores/feature.ts";
import { fraseDeCable } from "../features/disparadores/cable-frase.ts";
import { huecosDeCable } from "../features/disparadores/cable-huecos.ts";
import { herramientaDe, leerSalida } from "../features/disparadores/cable-decir.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const PARED: MovedorFichero = { id: "pared", nombre: "Pared", modelo: "hash", tipo: "interruptor", ax: 0, ay: 0, az: 10, arx: 0, ary: 0, arz: 0, bx: 0, by: 3, bz: 10, brx: 0, bry: 0, brz: 0, sx: 1, sy: 1, sz: 1, duracion: 1, espera: 0, radio: 2.5, evento: "pared-llega", empiezaEn: "a" };
const boton = (id: string, x: number, receptor: Record<string, unknown>) => ({ id, nombre: id, tipo: "boton", x, z: 0, receptores: [receptor] });
const CABLES = [
  boton("sube", 0, { accion: "mueve", objeto: "pared", lado: "b" }),
  boton("baja", 2, { accion: "mueve", objeto: "pared", lado: "a" }),
  boton("alterna", 4, { accion: "mueve", objeto: "pared" }),
];

function mundo() {
  const log: string[] = [], llegadas: string[] = [];
  const leido = leerDisparadores({ disparadores: CABLES });
  assert.deepEqual(leido.problemas, []);
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [chatServer, crearMovedores({ movedores: [PARED] }), crearDisparadores({ disparadores: leido.disparadores })], log: (l) => log.push(l), identitySign: sign });
  const t = inst.join(0);
  const d = clienteDisparadores(), m = clienteMovedores();
  const s = new ClientSession(t, { identity: keeper(), features: [...d.parts, ...m.parts], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 1, y: 0, z: 0 }) } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  assert.ok(s.entity >= 0, "the page knows its entity before we move it");
  inst.sim.tf.cols.x[s.entity] = fx(1); inst.sim.tf.cols.z[s.entity] = fx(0);
  const pared = () => m.movedores.uno("pared")!;
  const pulsar = (id: string) => { assert.ok(d.disparadores.pulsar(id).ok); pump(2); };
  // every pressed button sits within 2-3 m of the player (reach is 2 m by default): walk to it
  const ir = (x: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); pump(1); };
  return { pump, pared, pulsar, ir, log, llegadas };
}

test("mueve with lado: «b» takes the mover to B once; pressing again does nothing (idempotent); «a» brings it back", () => {
  const { pump, pared, pulsar, ir, log } = mundo();
  assert.equal(pared().lado, "a");
  ir(0); pulsar("sube");
  assert.equal(pared().marcha, true, "it rides to B");
  pump(25); // duracion = 1 s = 20 ticks
  assert.equal(pared().lado, "b"); assert.equal(pared().y, 3);
  ir(0); pulsar("sube"); // the lever pressed twice: already at B, nothing happens
  assert.equal(pared().marcha, false, "no second ride: it would have gone back to A with the old alternate");
  assert.equal(pared().lado, "b");
  assert.ok(log.some((l) => l.includes("al lado b: ya está allí")), "the log says why nothing happened");
  ir(2); pulsar("baja"); pump(25);
  assert.equal(pared().lado, "a"); assert.equal(pared().y, 0);
  ir(2); pulsar("baja");
  assert.equal(pared().marcha, false); assert.equal(pared().lado, "a");
});

test("mueve with lado during a ride: already heading there = nothing; the other side is done on arrival (last order wins)", () => {
  const { pump, pared, pulsar, ir } = mundo();
  ir(0); pulsar("sube");
  assert.equal(pared().marcha, true);
  ir(0); pulsar("sube"); // already heading to B
  pump(25);
  assert.equal(pared().lado, "b"); assert.equal(pared().marcha, false, "one ride only");
  // now ride back, and order B again mid-ride: the order «a→b» cancels nothing, it just says where it must end
  ir(2); pulsar("baja");
  assert.equal(pared().marcha, true);
  ir(0); pulsar("sube"); // asked for B while it rides to A: it finishes A, then goes to B
  pump(25);
  pump(25);
  assert.equal(pared().lado, "b", "the last order won"); assert.equal(pared().marcha, false);
  // and the opposite: a pending order cancelled by a later one that matches where it is heading
  ir(2); pulsar("baja"); // riding to A
  ir(0); pulsar("sube"); // pending B
  ir(2); pulsar("baja"); // heading to A already: pending cleared
  pump(25);
  assert.equal(pared().lado, "a"); assert.equal(pared().marcha, false, "it stays at A: the pending B was cancelled");
});

test("mueve without lado still alternates exactly as before", () => {
  const { pump, pared, pulsar, ir } = mundo();
  ir(4); pulsar("alterna"); pump(25);
  assert.equal(pared().lado, "b");
  ir(4); pulsar("alterna"); pump(25);
  assert.equal(pared().lado, "a");
});

test("leerReceptor: lado is optional and only a or b; absent/empty reads as before; a bad one says how to fix it", () => {
  assert.deepEqual(leerReceptor({ accion: "mueve", objeto: "p" }), { accion: "mueve", objeto: "p" }, "no lado key at all when none given");
  assert.deepEqual(leerReceptor({ accion: "mueve", objeto: "p", lado: "" }), { accion: "mueve", objeto: "p" });
  assert.deepEqual(leerReceptor({ accion: "mueve", objeto: "p", lado: "b" }), { accion: "mueve", objeto: "p", lado: "b" });
  assert.match(String(leerReceptor({ accion: "mueve", objeto: "p", lado: "c" })), /lado.*"a" o "b"/);
  assert.match(String(leerReceptor({ accion: "mueve", objeto: "p", lado: "c" }, "en")), /must be "a" or "b"/);
  assert.deepEqual(leerReceptor({ accion: "muestra", objeto: "p", lado: "b" }), { accion: "muestra", objeto: "p" }, "other actions ignore it");
  const ok = leerDisparadores({ disparadores: [CABLES[0]] }).disparadores;
  const releido = leerDisparadores(serializarDisparadores(ok)).disparadores;
  assert.deepEqual(releido[0]!.receptores, [{ accion: "mueve", objeto: "pared", lado: "b" }], "survives a rewrite of disparadores.json");
});

test("the sentence says the side (es/en); the editor has a «lado» slot with three choices; the AI tool offers it", () => {
  const d = { nombre: "Palanca", tipo: "boton", receptores: [{ accion: "mueve", objeto: "pared", lado: "b" }] };
  assert.equal(fraseDeCable(d, "es"), "Cuando alguien pulse “Palanca”, lleva “pared” al lado B.");
  assert.equal(fraseDeCable(d, "en"), "When someone presses “Palanca”, it takes “pared” to side B.");
  assert.equal(fraseDeCable({ ...d, receptores: [{ accion: "mueve", objeto: "pared" }] }, "es"), "Cuando alguien pulse “Palanca”, mueve “pared”.");
  const c = huecosDeCable(d, "es", { objetos: [], movedores: [{ valor: "pared", texto: "Pared" }], misiones: [], sonidos: [] });
  const lado = c.acciones[0]!.find((p) => "hueco" in p && p.hueco === "lado");
  assert.ok(lado && "opciones" in lado);
  assert.equal(lado.valor, "b");
  assert.deepEqual(lado.opciones!.map((o) => o.valor), ["", "a", "b"]);
  assert.ok(lado.etiqueta && !/\{/.test(lado.etiqueta));
  const h = herramientaDe({ objetos: [], movedores: ["pared"], misiones: [], sonidos: [], aqui: null });
  const variantes = (h.input_schema as unknown as { properties: { receptores: { items: { anyOf: { properties: Record<string, { enum?: string[] }> }[] } } } }).properties.receptores.items.anyOf;
  const mueve = variantes.find((v) => v.properties.accion!.enum![0] === "mueve")!;
  assert.deepEqual(mueve.properties.lado!.enum, ["a", "b"]);
  const salida = leerSalida({ tipo: "boton", nombre: "x", receptores: [{ accion: "mueve", objeto: "pared", lado: "a" }] });
  assert.equal(salida.ok, true, "the model may say the side");
});
