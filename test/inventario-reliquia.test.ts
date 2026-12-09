// MIS-246 Y2 part 2: a relic (objeto@1) shows as a card (V1) and can be read. A carried relic is a card in the shared state
// (`r:<entity>:<id>`) that people near, screen readers and agents read (`cards()`); the owner's detail card says description,
// Competencia, property and Factor de Riesgo, es and en; `"visible": false` keeps a relic to its owner. Same words, one place (ficha.ts).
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
import { leerObjeto } from "../features/inventario/objeto.ts";
import { claveArma, claveReliquia, frase, lineaCarta, lineasDetalle, LINEA_MAX } from "../features/inventario/ficha.ts";

const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const MODELO = "b".repeat(64);
const en = (e: string, _es: string) => e, es = (_e: string, s: string) => s;

const LIRA = { formato: "objeto@1", id: "lira-de-nyx", tipo: "reliquia", clase: "lira", nombre: "Lira de Nyx", descripcion: "Instrumento de resonancia cósmica.", competencia: "Tecnomancia", propiedad: "Resonancia Memorística", factorRiesgo: { nombre: "Desfase Armónico", consecuencia: "Si se obtiene un Fracaso, hay glitches." } };
const OJO = { formato: "objeto@1", id: "ojo-de-luz", tipo: "reliquia", clase: "ojo", nombre: "Ojo de luz", competencia: "Vigilia", factorRiesgo: { nombre: "Ceguera", consecuencia: "Un Fracaso apaga la vista." }, visible: false };
const ESPADA = { formato: "objeto@1", id: "espada-de-luz", tipo: "arma", clase: "espada", nombre: "Espada de luz", competencia: "Esgrima", modelo: MODELO };
const fichero = (o: { id: string }) => ({ fichero: `objetos/${o.id}.json`, texto: JSON.stringify(o) });

test("objeto@1 `visible`: a relic is on show by default; false keeps it private; a non-boolean is said; a weapon's is ignored, said", () => {
  const r = (o: Record<string, unknown>) => leerObjeto("objetos/x.json", JSON.stringify({ ...LIRA, ...o }));
  const a = r({}); assert.ok(a.ok && a.objeto.visible === true, "default: visible");
  const b = r({ visible: false }); assert.ok(b.ok && b.objeto.visible === false);
  const c = r({ visible: "no" }); assert.ok(!c.ok && c.problemas.some((p) => p.includes("«visible»") && p.includes("true o false")), "says how to fix it");
  const d = r({ tipo: "arma", factorRiesgo: undefined, visible: false }); assert.ok(d.ok && d.avisos.some((x) => x.includes("«visible»")) && d.objeto.visible === true, "only relics: ignored, said");
});

test("the card line: one place, es and en in the same words; an empty part is left out; the keys fit 64 bytes", () => {
  assert.equal(lineaCarta({ tipo: "reliquia", competencia: "Tecnomancia", propiedad: "Resonancia Memorística", riesgo: "Desfase Armónico" }), "Relic / Reliquia · Tecnomancia · Resonancia Memorística · risk / riesgo: Desfase Armónico");
  assert.equal(lineaCarta({ tipo: "arma", competencia: "Esgrima", propiedad: "", riesgo: "" }), "Weapon / Arma · Esgrima");
  assert.ok(new TextEncoder().encode(lineaCarta({ tipo: "reliquia", competencia: "ñ".repeat(32), propiedad: "ñ".repeat(40), riesgo: "ñ".repeat(40) })).length <= LINEA_MAX, "cut by bytes");
  assert.ok(new TextEncoder().encode(claveReliquia(1_000_000, "o999999999")).length <= 64 && claveReliquia(7, "o3") === "r:7:o3" && claveArma(7) === "a:7");
});

