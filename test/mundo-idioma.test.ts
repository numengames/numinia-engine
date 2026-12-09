// conMundo passes the WORLD's language (ficha.json `idioma`) to the lock and the counters: an English world reads English refusals,
// a Spanish world (or a caller that gives no language) keeps the Spanish ones, an unknown language reads English.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import chatServer from "../features/chat/server.ts";
import funciones from "../features/servidor.ts";
import { crearCliente as clienteCerradura } from "../features/cerradura/client.ts";
import { crearCliente as clienteContadores } from "../features/contadores/client.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (): GuestKeeper => ({ load: () => "ana", save: () => {} });

/** A world built through conMundo with `idioma` (undefined = the caller says nothing); returns what the lock and a counter refuse with. */
function rechazos(idioma: string | undefined) {
  const ficheros: Record<string, unknown> = { "contadores.json": { contadores: [{ id: "sala", nombre: "Sala", tipo: "cuenta_atras", segundos: 60, x: 0, z: 0, manda: "todos" }] } };
  const partes = conMundo(funciones, (f) => ficheros[f], () => {}, undefined, idioma === undefined ? {} : { idioma });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [chatServer, ...partes.filter((p) => p.feature.id === "cerradura" || p.feature.id === "contadores")], identitySign: sign, puede: () => false });
  const t = inst.join(0), cer = clienteCerradura(), con = clienteContadores();
  const s = new ClientSession(t, { identity: keeper(), features: [cer.part, ...con.parts] });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s.entity] = fx(1); inst.sim.tf.cols.z[s.entity] = fx(1); pump(12); // next to the counter
  cer.cerradura.abrir("nada"); pump();
  const cerradura = cer.cerradura.estado.ultimoRechazo;
  s.features.send("chat", "decir", { texto: "/contador sala baila", alcance: "cerca" }); pump(3);
  return { cerradura, contador: con.contadores.aviso() };
}

test("conMundo: an English world's lock and counters refuse in English", () => {
  const r = rechazos("en");
  assert.match(r.cerradura, /There is no lock «nada»/);
  assert.match(r.contador, /I do not understand «baila»/);
  assert.doesNotMatch(r.contador, /No entiendo/);
});

test("conMundo: a Spanish world, or no language at all, keeps the Spanish refusals", () => {
  for (const idioma of ["es", undefined]) {
    const r = rechazos(idioma);
    assert.match(r.cerradura, /No hay ninguna cerradura «nada»/, String(idioma));
    assert.match(r.contador, /No entiendo «baila»/, String(idioma));
  }
});

test("conMundo: an unknown world language reads English; no language leaves the house parts untouched", () => {
  assert.match(rechazos("pt-br").cerradura, /There is no lock/);
  const sin = conMundo(funciones, () => undefined);
  assert.equal(sin.find((p) => p.feature.id === "cerradura"), funciones.find((p) => p.feature.id === "cerradura"));
  assert.equal(sin.find((p) => p.feature.id === "contadores"), funciones.find((p) => p.feature.id === "contadores"));
  const en = conMundo(funciones, () => undefined, () => {}, undefined, { idioma: "en" });
  assert.notEqual(en.find((p) => p.feature.id === "cerradura"), funciones.find((p) => p.feature.id === "cerradura"));
  assert.equal(conMundo(funciones, () => undefined, () => {}, undefined, { idioma: "" }).find((p) => p.feature.id === "cerradura"), funciones.find((p) => p.feature.id === "cerradura"));
});
