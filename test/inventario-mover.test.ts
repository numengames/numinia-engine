// MIS-246 Y2 part 3: moving an object to another bag slot. The server keeps each object's slot (`hueco`) and decides every move — a free
// slot takes it, a held one swaps, a carried thing needs a free one, a slot that does not exist is refused; an older save without slots
// reads back in the order the page used to draw; the intent `mover` is the agents' verb and the same call the panel makes. The page's
// pure part (bolsa-mover.ts: where a drop may land, what is asked, what is said) is checked here too; the browser leg is
// tools/e2e-piernas/bolsa-mover.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { clientPart, defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ClientApi } from "../packages/feature/src/index.ts";
import { crearInventario } from "../features/inventario/server.ts";
import { crearCliente } from "../features/inventario/client.ts";
import { inventario } from "../features/inventario/feature.ts";
import { BOLSA_HUECOS, dar, desequipar, equipar, juntar, leerInventario, mover, nuevoInventario, ocupados, quitar, trocear } from "../features/inventario/reglas.ts";
import type { Inventario } from "../features/inventario/reglas.ts";
import { avisoCogido, avisoHecho, cumplida, etiquetaDestino, ordenDeSoltar } from "../apps/plaza/bolsa-mover.ts";
import { plano } from "../apps/plaza/bolsa-rejilla.ts";
import type { Objeto } from "../apps/plaza/bolsa-rejilla.ts";

const dado = (inv: Inventario, clase: string, tipo: "arma" | "reliquia" | "token" = "reliquia") => { const r = dar(inv, { tipo, clase, nombre: clase.toUpperCase(), color: tipo === "token" ? "verde" : "" }); assert.ok(r.ok); return r.objeto; };
const en = (inv: Inventario, h: number) => inv.objetos.find((o) => !o.portado && o.hueco === h)?.clase ?? null;

test("reglas: every new object takes the first free slot; a drop frees its slot and the next object takes it", () => {
  const inv = nuevoInventario();
  const [a, b, c] = ["a", "b", "c"].map((x) => dado(inv, x));
  assert.deepEqual([a.hueco, b.hueco, c.hueco], [0, 1, 2]);
  assert.ok(quitar(inv, b.id).ok);
  const d = dado(inv, "d");
  assert.equal(d.hueco, 1, "the hole b left is the first free slot");
});

test("reglas: mover — a free slot takes it, a held one swaps, same slot is a no-op, a slot that does not exist is refused with how to fix it", () => {
  const inv = nuevoInventario();
  const [a, b] = ["a", "b"].map((x) => dado(inv, x));
  assert.ok(mover(inv, a.id, 10).ok); assert.deepEqual([en(inv, 10), en(inv, 0), en(inv, 1)], ["a", null, "b"]);
  assert.ok(mover(inv, a.id, 1).ok, "onto b: swap"); assert.deepEqual([en(inv, 1), en(inv, 10)], ["a", "b"]);
  assert.ok(mover(inv, a.id, 1).ok && en(inv, 1) === "a", "same slot: nothing changes");
  for (const mal of [-1, 42, 1.5, Number.NaN, 200]) { const r = mover(inv, a.id, mal); assert.ok(!r.ok && r.motivo.includes("42"), `slot ${mal} is refused and says the range`); }
  const r = mover(inv, "o999", 3); assert.ok(!r.ok && r.motivo === "No tienes eso.");
  assert.equal(new Set(inv.objetos.map((o) => o.hueco)).size, inv.objetos.length, "never two in one slot");
  assert.ok(b.hueco >= 0);
});

test("reglas: a stack moves as one slot; a full bag (42) can still be rearranged by swaps and never gains or loses an object", () => {
  const inv = nuevoInventario();
  for (let i = 0; i < BOLSA_HUECOS; i++) dado(inv, `r${i}`);
  assert.ok(!dar(inv, { tipo: "reliquia", clase: "extra", nombre: "Extra" }).ok, "full");
  assert.ok(mover(inv, inv.objetos[0].id, 41).ok && mover(inv, inv.objetos[5].id, 0).ok);
  assert.equal(en(inv, 41), "r0"); assert.equal(en(inv, 0), "r5"); assert.equal(en(inv, 5), "r41");
  assert.equal(inv.objetos.length, BOLSA_HUECOS);
  assert.deepEqual([...new Set(inv.objetos.map((o) => o.hueco))].sort((x, y) => x - y), Array.from({ length: 42 }, (_, i) => i));
  const pila = nuevoInventario(); const s = dado(pila, "semilla", "token"); dar(pila, { tipo: "token", clase: "semilla", nombre: "SEMILLA", color: "verde", n: 4 });
  assert.equal(pila.objetos.length, 1); assert.ok(mover(pila, s.id, 20).ok); assert.equal(pila.objetos[0].n, 5);
});

