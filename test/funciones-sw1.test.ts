// funciones/SW1 · locks, going next to others and fixed phrases get an Entorno switch (R-1) and obey it. They are ON today, so a world with no
// funciones.json (or one that never names them) behaves exactly as before; off, the server refuses every verb with a line that says where to turn the
// piece back on, and the pages show nothing of it. Real server over a real WebSocket on a temp world folder, the real feature list, the real page parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fx } from "../packages/core/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { leerMundo, escribirMundo } from "../packages/server/src/mundo.ts";
import { conMundo } from "../features/mundo.ts";
import partes from "../features/servidor.ts";
import { FUNCIONES } from "../features/funciones/feature.ts";
import { filasFunciones } from "../features/funciones/panel.ts";
import { crearCliente as clienteFunciones } from "../features/funciones/client.ts";
import { crearCliente as clienteCerradura } from "../features/cerradura/client.ts";
import { crearCliente as clienteTele } from "../features/teletransporte/client.ts";
import clienteFrases from "../features/frases/client.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });
const espera = async (f: () => boolean, ms = 5000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await sleep(10); return f(); };
const ESQUEMA = "numinia-engine/funciones@1";

function carpeta(funciones?: object) {
  const raiz = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "sw1-")), entorno = join(raiz, "entorno");
  mkdirSync(entorno, { recursive: true });
  if (funciones) writeFileSync(join(entorno, "funciones.json"), JSON.stringify(funciones));
  return { entorno, leer: () => JSON.parse(readFileSync(join(entorno, "funciones.json"), "utf8")) };
}
async function abrir(c: ReturnType<typeof carpeta>) {
  const logs: string[] = [];
  const srv = await startServer({
    port: 0, host: "127.0.0.1", statsMs: 60000, log: (l) => logs.push(l), secret: "una-clave-de-prueba-larga", construir: "todos",
    entorno: c.entorno, datos: null, subidas: null,
    features: conMundo(partes, leerMundo(c.entorno, (l) => logs.push(l)), (l) => logs.push(l), escribirMundo(c.entorno, (l) => logs.push(l))),
  });
  return { srv, logs };
}
type Mundo = Awaited<ReturnType<typeof abrir>>;

/** A page with the parts the three switches touch. */
async function llegar(m: Mundo, id: string) {
  const t = webSocketClient(`ws://127.0.0.1:${m.srv.port}/ws`), f = clienteFunciones(), c = clienteCerradura(), v = clienteTele();
  const s = new ClientSession(t, { identity: keeper(id), features: [f.part, c.part, v.part, clienteFrases] });
  await t.opened; assert.ok(await espera(() => s.who !== null), "identified");
  m.srv.inst.sim.tf.cols.x[s.entity] = fx(10); m.srv.inst.sim.tf.cols.z[s.entity] = fx(10); // everyone within the phrases' 20 m
  const ev = (feature: string, event: string) => s.features.log.filter((l) => l.feature === feature && l.event === event).map((l) => l.msg);
  return { t, s, f: f.interruptores, c: c.cerradura, v, ev, frases: () => [...s.features.stateOf("frases").keys()] };
}
type Pagina = Awaited<ReturnType<typeof llegar>>;
const rechazos = (p: Pagina, feature: string) => p.ev(feature, "rechazado").map((x) => String(x.motivo));
const cierra = (...ps: Pagina[]) => { for (const p of ps) p.t.close(); };

test("SW1: the three new switches are in the list a panel draws, in order, with words in both languages", () => {
  assert.deepEqual([...FUNCIONES], ["normas", "dardos", "pesca", "cerradura", "teletransporte", "frases"]);
  const filas = filasFunciones({ actual: { cerradura: true, teletransporte: false, frases: true }, fija: {}, puede: true }, "en");
  assert.deepEqual(filas.map((f) => [f.funcion, f.etiqueta, f.activa, f.pulsable]), [["cerradura", "Locks", true, true], ["teletransporte", "Going next to others", false, true], ["frases", "Fixed phrases", true, true]]);
  assert.deepEqual(filasFunciones({ actual: { cerradura: true }, fija: {}, puede: true }, "es").map((f) => f.etiqueta), ["Cerraduras"]);
  assert.deepEqual(filasFunciones({ actual: { cerradura: true, teletransporte: true, frases: true }, fija: {}, puede: false }), [], "nobody who cannot build sees the block");
});

