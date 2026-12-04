// A person the world hides, and the wire that shows it: pnj@1 `oculto` + the cable's `muestra` / `oculta` receivers.
// (1) The generic piece: a card may name a bool state field (`hiddenWhen`); while it is true the entry is not in `cards()`,
//     not in `reachable()` and `api.within` says no. (2) The format. (3) Over the real plug: a hidden person is not drawn,
//     listed, offered or answered; a button with `muestra` brings it back; `oculta` takes it away and closes its talk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { defineFeature } from "../packages/feature/src/index.ts";
import type { PlacedObject } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { leerPnj } from "../features/misiones/formato.ts";
import type { Fichero } from "../features/misiones/formato.ts";
import { pnj as pnjDecl } from "../features/misiones/feature.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente } from "../features/misiones/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as clienteDisparadores } from "../features/disparadores/client.ts";

// ---------- 1. the generic piece ----------
test("card.hiddenWhen must name a bool field of the state; the pnj card does", () => {
  const base = { id: "cosa", version: 1, describe: "Una cosa.", intents: { usar: { describe: "Usar.", spoken: "usar", fields: { k: { kind: "text", maxBytes: 8 } } } } } as const;
  const estado = (hiddenWhen: string) => ({ describe: "Cosas.", fields: { n: { kind: "text", maxBytes: 8 }, x: { kind: "fixed", min: -9, max: 9, step: 0.1 }, z: { kind: "fixed", min: -9, max: 9, step: 0.1 }, o: { kind: "bool" } }, card: { role: "objeto", name: "{n}", at: ["x", "z"], hiddenWhen } }) as never;
  assert.deepEqual(defineFeature({ ...base, state: estado("o") } as never).issues, []);
  assert.match(defineFeature({ ...base, state: estado("n") } as never).issues.map((i) => `${i.path}: ${i.message}`).join(), /state\.card\.hiddenWhen: .*bool field/);
  assert.match(defineFeature({ ...base, state: estado("nada") } as never).issues.map((i) => i.path).join(), /hiddenWhen/);
  assert.deepEqual(pnjDecl.issues, []);
  assert.equal(pnjDecl.state!.card!.hiddenWhen, "oculto");
  assert.deepEqual(pnjDecl.state!.fields.oculto, { kind: "bool", default: false });
});

// ---------- 2. the format ----------
const charla = { entradas: [{ nodo: "hola" }], nodos: { hola: { texto: "Hola.", opciones: [{ texto: "Adiós.", accion: { tipo: "despedir" } }] } } };
const HADA = { formato: "pnj@1", id: "hada", nombre: "Hada", posicion: { x: 5, z: 0 }, radio: 3, oculto: true, dialogo: charla };

test("pnj@1 `oculto`: false unless the file says true; not a boolean is an error with its path", () => {
  const sin = leerPnj({ ...HADA, oculto: undefined });
  assert.ok(sin.ok && sin.value.oculto === false);
  const si = leerPnj(HADA);
  assert.ok(si.ok && si.value.oculto === true);
  const mal = leerPnj({ ...HADA, oculto: "sí" });
  assert.ok(!mal.ok && mal.issues.some((i) => i.path === "oculto" && /true o false \(sin él, false\)/.test(i.message)), JSON.stringify(mal));
});

// ---------- 3. over the real plug ----------
const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const doc = (dir: string, x: { id: string; [k: string]: unknown }): Fichero => ({ fichero: `${dir}/${x.id}.json`, texto: JSON.stringify(x) });
const VISIBLE = { formato: "pnj@1", id: "pietro", nombre: "Pietro", posicion: { x: -5, z: 0 }, radio: 3, dialogo: charla };
const MUESTRA = { id: "rojo", nombre: "Botón rojo", tipo: "boton", x: 12, z: 0, frase: "E: pulsar", cooldown: 0, receptores: [{ accion: "muestra", objeto: "Hada" }] };
const OCULTA = { id: "azul", nombre: "Botón azul", tipo: "boton", x: 12, z: 6, frase: "E: pulsar", cooldown: 0, receptores: [{ accion: "oculta", objeto: "hada" }] }; // by id this time
const NADIE = { id: "verde", nombre: "Botón verde", tipo: "boton", x: 12, z: -6, frase: "E: pulsar", cooldown: 0, receptores: [{ accion: "muestra", objeto: "Nadie" }] };

function plaza(pnj: { id: string; [k: string]: unknown }[]) {
  const log: string[] = [];
  const aventura = { misiones: [] as Fichero[], pnj: pnj.map((x) => doc("pnj", x)), cosas: [] as Fichero[] };
  const cable = leerDisparadores({ disparadores: [MUESTRA, OCULTA, NADIE] });
  const features = [...crearMisiones({ aventura, reloj: () => Date.parse("2026-12-04T12:00:00Z") }), crearObjetos(), crearDisparadores({ disparadores: cable.disparadores })];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features, log: (l) => log.push(l), identitySign: sign, now: () => Date.parse("2026-12-04T12:00:00Z") });
  const t = inst.join(0), cli = crearCliente(), d = clienteDisparadores(), dibujos: { key: string; o: PlacedObject | null }[] = [];
  const s = new ClientSession(t, { identity: keeper(), features: [...cli.parts, ...d.parts], view: { label() {}, bounce() {}, tag() {}, here: () => ({ x: 0, y: 0, z: 0 }), place: (key, o) => { dibujos.push({ key, o: o && { ...o } }); } } });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  const ir = (x: number, z: number) => { inst.sim.tf.cols.x[s.entity] = fx(x); inst.sim.tf.cols.z[s.entity] = fx(z); pump(12); };
  const ultimo = (key: string) => [...dibujos].reverse().find((x) => x.key === key)?.o ?? null;
  const eventos = (nombre: string) => s.features.log.filter((e) => e.event === nombre).length;
  return { s, m: cli.misiones, d: d.disparadores, inst, log, pump, ir, ultimo, eventos };
}
const fichas = (W: ReturnType<typeof plaza>, x: number, z: number) => ({ cards: W.s.features.cards().filter((c) => c.feature === "pnj").map((c) => c.key).sort(), alcance: W.s.features.reachable(x, z).filter((r) => r.feature === "pnj").map((r) => r.key).sort() });