test("reglas: a carried thing goes to a FREE slot only (it leaves your hands); an occupied one refuses; putting back returns to its old slot when free, else the first free", () => {
  const inv = nuevoInventario(); const get = (id: string) => inv.objetos.find((o) => o.id === id)!;
  const [a, b] = ["a", "b"].map((x) => dado(inv, x));
  assert.ok(mover(inv, b.id, 7).ok && equipar(inv, a.id).ok && equipar(inv, b.id).ok);
  assert.deepEqual([get(a.id).portado, get(b.id).portado], [true, true]);
  const c = dado(inv, "c"); assert.equal(c.hueco, 0, "a carried thing frees its slot at once");
  const ocupado = mover(inv, a.id, 0); assert.ok(!ocupado.ok && ocupado.motivo.includes("ocupado") && get(a.id).portado, "nothing changed");
  assert.ok(mover(inv, a.id, 9).ok); assert.deepEqual([get(a.id).portado, get(a.id).hueco], [false, 9], "to a free slot: out of the hands, into it");
  assert.ok(desequipar(inv, b.id).ok); assert.equal(get(b.id).hueco, 7, "back where it was");
  assert.ok(equipar(inv, b.id).ok && mover(inv, c.id, 7).ok);
  assert.ok(desequipar(inv, b.id).ok); assert.equal(get(b.id).hueco, 0, "its slot was taken meanwhile: the first free one (c left slot 0)");
  assert.equal(new Set(inv.objetos.filter((o) => !o.portado).map((o) => o.hueco)).size, ocupados(inv));
});

test("reglas: slots survive S4 pages exactly; a Bolsa saved before slots reads back in the old order; doubled or out-of-range slots are repaired", () => {
  const inv = nuevoInventario();
  for (let i = 0; i < 30; i++) dado(inv, `r${i}`);
  mover(inv, inv.objetos[0].id, 41); mover(inv, inv.objetos[1].id, 33);
  const paginas = trocear(inv);
  assert.deepEqual(juntar((j) => JSON.parse(JSON.stringify(paginas[j] ?? null))), inv);
  // an old save: no `hueco` at all → order of arrival, the same the page drew before
  const viejo = JSON.parse(JSON.stringify(inv)); for (const o of viejo.objetos) delete o.hueco;
  const leido = leerInventario(viejo);
  assert.deepEqual(leido.objetos.map((o) => o.hueco), leido.objetos.map((_, i) => i));
  // a hand-edited file: two in one slot, one out of range, one carried keeping its preference
  const roto = JSON.parse(JSON.stringify(nuevoInventario())); roto.serie = 4;
  roto.objetos = [1, 2, 3, 4].map((n) => ({ ...dado(nuevoInventario(), `x${n}`), id: `o${n}`, hueco: [5, 5, 99, -3][n - 1] }));
  const r2 = leerInventario(roto);
  assert.equal(r2.objetos[0].hueco, 5, "the first keeps it");
  assert.deepEqual(r2.objetos.slice(1).map((o) => o.hueco), [0, 1, 2], "the rest take the first free slots, in order");
});