test("SW1: a world with no funciones.json plays as before — the three are on, a lock is placed and opened, phrases are heard, a trip starts; nothing is written", async () => {
  const c = carpeta();
  const m = await abrir(c);
  try {
    const a = await llegar(m, "ana"), b = await llegar(m, "beto");
    assert.ok(await espera(() => a.f.actual().frases === true));
    assert.deepEqual(a.f.actual(), { dardos: true, pesca: true, cerradura: true, teletransporte: true, frases: true });
    assert.deepEqual(a.c.poner({ id: "puerta", metodo: "codigo", codigo: "1234", x: 1, z: 2 }), { ok: true });
    assert.ok(await espera(() => b.c.cerraduras().length === 1), "the lock is there for everyone");
    assert.ok(a.frases().length >= 18, "the list of phrases is published");
    a.s.features.send("frases", "frase", { id: "hello" });
    assert.ok(await espera(() => b.ev("frases", "dicha").length === 1), "the neighbour heard it");
    assert.equal(a.v.activo(), true);
    b.v.pedirGente(); assert.ok(await espera(() => b.v.estado.gente.length === 1));
    assert.deepEqual(b.v.ir(b.v.estado.gente[0].quien), { ok: true });
    assert.ok(await espera(() => b.v.estado.viaje?.ok === true), "the trip is made");
    assert.equal(rechazos(a, "cerradura").length + rechazos(a, "frases").length, 0);
    cierra(a, b);
  } finally { await m.srv.close(); }
  assert.throws(() => c.leer(), /ENOENT/, "reading the state writes no file");
});

test("SW1 cerradura: off from the file refuses every verb with the way to turn it on and shows no lock; on again it all works with no reload", async () => {
  const c = carpeta({ schema: ESQUEMA, cerradura: false });
  const m = await abrir(c);
  try {
    const a = await llegar(m, "ana");
    assert.ok(await espera(() => a.f.actual().cerradura === false));
    for (const intent of ["poner", "abrir", "quitar", "dar"]) a.s.features.send("cerradura", intent, { id: "puerta", metodo: "codigo", codigo: "1234", llave: "oro", x: 1, z: 2 });
    assert.ok(await espera(() => rechazos(a, "cerradura").length === 4));
    for (const x of rechazos(a, "cerradura")) assert.match(x, /cerraduras están apagadas.*Funciones de este mundo/);
    assert.equal(a.c.cerraduras().length, 0);
    assert.equal([...a.s.features.stateOf("cerradura").keys()].length, 0, "nothing was placed");

    a.f.ponerFuncion("cerradura", true);
    assert.ok(await espera(() => a.f.actual().cerradura === true));
    assert.deepEqual(a.c.poner({ id: "puerta", metodo: "codigo", codigo: "1234", x: 1, z: 2 }), { ok: true });
    assert.ok(await espera(() => a.c.cerraduras().length === 1), "on again: the lock is placed");
    assert.deepEqual(a.c.abrir("puerta", "1234"), { ok: true });
    assert.ok(await espera(() => a.c.estado.ultimaAbierta === "puerta"), "on again: it opens");

    await sleep(1100); // one flip a second
    a.f.ponerFuncion("cerradura", false);
    assert.ok(await espera(() => a.f.actual().cerradura === false && a.c.cerraduras().length === 0), "off while a lock exists: the page draws none");
    assert.equal([...a.s.features.stateOf("cerradura").keys()].length, 1, "the lock itself is kept: it comes back when the piece is turned on");
    assert.deepEqual(c.leer(), { schema: ESQUEMA, cerradura: false });
    cierra(a);
  } finally { await m.srv.close(); }
});

