// movedores, type «paso»: every order adds the SAME step (metres and/or degrees) to the pose, so a gear or a clock hand
// accumulates. The server decides (the page only draws what arrives): pure pose math, the file reader, a gear that turns
// tooth by tooth, a hand that ticks by itself, a cycle that returns to A, the end of the road, and the cable's «mueve».
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import chatServer from "../features/chat/server.ts";
import { envolver, leerMovedores, movedores, poseDePaso, PASO_M_MAX, PASOS_MAX } from "../features/movedores/feature.ts";
import type { MovedorFichero } from "../features/movedores/feature.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { crearCliente } from "../features/movedores/client.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerPart } from "../packages/feature/src/index.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const MODELO = "hash-de-prueba";
const BASE = { modelo: MODELO, sx: 1, sy: 1, sz: 1, duracion: 0.5, espera: 0, radio: 2.5, evento: "", empiezaEn: "a" as const, bx: 0, by: 0, bz: 0, brx: 0, bry: 0, brz: 0 };
const ENGRANAJE: MovedorFichero = { ...BASE, id: "engr", nombre: "Engranaje", tipo: "paso", ax: 0, ay: 1, az: 0, arx: 0, ary: 0, arz: 0, prz: 45, evento: "engr-gira" };
const CORREDERA: MovedorFichero = { ...BASE, id: "corr", nombre: "Corredera", tipo: "paso", ax: 5, ay: 0, az: 0, arx: 0, ary: 0, arz: 0, px: 0.5 };

/** A stand-in for the cable: hears ("movedores", "llegada") and keeps what it carries; can also fire «mueve» through the same door the real one uses. */
const cable = (oidos: Record<string, unknown>[]): ServerPart => serverPart(defineFeature({ id: "cable-prueba", version: 1, level: "base", describe: "oye llegadas", intents: {}, events: {} }), (api) => { api.listen("movedores", "llegada", (m) => { oidos.push({ ...m }); return true; }); });

function mundo(lista: MovedorFichero[]) {
  const oidos: Record<string, unknown>[] = [], rech: string[] = [], log: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [chatServer, crearMovedores({ movedores: lista }), cable(oidos)], log: (l) => log.push(l), identitySign: sign });
  const t = inst.join(0), cli = crearCliente(), placed = new Map<string, Record<string, number>>();
  const s = new ClientSession(t, { identity: keeper(), features: cli.parts, view: { label() {}, bounce() {}, place: (k, o) => { if (o) placed.set(k, o as unknown as Record<string, number>); else placed.delete(k); } } });
  s.features.tap((f, e, m) => { if (f === "movedores" && e === "rechazado") rech.push(String(m.motivo)); });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { t.flush(); inst.tick(); t.flush(); } };
  const place = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); };
  return { inst, s, m: cli.movedores, placed, pump, place, oidos, rech, log };
}

test("«paso» is a declared type and the declaration still meets the plug's rules", () => {
  assert.deepEqual(movedores.issues, []);
  assert.ok((movedores.state?.fields as Record<string, unknown>).prz && (movedores.state?.fields as Record<string, unknown>).pasos && (movedores.state?.fields as Record<string, unknown>).ciclo);
});