// ── over the real plug: the intent, an agent's verb ──
const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const DONANTE = defineFeature({
  id: "regalo", version: 1, level: "base", describe: "Prueba: da lo que se pide.",
  intents: { dame: { describe: "Pedir un objeto.", spoken: "pedir un objeto", fields: { clase: { kind: "text", maxBytes: 32 }, tipo: { kind: "text", maxBytes: 12 } } } },
  events: { otorga: { describe: "Solo servidor.", fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["arma", "reliquia", "token"] }, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 } }, announce: "silent" } },
});
const donante = serverPart(DONANTE, (api) => { api.on("dame", (e, m) => { api.emit("otorga", { quien: e, tipo: String(m.tipo) as "arma", clase: String(m.clase), nombre: String(m.clase).toUpperCase() }, "server"); }); });
type Pagina = { s: ClientSession; t: ReturnType<Instance["join"]>; i: ReturnType<typeof crearCliente>["inventario"]; pide: (clase: string, tipo?: string) => void; enviar: (verbo: string, campos: Record<string, unknown>) => unknown };
function mundo() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [donante, crearInventario({ donantes: [["regalo", "otorga"]], objetos: () => [] })], identitySign: sign } as never);
  const pages: Pagina[] = [];
  const add = (k: Keeper = keeper()): Pagina => {
    let A: ClientApi | null = null, AI: ClientApi | null = null;
    const t = inst.join(pages.length), ic = crearCliente(), cd = clientPart(DONANTE, (api) => { A = api; });
    const probe = clientPart(inventario, (api) => { AI = api; }); // a second reader of the same feature: an agent's own door to the intents
    const s = new ClientSession(t, { features: [cd, ...ic.parts, probe], identity: k, view: { label() {}, bounce() {}, lleva() {} } });
    const pg: Pagina = { s, t, i: ic.inventario, pide: (clase, tipo = "reliquia") => { A!.send("dame", { clase, tipo }); }, enviar: (verbo, campos) => AI!.send(verbo, campos) }; pages.push(pg); return pg;
  };
  const pump = (n = 2) => { for (let k = 0; k < n; k++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  return { inst, add, pump };
}

test("over the plug: the page's mover and an agent's intent do the same; the server swaps, refuses a bad slot, and nobody else's Bolsa moves", () => {
  const W = mundo(); const a = W.add(), b = W.add(); W.pump(3);
  a.pide("alfa"); a.pide("beta"); a.pide("gamma", "token"); b.pide("delta"); W.pump(3);
  const lista = () => a.i.lista().map((o) => `${o.clase}:${o.hueco}`).sort();
  assert.deepEqual(lista(), ["alfa:0", "beta:1", "gamma:2"], "the owner is told each object's slot");
  const id = (clase: string) => a.i.lista().find((o) => o.clase === clase)!.id;
  assert.ok(a.i.mover(id("alfa"), 20).ok); W.pump(3);
  assert.deepEqual(lista(), ["alfa:20", "beta:1", "gamma:2"]);
  // the agent's verb: the raw intent, no controller
  a.enviar("mover", { id: id("gamma"), hueco: 20 }); W.pump(3);
  assert.deepEqual(lista(), ["alfa:2", "beta:1", "gamma:20"], "an occupied slot swaps");
  // a bad slot: refused, said, nothing moved
  a.i.estado.ultimoRechazo = ""; a.i.mover(id("beta"), 77); W.pump(3);
  assert.match(a.i.estado.ultimoRechazo, /no existe/); assert.deepEqual(lista(), ["alfa:2", "beta:1", "gamma:20"]);
  // somebody else's object id: nothing (it is not in the caller's Bolsa)
  const delta = b.i.lista()[0]; assert.equal(delta.hueco, 0);
  a.i.estado.ultimoRechazo = ""; a.i.mover(delta.id === id("alfa") ? "o99" : delta.id, 5); W.pump(3);
  assert.deepEqual(b.i.lista().map((o) => o.hueco), [0], "B's Bolsa did not move");
  // equip → the slot is free; the carried thing comes back to a chosen slot; an occupied one refuses
  assert.ok(a.i.equipar(id("alfa")).ok); W.pump(3);
  a.i.mover(id("alfa"), 1); W.pump(3);
  assert.match(a.i.estado.ultimoRechazo, /ocupado/); assert.equal(a.i.lista().find((o) => o.clase === "alfa")!.portado, true);
  assert.ok(a.i.mover(id("alfa"), 30).ok); W.pump(3);
  assert.deepEqual(a.i.lista().find((o) => o.clase === "alfa"), { ...a.i.lista().find((o) => o.clase === "alfa")!, portado: false, hueco: 30 });
});

test("the declaration: `mover` is a spoken verb (agents and screen readers), `objeto.hueco` rides the owner's list", () => {
  assert.deepEqual(inventario.issues, []);
  assert.equal(inventario.intents?.mover?.spoken, "mover un objeto a otro hueco");
  assert.ok(inventario.events?.objeto?.fields?.hueco);
});

// ── the page's pure part ──
const obj = (o: Partial<Objeto> & { id: string }): Objeto => ({ tipo: "reliquia", clase: "r", nombre: o.id, icono: "", color: "", valor: 0, n: 1, portado: false, ...o });

test("plano: objects sit in the slot the server gave them; one without a slot (an older server) or in a taken one takes the first free socket", () => {
  const p = plano([obj({ id: "a", hueco: 5 }), obj({ id: "b", hueco: 0 }), obj({ id: "c" }), obj({ id: "d", hueco: 5 }), obj({ id: "e", hueco: 99 }), obj({ id: "f", tipo: "arma", portado: true, hueco: 3 })]);
  assert.deepEqual(p.bolsa.slice(0, 7).map((x) => x?.id ?? null), ["b", "c", "d", "e", null, "a", null]);
  assert.equal(p.ocupados, 5); assert.equal(p.equipo[0]?.id, "f"); assert.equal(p.bolsa.length, 42);
});

test("ordenDeSoltar: a bag object goes to any other slot (free or held); a carried one to an empty slot, else just back; only weapons and relics are equipped", () => {
  const arma = obj({ id: "w", tipo: "arma", hueco: 0 }), tok = obj({ id: "t", tipo: "token", clase: "semilla", hueco: 1 }), llevada = obj({ id: "l", portado: true });
  const bolsa = plano([arma, tok, llevada]).bolsa;
  assert.deepEqual(ordenDeSoltar(arma, { zona: "bolsa", i: 9 }, bolsa), { verbo: "mover", id: "w", hueco: 9 });
  assert.deepEqual(ordenDeSoltar(arma, { zona: "bolsa", i: 1 }, bolsa), { verbo: "mover", id: "w", hueco: 1 }, "onto a held slot: the server swaps");
  assert.equal(ordenDeSoltar(arma, { zona: "bolsa", i: 0 }, bolsa), null, "onto itself");
  assert.equal(ordenDeSoltar(arma, { zona: "bolsa", i: null }, bolsa), null, "the gap between slots, no slot named");
  assert.equal(ordenDeSoltar(arma, null, bolsa), null);
  assert.deepEqual(ordenDeSoltar(arma, { zona: "equipo", i: 0 }, bolsa), { verbo: "equipar", id: "w" });
  assert.equal(ordenDeSoltar(tok, { zona: "equipo", i: 2 }, bolsa), null, "a token is never carried");
  assert.deepEqual(ordenDeSoltar(llevada, { zona: "bolsa", i: 12 }, bolsa), { verbo: "mover", id: "l", hueco: 12 }, "a carried relic onto an empty slot");
  assert.deepEqual(ordenDeSoltar(llevada, { zona: "bolsa", i: 0 }, bolsa), { verbo: "desequipar", id: "l" }, "onto a held slot: put back, the server finds it a place");
  assert.deepEqual(ordenDeSoltar(llevada, { zona: "bolsa", i: null }, bolsa), { verbo: "desequipar", id: "l" }, "anywhere on the grid, as before");
  assert.equal(ordenDeSoltar(llevada, { zona: "equipo", i: 1 }, bolsa), null, "already carried");
});

test("cumplida and the words: done when the server's list shows it; every sentence names the object and, for a slot, counts from 1", () => {
  assert.ok(cumplida({ verbo: "mover", id: "a", hueco: 4 }, { portado: false, hueco: 4 }));
  assert.ok(!cumplida({ verbo: "mover", id: "a", hueco: 4 }, { portado: false, hueco: 3 }));
  assert.ok(!cumplida({ verbo: "mover", id: "a", hueco: 4 }, undefined));
  assert.ok(cumplida({ verbo: "equipar", id: "a" }, { portado: true, hueco: 0 }) && cumplida({ verbo: "desequipar", id: "a" }, { portado: false, hueco: 0 }));
  assert.equal(avisoHecho({ nombre: "Lira" }, { verbo: "mover", id: "a", hueco: 4 }), "Lira is in slot 5");
  assert.match(avisoCogido({ nombre: "Lira" }), /^Lira lifted\..*Enter.*Escape/);
  assert.equal(etiquetaDestino(null, 4, "bolsa"), "Backpack slot 5: empty");
  assert.match(etiquetaDestino(obj({ id: "x", nombre: "Lira" }), 4, "bolsa"), /slot 5: Enter swaps$/);
});