test("SW1 teletransporte: off refuses a trip, a map trip and a photo's place with the way to turn it on, and the page reads it as off; on again a trip is made", async () => {
  const c = carpeta({ schema: ESQUEMA, teletransporte: false });
  const m = await abrir(c);
  try {
    const a = await llegar(m, "ana"), b = await llegar(m, "beto");
    assert.ok(await espera(() => a.f.actual().teletransporte === false && a.v.activo() === false && b.v.activo() === false), "the page knows from the first moment");
    b.v.pedirGente(); assert.ok(await espera(() => b.v.estado.gente.length === 1));
    b.v.ir(b.v.estado.gente[0].quien);
    assert.ok(await espera(() => b.v.estado.viaje !== null));
    assert.equal(b.v.estado.viaje!.ok, false);
    assert.match(b.v.estado.viaje!.texto, /apagado en este mundo.*Funciones de este mundo/);
    b.v.irAPunto(3, 4, "Plaza");
    assert.ok(await espera(() => b.ev("teletransporte", "viaje").length === 2));
    b.v.aparecerEnFoto(1, 0, 1);
    assert.ok(await espera(() => b.ev("teletransporte", "viaje").length === 3));
    for (const x of b.ev("teletransporte", "viaje")) { assert.equal(x.ok, false); assert.match(String(x.texto), /Funciones de este mundo/); }
    assert.equal(b.v.estado.viajes, 0, "nobody travelled");

    a.f.ponerFuncion("teletransporte", true);
    assert.ok(await espera(() => b.v.activo() === true), "on again: the world says going together is possible");
    b.v.ir(b.v.estado.gente[0].quien);
    assert.ok(await espera(() => b.v.estado.viajes === 1), "on again: the trip is made");
    cierra(a, b);
  } finally { await m.srv.close(); }
});

test("SW1 frases: off refuses a phrase with the way to turn it on, empties the list on every page and hides the key; on again the list and the phrases are back", async () => {
  const c = carpeta({ schema: ESQUEMA, frases: false });
  const m = await abrir(c);
  try {
    const a = await llegar(m, "ana"), b = await llegar(m, "beto");
    assert.ok(await espera(() => a.f.actual().frases === false));
    assert.ok(await espera(() => a.frases().length === 0 && b.frases().length === 0), "no cards: the list is not published while it is off");
    a.s.features.send("frases", "frase", { id: "hello" });
    assert.ok(await espera(() => rechazos(a, "frases").length === 1));
    assert.match(rechazos(a, "frases")[0], /switched off.*Features of this world/);
    await sleep(150);
    assert.equal(b.ev("frases", "dicha").length, 0, "nobody heard it");

    b.f.ponerFuncion("frases", true);
    assert.ok(await espera(() => a.frases().length >= 18 && b.frases().length >= 18), "on again: the list is back with no reload");
    a.s.features.send("frases", "frase", { id: "hello" });
    assert.ok(await espera(() => b.ev("frases", "dicha").length === 1), "on again: a phrase is heard");

    await sleep(1100);
    a.f.ponerFuncion("frases", false);
    assert.ok(await espera(() => a.frases().length === 0 && b.frases().length === 0), "off again: the list leaves");
    assert.deepEqual(c.leer(), { schema: ESQUEMA, frases: false });
    cierra(a, b);
  } finally { await m.srv.close(); }
});

test("SW1: nobody who cannot build flips them: the file and the state stay as they were", async () => {
  const c = carpeta({ schema: ESQUEMA, frases: true });
  const logs: string[] = [];
  const srv = await startServer({
    port: 0, host: "127.0.0.1", statsMs: 60000, log: (l) => logs.push(l), secret: "una-clave-de-prueba-larga", construir: "nadie",
    entorno: c.entorno, datos: null, subidas: null,
    features: conMundo(partes, leerMundo(c.entorno, (l) => logs.push(l)), (l) => logs.push(l), escribirMundo(c.entorno, (l) => logs.push(l))),
  });
  try {
    const m: Mundo = { srv, logs };
    const a = await llegar(m, "ana");
    assert.ok(await espera(() => a.f.actual().frases === true));
    for (const f of ["cerradura", "teletransporte", "frases"] as const) { a.f.ponerFuncion(f, false); await sleep(1100); }
    assert.ok(await espera(() => a.ev("funciones", "rechazado").length >= 1));
    assert.match(String(a.ev("funciones", "rechazado")[0].motivo), /permiso de construir/);
    assert.deepEqual(a.f.actual(), { dardos: true, pesca: true, cerradura: true, teletransporte: true, frases: true });
    assert.deepEqual(c.leer(), { schema: ESQUEMA, frases: true });
    cierra(a);
  } finally { await srv.close(); }
});