test("the owner's detail card: description, Competencia, property, Factor de Riesgo with its consequence — es and en, no empty rows, none for tokens", () => {
  const lira = { tipo: "reliquia", nombre: "Lira de Nyx", descripcion: LIRA.descripcion, competencia: "Tecnomancia", propiedad: "Resonancia Memorística", riesgo: "Desfase Armónico", consecuencia: "Glitches." };
  assert.deepEqual(lineasDetalle(lira, es).map((l) => [l.etiqueta, l.texto]), [["Descripción", LIRA.descripcion], ["Competencia", "Tecnomancia"], ["Propiedad", "Resonancia Memorística"], ["Factor de Riesgo", "Desfase Armónico: Glitches."]]);
  assert.deepEqual(lineasDetalle(lira, en).map((l) => l.etiqueta), ["Description", "Competence", "Property", "Risk factor"]);
  assert.equal(frase(lira, en), "Lira de Nyx, relic. Description: Instrumento de resonancia cósmica.. Competence: Tecnomancia. Property: Resonancia Memorística. Risk factor: Desfase Armónico: Glitches.");
  assert.deepEqual(lineasDetalle({ tipo: "reliquia", nombre: "X", competencia: "", riesgo: "" }, es), [], "nothing invented");
  assert.deepEqual(lineasDetalle({ tipo: "token", nombre: "Semilla", competencia: "x", riesgo: "y" }, es), [], "a token has no such card");
});

test("the declaration carries the card (V1): a thing with a role and a name, readable without a gesture", () => {
  assert.deepEqual(inventario.issues, []);
  assert.equal(inventario.state?.card?.role, "objeto");
  assert.equal(inventario.state?.card?.name, "{nombre}");
  assert.equal(inventario.state?.card?.description, "{linea}");
});

// a donor of the test: the same server-only `otorga` door misiones uses, with `objeto`
const DONANTE = defineFeature({
  id: "regalo", version: 1, level: "base", describe: "Prueba: da lo que se pide.",
  intents: { dame: { describe: "Pedir un objeto.", spoken: "pedir un objeto", fields: { objeto: { kind: "text", maxBytes: 32 } } } },
  events: { otorga: { describe: "Solo servidor.", fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["arma", "reliquia", "token"] }, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 }, objeto: { kind: "text", maxBytes: 32, default: "" } }, announce: "silent" } },
});
const donante = serverPart(DONANTE, (api) => { api.on("dame", (e, m) => { const objeto = String(m.objeto); api.emit("otorga", objeto ? { quien: e, tipo: "token", clase: "x", nombre: "ignorado", objeto } : { quien: e, tipo: "reliquia", clase: "suelta", nombre: "Reliquia suelta" }, "server"); }); });