test("poseDePaso / envolver: first pose + n steps; an angle comes back into [-180, 180)", () => {
  assert.deepEqual(poseDePaso(ENGRANAJE, 0), { x: 0, y: 1, z: 0, rx: 0, ry: 0, rz: 0 });
  assert.deepEqual(poseDePaso(ENGRANAJE, 3), { x: 0, y: 1, z: 0, rx: 0, ry: 0, rz: 135 });
  assert.deepEqual(poseDePaso(CORREDERA, 4), { x: 7, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  assert.equal(envolver(0), 0); assert.equal(envolver(179), 179); assert.equal(envolver(180), -180); assert.equal(envolver(360), 0);
  assert.equal(envolver(405), 45); assert.equal(envolver(-190), 170); assert.equal(envolver(1080 + 90), 90);
});

test("leerMovedores: a «paso» line reads its step and cycle; a step with nothing in it, a wrong value, or a step on another type is left out WITH its reason", () => {
  const r = leerMovedores({ movedores: [
    { id: "engr", nombre: "Engranaje", modelo: MODELO, tipo: "paso", ax: 0, ay: 1, az: 0, prz: 45, ciclo: 8, duracion: 0.5, espera: 1 },
    { id: "vacio", nombre: "Sin paso", modelo: MODELO, tipo: "paso", ax: 0, ay: 0, az: 0, duracion: 1 },
    { id: "grande", nombre: "Muy grande", modelo: MODELO, tipo: "paso", ax: 0, ay: 0, az: 0, px: PASO_M_MAX + 1, duracion: 1 },
    { id: "ciclo", nombre: "Ciclo roto", modelo: MODELO, tipo: "paso", ax: 0, ay: 0, az: 0, px: 1, ciclo: 2.5, duracion: 1 },
    { id: "ciclo2", nombre: "Ciclo enorme", modelo: MODELO, tipo: "paso", ax: 0, ay: 0, az: 0, px: 1, ciclo: PASOS_MAX + 1, duracion: 1 },
    { id: "vaiven", nombre: "Vaivén con paso", modelo: MODELO, tipo: "vaiven", ax: 0, ay: 0, az: 0, bx: 0, by: 4, bz: 0, px: 1, duracion: 1 },
    { id: "puerta", nombre: "Puerta", modelo: MODELO, tipo: "interruptor", ax: 0, ay: 0, az: 0, bx: 2, by: 0, bz: 0, duracion: 1 },
  ] });
  assert.deepEqual(r.valor.map((m) => m.id), ["engr", "puerta"]);
  const g = r.valor[0];
  assert.deepEqual([g.px, g.py, g.pz, g.prx, g.pry, g.prz, g.ciclo], [0, 0, 0, 0, 0, 45, 8]);
  assert.equal(g.espera, 1); assert.deepEqual([g.bx, g.by, g.bz], [0, 1, 0], "a «paso» needs no pose B: it defaults to A");
  assert.equal("px" in r.valor[1], false, "the other types carry no step at all");
  const paths = r.problemas.map((p) => p.path);
  for (const i of [1, 2, 3, 4, 5]) assert.ok(paths.some((p) => p.startsWith(`movedores.movedores[${i}]`)), `line ${i} is said: ${paths.join(", ")}`);
  assert.match(r.problemas.find((p) => p.path.startsWith("movedores.movedores[1]"))!.message, /al menos un paso/);
  assert.match(r.problemas.find((p) => p.path.startsWith("movedores.movedores[5]"))!.message, /solo lo usa el tipo "paso"/);
});

test("a gear turns one tooth per order: it rides over `duracion`, rests at A + n·step, wraps its angle, and the cable hears each arrival with the count", () => {
  const w = mundo([ENGRANAJE]);
  w.pump(3); w.place(0, 1); w.pump(2);
  let g = w.m.uno("engr")!;
  assert.equal(g.tipo, "paso"); assert.equal(g.lado, "a"); assert.equal(g.pasos, 0); assert.equal(g.rz, 0);
  assert.equal(w.placed.get("movedores:engr")?.rz, 0);

  w.m.activa("engr"); w.pump(2);
  assert.equal(w.m.uno("engr")!.marcha, true, "riding");
  w.m.activa("engr"); w.pump(1);
  assert.ok(w.rech.some((x) => /ya se está moviendo/.test(x)), `a second order mid-ride is refused: ${w.rech}`);
  w.pump(14); // 0.5 s = 10 ticks, plus slack
  g = w.m.uno("engr")!;
  assert.equal(g.marcha, false); assert.equal(g.pasos, 1); assert.equal(g.rz, 45); assert.equal(g.lado, "b");
  assert.equal(w.placed.get("movedores:engr")?.rz, 45, "the page draws what the server says");
  assert.deepEqual(w.oidos.map((o) => [o.evento, o.paso, o.lado]), [["engr-gira", 1, "b"]]);

  for (let i = 0; i < 4; i++) { w.m.activa("engr"); w.pump(14); }
  g = w.m.uno("engr")!;
  assert.equal(g.pasos, 5); assert.equal(g.rz, -135, "5 × 45° = 225° = −135°: the same turn, kept in range");
  for (let i = 0; i < 3; i++) { w.m.activa("engr"); w.pump(14); }
  assert.equal(w.m.uno("engr")!.pasos, 8); assert.equal(w.m.uno("engr")!.rz, 0, "a whole turn is back at 0°");
  assert.equal(w.oidos.length, 8);
});

test("a ride shows the angle between the two rests (never the jump), and stays small however far it has turned", () => {
  const w = mundo([{ ...ENGRANAJE, prz: 90, duracion: 1 }]);
  w.pump(3); w.place(0, 1); w.pump(2);
  w.m.activa("engr"); w.pump(2);
  const vistos: number[] = []; w.m.alCambiar((id) => { if (id === "engr") vistos.push(w.m.uno("engr")!.rz); });
  w.pump(24);
  assert.ok(vistos.length >= 3, `a few poses while it rides: ${vistos}`);
  assert.ok(vistos.every((a) => a >= 0 && a <= 90), `always between 0° and 90°: ${vistos}`);
  assert.deepEqual([...vistos].sort((a, b) => a - b), vistos, "and only forward");
  assert.equal(vistos.at(-1), 90);
});

test("a slider moves the same distance every order, and at the end of the road it says so", () => {
  const w = mundo([{ ...CORREDERA, px: PASO_M_MAX }]);
  w.pump(3); w.place(5, 1); w.pump(12);
  assert.equal(w.m.uno("corr")!.x, 5);
  for (let i = 0; i < 20; i++) { w.place(5 + i * PASO_M_MAX, 1); w.pump(12); w.m.activa("corr"); w.pump(14); } // the one who orders walks along with it
  assert.equal(w.m.uno("corr")!.x, 1905, "19 steps of 100 m: x = 5 + 1900 (the 20th would pass 2000 m)");
  assert.ok(w.rech.some((x) => /al final de su recorrido/.test(x)), `refused with the reason: ${w.rech}`);
  assert.equal(w.m.uno("corr")!.pasos, 19);
});

test("far from it, an order does nothing; «ciclo» brings a gear back to A after that many steps", () => {
  const w = mundo([{ ...ENGRANAJE, id: "ciclo", prz: 90, ciclo: 4, duracion: 0.5 }]);
  w.pump(3); w.place(0, 30); w.pump(2);
  w.m.activa("ciclo"); w.pump(3);
  assert.equal(w.m.uno("ciclo")?.marcha ?? false, false, "out of reach: it is not even in this page's state");
  w.place(0, 1); w.pump(2);
  const sig: number[] = [];
  for (let i = 0; i < 6; i++) { w.m.activa("ciclo"); w.pump(14); sig.push(w.m.uno("ciclo")!.pasos); }
  assert.deepEqual(sig, [1, 2, 3, 0, 1, 2], "the count wraps to 0 when the cycle is done");
  assert.equal(w.m.uno("ciclo")!.rz, 180 - 360, "2 steps of 90° = 180° → −180°");
  assert.equal(w.m.uno("ciclo")!.lado, "b");
});

test("espera > 0: a hand orders itself every `espera` seconds, and with no event it announces nothing; with an event, the cable hears every step", () => {
  const sola = mundo([{ ...ENGRANAJE, id: "mano", evento: "", espera: 1, duracion: 0.5, prz: 6 }]);
  sola.pump(3); sola.place(0, 1); sola.pump(2);
  const antes = sola.m.uno("mano")!.pasos;
  sola.pump(80); // 4 s: ≈ 2 steps of (0.5 s ride + 1 s wait)
  const luego = sola.m.uno("mano")!;
  assert.ok(luego.pasos - antes >= 2 && luego.pasos - antes <= 3, `ticked ${luego.pasos - antes} times in 4 s`);
  assert.equal(luego.rz, envolver(luego.pasos * 6));
  assert.deepEqual(sola.oidos, [], "no event name → no arrival is broadcast every second");

  const oida = mundo([{ ...ENGRANAJE, id: "mano", evento: "tic", espera: 1, duracion: 0.5, prz: 6 }]);
  oida.pump(3); oida.place(0, 1); oida.pump(2); oida.pump(80);
  assert.ok(oida.oidos.length >= 2 && oida.oidos.every((o) => o.evento === "tic"), "with an event name the cable hears each step");
  assert.deepEqual(oida.oidos.map((o) => o.paso), oida.oidos.map((_, i) => i + 1));
});

test("a «paso» movedor does not disturb the others: «vaiven» and «interruptor» publish a step of 0 and behave as before", () => {
  const PLAT: MovedorFichero = { ...BASE, id: "plat", nombre: "Plataforma", tipo: "vaiven", ax: 0, ay: 0, az: 0, arx: 0, ary: 0, arz: 0, by: 4, evento: "plat-llega" };
  const w = mundo([PLAT, ENGRANAJE]);
  w.pump(3); w.place(0, 1); w.pump(2);
  const p = w.m.uno("plat")!;
  assert.deepEqual([p.px, p.prz, p.ciclo, p.pasos], [0, 0, 0, 0]);
  assert.equal(w.m.uno("engr")!.prz, 45);
  w.m.activa("plat"); w.pump(2);
  assert.ok(w.rech.some((x) => /se mueve solo \(vaiven\)/.test(x)), "an order to a vaiven is still refused");
});