test("over the plug: a hidden person is in no list, offered nowhere, not drawn and does not answer", () => {
  const W = plaza([VISIBLE, HADA]);
  W.pump(4);
  W.ir(4.5, 0); // next to her
  assert.equal(W.s.features.stateOf("pnj").get("hada")?.oculto, true, "the state carries it");
  assert.deepEqual(fichas(W, 4.5, 0), { cards: ["pietro"], alcance: [] }, "no card, no «E: hablar»");
  assert.equal(W.ultimo("pnj:hada"), null, "no body");
  assert.equal(W.m.ofrece("pnj", "hada"), false, "the page does not offer her to the pointer or the hand");
  W.m.hablar("hada"); W.pump(3);
  assert.equal(W.m.dialogo(), null, "she does not talk");
  assert.match(W.s.features.announcements.at(-1)?.text ?? "", /No hay nadie así por aquí/);
  assert.equal(W.eventos("dialogo"), 0);
  assert.equal(W.log.filter((l) => /no hay tal objeto/.test(l)).length, 0);
});

test("over the plug: the button's `muestra` brings her back (by name); `oculta` (by id) takes her away and ends the talk; she is the same person", () => {
  const W = plaza([VISIBLE, HADA]);
  W.pump(4);
  W.ir(11, 0); assert.ok(W.d.pulsar("rojo").ok); W.pump(3); // «muestra Hada»
  assert.equal(W.s.features.stateOf("pnj").get("hada")?.oculto, false);
  W.ir(4.5, 0);
  assert.deepEqual(fichas(W, 4.5, 0), { cards: ["hada", "pietro"], alcance: ["hada"] });
  assert.deepEqual([W.ultimo("pnj:hada")?.x, W.ultimo("pnj:hada")?.z], [5, 0], "drawn where her file puts her");
  assert.equal(W.m.ofrece("pnj", "hada"), true);
  W.m.hablar("hada"); W.pump(3);
  assert.equal(W.m.dialogo()?.nombre, "Hada", "and she talks");
  // another press somewhere else hides her while the talk is open: the talk ends, the body goes
  W.d.pulsar("azul"); W.pump(3); // too far from the blue button: nothing changes
  assert.equal(W.s.features.stateOf("pnj").get("hada")?.oculto, false, "the button is out of reach: the server decides, not the page");
  W.ir(11, 6); assert.ok(W.d.pulsar("azul").ok); W.pump(3); // «oculta hada»
  assert.equal(W.s.features.stateOf("pnj").get("hada")?.oculto, true);
  assert.equal(W.eventos("fin"), 1, "her open conversation was closed");
  assert.equal(W.m.dialogo(), null);
  assert.equal(W.ultimo("pnj:hada"), null, "the body is gone");
  W.ir(4.5, 0);
  assert.deepEqual(fichas(W, 4.5, 0), { cards: ["pietro"], alcance: [] });
  W.m.hablar("hada"); W.pump(3);
  assert.equal(W.m.dialogo(), null, "hidden again: she does not answer");
  // and elegir on a conversation that was open before she was hidden is refused too (a page that did not hear the end)
  W.m.elegir(1); W.pump(2);
  assert.equal(W.m.dialogo(), null);
});

test("over the plug: `muestra` for a name nobody has is logged once by the things; a person's name is not (she answered)", () => {
  const W = plaza([VISIBLE, HADA]);
  W.pump(4);
  W.ir(11, -6); assert.ok(W.d.pulsar("verde").ok); W.pump(3);
  assert.equal(W.log.filter((l) => /no hay tal objeto/.test(l) && /Nadie/.test(l)).length, 1, W.log.join("\n"));
  W.ir(11, 0); assert.ok(W.d.pulsar("rojo").ok); W.pump(3);
  assert.equal(W.log.filter((l) => /no hay tal objeto/.test(l) && /Hada/.test(l)).length, 0);
});

test("over the plug: a world with no `oculto` anywhere is as it was (everybody listed, offered and talking)", () => {
  const W = plaza([VISIBLE, { ...HADA, oculto: undefined }]);
  W.pump(4); W.ir(4.5, 0);
  assert.deepEqual(fichas(W, 4.5, 0), { cards: ["hada", "pietro"], alcance: ["hada"] });
  W.m.hablar("hada"); W.pump(3);
  assert.equal(W.m.dialogo()?.nombre, "Hada");
});
