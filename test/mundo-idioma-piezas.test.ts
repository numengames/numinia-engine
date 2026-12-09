// conMundo passes the WORLD's language (ficha.json `idioma`) to fishing, teleport and objects too: an English world reads
// English refusals, a Spanish world (or a caller that gives no language) keeps the Spanish ones, an unknown language reads English.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import funciones from "../features/servidor.ts";
import { crearCliente as clientePesca } from "../features/pesca/client.ts";
import { crearCliente as clienteViaje } from "../features/teletransporte/client.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => ({ load: () => "ana", save: () => {} });
const PIEZAS = ["pesca", "teletransporte", "objetos"];

/** A world built through conMundo with `idioma` (undefined = the caller says nothing); returns what each piece refuses with. */
function rechazos(idioma: string | undefined, ficheros: Record<string, unknown> = {}) {
  const partes = conMundo(funciones, (f) => ficheros[f], () => {}, undefined, idioma === undefined ? {} : { idioma });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: partes.filter((p) => PIEZAS.includes(p.feature.id)), identitySign: sign, puede: () => false });
  const t = inst.join(0), pes = clientePesca(), via = clienteViaje(), obj = clienteObjetos();
  const s = new ClientSession(t, { identity: keeper(), features: [...pes.parts, via.part, obj.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (n = 3) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(4);
  pes.pesca.lanzar("nada"); pump();
  via.ir(9999); pump();
  obj.constructor.colocar("bloque"); pump();
  return { pesca: pes.pesca.estado().aviso, viaje: via.estado.viaje?.texto ?? "", objetos: obj.constructor.estado.ultimoRechazo, s };
}

test("conMundo: an English world's fishing, teleport and objects refuse in English", () => {
  const r = rechazos("en");
  assert.match(r.pesca, /There is no fishing spot «nada»/);
  assert.match(r.viaje, /no longer connected/);
  assert.match(r.objetos, /You cannot build here/);
});

test("conMundo: a Spanish world, or no language at all, keeps the Spanish refusals", () => {
  for (const idioma of ["es", undefined]) {
    const r = rechazos(idioma);
    assert.match(r.pesca, /No hay ningún sitio de pesca «nada»/, String(idioma));
    assert.match(r.viaje, /ya no está conectada/, String(idioma));
    assert.match(r.objetos, /No puedes construir aquí/, String(idioma));
  }
});

test("conMundo: an unknown world language reads English, also with the world's own pesca.json and photo spawn", () => {
  const ficheros = { "pesca.json": { sitios: [{ id: "lago", nombre: "Lago", x: 5, z: 5, radio: 3 }] }, "entorno.json": { aparicionFoto: true } };
  const r = rechazos("pt-br", ficheros);
  assert.match(r.pesca, /There is no fishing spot «nada»/);
  assert.match(r.viaje, /no longer connected/);
  assert.match(r.objetos, /You cannot build here/);
});

test("conMundo: no language leaves the house parts untouched; a language swaps the three pieces", () => {
  const sin = conMundo(funciones, () => undefined);
  for (const id of PIEZAS) assert.equal(sin.find((p) => p.feature.id === id), funciones.find((p) => p.feature.id === id), id);
  const en = conMundo(funciones, () => undefined, () => {}, undefined, { idioma: "en" });
  for (const id of PIEZAS) assert.notEqual(en.find((p) => p.feature.id === id), funciones.find((p) => p.feature.id === id), id);
  const vacio = conMundo(funciones, () => undefined, () => {}, undefined, { idioma: "" });
  for (const id of PIEZAS) assert.equal(vacio.find((p) => p.feature.id === id), funciones.find((p) => p.feature.id === id), id);
});