type Pagina = { s: ClientSession; t: ReturnType<Instance["join"]>; i: ReturnType<typeof crearCliente>["inventario"]; pide: (objeto: string) => void };
function mundo(objetos: { fichero: string; texto: string }[]) {
  const registro: string[] = [];
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [donante, crearInventario({ donantes: [["regalo", "otorga"]], objetos: () => objetos })], identitySign: sign, activo: (sha: string) => sha === MODELO, log: (m: string) => registro.push(m) } as never);
  const pages: Pagina[] = [];
  const add = (k: Keeper = keeper()): Pagina => {
    let A: ClientApi | null = null;
    const t = inst.join(pages.length), ic = crearCliente(), cd = clientPart(DONANTE, (api) => { A = api; });
    const s = new ClientSession(t, { features: [cd, ...ic.parts], identity: k, view: { label() {}, bounce() {}, lleva() {} } });
    const pg: Pagina = { s, t, i: ic.inventario, pide: (objeto) => { A!.send("dame", { objeto }); } }; pages.push(pg); return pg;
  };
  const pump = (n = 2) => { for (let k = 0; k < n; k++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  return { inst, add, pump, registro };
}
const fichas = (p: Pagina) => p.s.features.cards().filter((c) => c.feature === "inventario");

test("over the real plug: a carried relic is a card EVERY page reads; put back, it is gone; `visible: false` stays private to its owner", () => {
  const W = mundo([LIRA, OJO, ESPADA].map(fichero));
  const a = W.add(), b = W.add(); W.pump(3);
  assert.equal(W.registro.filter((m) => m.includes("objeto@1")).length, 0, "the world's files are all valid");
  a.pide("lira-de-nyx"); a.pide("ojo-de-luz"); a.pide("espada-de-luz"); W.pump(3);
  const lira = a.i.lista().find((o) => o.clase === "lira")!, ojo = a.i.lista().find((o) => o.clase === "ojo")!, espada = a.i.lista().find((o) => o.clase === "espada")!;
  assert.deepEqual([lira.propiedad, lira.descripcion, lira.consecuencia], ["Resonancia Memorística", LIRA.descripcion, LIRA.factorRiesgo.consecuencia], "the owner's list carries the whole card");
  assert.equal(fichas(b).length, 0, "nothing carried: no card yet");
  assert.ok(a.i.equipar(lira.id).ok && a.i.equipar(ojo.id).ok && a.i.equipar(espada.id).ok); W.pump(3);
  const ent = a.s.entity;
  // B reads it: the card (screen readers, agents) and the controller
  const enB = fichas(b).sort((x, y) => x.key.localeCompare(y.key));
  assert.deepEqual(enB.map((c) => c.key), [claveArma(ent), claveReliquia(ent, lira.id)].sort(), "the relic and the weapon in the hand; the private relic is not there");
  const cl = enB.find((c) => c.key === claveReliquia(ent, lira.id))!;
  assert.deepEqual([cl.role, cl.name, cl.description], ["objeto", "Lira de Nyx", "Relic / Reliquia · Tecnomancia · Resonancia Memorística · risk / riesgo: Desfase Armónico"]);
  assert.equal(enB.find((c) => c.key === claveArma(ent))!.description, "Weapon / Arma · Esgrima");
  assert.deepEqual(b.i.reliquiasALaVista().map((r) => [r.ent, r.nombre]), [[ent, "Lira de Nyx"]]);
  assert.ok(!JSON.stringify(b.s.features.cards()).includes("Ojo de luz") && !JSON.stringify(b.s.features.cards()).includes("Ceguera"), "the private relic never reaches another page");
  assert.equal(b.i.lista().length, 0, "and B never gets A's Bolsa");
  // the owner reads the private one in full from the controller (the panel prints the same rows)
  assert.match(a.i.fichaDe(ojo.id), /^Ojo de luz, /);
  assert.ok(a.i.fichaDe(ojo.id).includes("Ceguera: Un Fracaso apaga la vista."));
  assert.equal(a.i.lista().find((o) => o.id === ojo.id)!.portado, true);
  // put one back: its card goes; the other stays
  assert.ok(a.i.desequipar(lira.id).ok); W.pump(3);
  assert.deepEqual(fichas(b).map((c) => c.key), [claveArma(ent)]);
  assert.equal(b.i.reliquiasALaVista().length, 0);
  assert.ok(a.i.equipar(lira.id).ok); W.pump(3); assert.equal(fichas(b).length, 2);
  // leaving takes every card away
  W.inst.disconnect(ent); W.pump(3);
  assert.equal(fichas(b).length, 0, "gone with the avatar");
});

test("a relic given without an objeto@1 (a plain `otorga`) is on show by default too; a world without relics sends nothing new", () => {
  const W = mundo([]);
  const a = W.add(), b = W.add(); W.pump(3);
  assert.equal(fichas(b).length, 0);
  a.pide(""); W.pump(3);
  const suelta = a.i.lista()[0]; assert.equal(suelta?.nombre, "Reliquia suelta");
  assert.ok(a.i.equipar(suelta.id).ok); W.pump(3);
  assert.deepEqual(fichas(b).map((c) => c.name), ["Reliquia suelta"]);
  assert.equal(fichas(b)[0].description, "Relic / Reliquia", "no Competencia known: only what is true");
});
