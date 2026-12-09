// S6f-1..4 · the sound of what the SERVER decides is played where the thing is, to whoever is near it, not to whoever
// acted: the lock (`cerradura.abierta`), the machine (`movedores.llegada`), the dart's impact (`dardos.dardo`) and the
// door that closes alone (`puertas.cambio`, `quien` = 0). Each of those events now carries the spot (x/z, or sx/sz for the
// board: x/y there are the face of the board); `features/sonido/server.ts` listens and plays to those within OYE_M.
// Headless, in-memory world, bare pages that use `features.send` (what a rogue client would do) and read what the server sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearSonido } from "../features/sonido/server.ts";
import { OYE_M } from "../features/sonido/feature.ts";
import { crearPuertas } from "../features/puertas/server.ts";
import { crearCerradura } from "../features/cerradura/server.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { crearDardos } from "../features/dardos/server.ts";
import { puertas } from "../features/puertas/feature.ts";
import { cerradura } from "../features/cerradura/feature.ts";
import { movedores } from "../features/movedores/feature.ts";
import { dardos } from "../features/dardos/feature.ts";
import type { MovedorFichero } from "../features/movedores/feature.ts";

const sign = signer("una-clave-de-prueba-larga");
const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });

const PUERTA = { id: "norte", nombre: "Puerta norte", x: 200, z: 40, cierraEn: 1 };
const MOVEDOR: MovedorFichero = { id: "ascensor", nombre: "Ascensor", modelo: "hash-de-prueba", tipo: "interruptor", ax: 300, ay: 0, az: -50, arx: 0, ary: 0, arz: 0, bx: 300, by: 4, bz: -50, brx: 0, bry: 0, brz: 0, sx: 1, sy: 1, sz: 1, duracion: 1, espera: 0, radio: 3, evento: "sube", empiezaEn: "a" };
const DIANA = { id: "diana", nombre: "Diana", x: -150, z: 80, y: 0, radio: 3 };
const CERRADURA = { id: "sotano", metodo: "codigo", codigo: "1234", nombre: "Sótano", x: 400, z: 400 };

type Evento = { feature: string; event: string; msg: Record<string, unknown> };

/** A world with the sound piece and one of each thing; `n` bare pages, each placed with `donde`. */
function mundo(donde: [number, number][]) {
  const inst = new Instance({
    seed: 1, capacity: 16, k: 50, snapshotEvery: 2, log: () => {}, identitySign: sign, puede: () => true,
    features: [crearSonido({}), crearPuertas({ puertas: [PUERTA] }), crearCerradura(), crearMovedores({ movedores: [MOVEDOR] }), crearDardos({ sitios: [DIANA] })],
  });
  const pages = donde.map((_, i) => {
    const t = inst.join(i);
    const s = new ClientSession(t, { identity: keeper(`p${i}`) });
    const vistos: Evento[] = [];
    s.features.tap((feature, event, msg) => vistos.push({ feature, event, msg }));
    return { t, s, vistos };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  const colocar = () => donde.forEach(([x, z], i) => { const e = pages[i].s.entity; inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); });
  pump(); colocar(); pump();
  const suena = (i: number, id: string) => pages[i].vistos.filter((v) => v.feature === "sonido" && v.event === "suena" && v.msg.sonido === id).map((v) => v.msg);
  const de = (i: number, feature: string, event: string) => pages[i].vistos.filter((v) => v.feature === feature && v.event === event).map((v) => v.msg);
  return { inst, pages, pump, suena, de };
}

test("S6f: the four declarations carry the spot and still meet the plug's rules", () => {
  for (const f of [puertas, cerradura, movedores, dardos]) assert.deepEqual(f.issues, [], f.id);
  assert.ok("x" in puertas.events!.cambio.fields && "z" in puertas.events!.cambio.fields);
  assert.ok("x" in cerradura.events!.abierta.fields && "z" in cerradura.events!.abierta.fields);
  assert.ok("x" in movedores.events!.llegada.fields && "z" in movedores.events!.llegada.fields);
  assert.ok("sx" in dardos.events!.dardo.fields && "sz" in dardos.events!.dardo.fields);
  // new fields go AFTER the old ones: additive, nothing already on the wire moves
  assert.deepEqual(Object.keys(puertas.events!.cambio.fields).slice(0, 5), ["quien", "puerta", "nombre", "abierta", "texto"]);
  assert.deepEqual(Object.keys(cerradura.events!.abierta.fields).slice(0, 2), ["id", "evento"]);
  assert.deepEqual(Object.keys(movedores.events!.llegada.fields).slice(0, 5), ["id", "nombre", "lado", "evento", "paso"]);
  assert.equal(Object.keys(dardos.events!.dardo.fields).slice(-2).join(), "sx,sz");
});

test("S6f-4: a door that closes alone sounds at the door, for whoever is near it (nobody acted)", () => {
  // 0 opens the door; 1 stands 20 m away (inside OYE_M); 2 is far
  const W = mundo([[PUERTA.x, PUERTA.z + 1], [PUERTA.x + 20, PUERTA.z], [PUERTA.x + 5 * OYE_M, PUERTA.z]]);
  W.pages[0].s.features.send("puertas", "usar", { puerta: "norte" });
  W.pump(2);
  const abre = W.suena(1, "puerta");
  assert.equal(abre.length, 1, "opening sounds once to the one beside");
  assert.equal(abre[0].espacial, true);
  assert.deepEqual([abre[0].x, abre[0].z], [PUERTA.x, PUERTA.z], "at the door itself, not at the person");
  assert.equal(W.de(1, "puertas", "cambio")[0].x, PUERTA.x, "the event carries the spot");
  // the timer closes it (1 s = 20 ticks): quien = 0, nobody there to take a position from
  W.pump(25);
  const cambios = W.de(1, "puertas", "cambio");
  assert.equal(cambios.length, 2);
  assert.equal(cambios[1].quien, 0, "closed alone");
  assert.equal(cambios[1].abierta, false);
  assert.deepEqual([cambios[1].x, cambios[1].z], [PUERTA.x, PUERTA.z]);
  assert.equal(W.suena(1, "puerta").length, 2, "the closing sounds too (it used to be silent)");
  assert.equal(W.suena(0, "puerta").length, 2, "and to the one who opened it");
  assert.equal(W.suena(2, "puerta").length, 0, "someone far away hears nothing");
});

test("S6f-1: a lock that opens sounds at the lock for those around it, not only for who opened it", () => {
  const W = mundo([[CERRADURA.x + 1, CERRADURA.z], [CERRADURA.x - 20, CERRADURA.z], [0, 0]]);
  W.pages[0].s.features.send("cerradura", "poner", CERRADURA);
  W.pump(2);
  W.pages[0].s.features.send("cerradura", "abrir", { id: "sotano", codigo: "0000" });
  W.pump(2);
  assert.equal(W.suena(1, "cerradura").length, 0, "a wrong code opens nothing and sounds nothing");
  W.pages[0].s.features.send("cerradura", "abrir", { id: "sotano", codigo: "1234" });
  W.pump(2);
  const ev = W.de(0, "cerradura", "abierta");
  assert.equal(ev.length, 1);
  assert.deepEqual([ev[0].x, ev[0].z], [CERRADURA.x, CERRADURA.z], "the event says where the lock is");
  assert.equal(W.de(1, "cerradura", "abierta").length, 0, "the event itself still goes only to who opened it");
  for (const i of [0, 1]) {
    const s = W.suena(i, "cerradura");
    assert.equal(s.length, 1, `page ${i} hears the lock`);
    assert.equal(s[0].espacial, true);
    assert.deepEqual([s[0].x, s[0].z], [CERRADURA.x, CERRADURA.z]);
  }
  assert.equal(W.suena(0, "cerradura")[0].semilla, W.suena(1, "cerradura")[0].semilla, "one seed for both pages");
  assert.equal(W.suena(2, "cerradura").length, 0, "far away: nothing");
});

test("S6f-2: a movedor that arrives sounds where it stops, asked by anyone", () => {
  // 0 is at the movedor's side A and asks; 1 stands 20 m from the arrival spot; 2 is far
  const W = mundo([[MOVEDOR.ax, MOVEDOR.az], [MOVEDOR.bx + 20, MOVEDOR.bz], [-300, 300]]);
  W.pages[0].s.features.send("movedores", "activa", { id: "ascensor" });
  W.pump(2);
  assert.equal(W.suena(1, "maquina").length, 0, "still riding: no sound yet");
  W.pump(25);
  const ll = W.de(1, "movedores", "llegada");
  assert.equal(ll.length, 1);
  assert.deepEqual([ll[0].x, ll[0].z], [MOVEDOR.bx, MOVEDOR.bz], "the event carries where it stopped");
  for (const i of [0, 1]) {
    const s = W.suena(i, "maquina");
    assert.equal(s.length, 1, `page ${i} hears the machine`);
    assert.deepEqual([s[0].x, s[0].z], [MOVEDOR.bx, MOVEDOR.bz]);
  }
  assert.equal(W.suena(2, "maquina").length, 0, "far away: nothing");
});

test("S6f-3: the dart's impact sounds at the board, the throw where the thrower stands", () => {
  // 0 throws from 2 m of the board; 1 stands by the board; 2 stands where the thrower is, far from the board
  const W = mundo([[DIANA.x + 2, DIANA.z], [DIANA.x, DIANA.z + 1], [DIANA.x + 2, DIANA.z]]);
  W.pages[0].s.features.send("dardos", "lanzar", { sitio: "diana", x: 0, y: 0, fuerza: 0.5 });
  W.pump(2);
  const d = W.de(0, "dardos", "dardo");
  assert.equal(d.length, 1, "the dart was thrown");
  assert.deepEqual([d[0].sx, d[0].sz], [DIANA.x, DIANA.z], "the event carries the board's spot, not the face");
  assert.notEqual(d[0].anillo, "fuera", "this throw sticks (a miss has no impact sound)");
  const imp = W.suena(1, "dardo-impacto");
  assert.equal(imp.length, 1);
  assert.deepEqual([imp[0].x, imp[0].z], [DIANA.x, DIANA.z], "the impact is at the board");
  assert.equal(W.suena(1, "dardo-lanzar").length, 1, "the throw is heard by those around the thrower");
  assert.deepEqual([W.suena(1, "dardo-lanzar")[0].x, W.suena(1, "dardo-lanzar")[0].z], [DIANA.x + 2, DIANA.z], "at the thrower");
});

test("S6f-3: a thrower far from the board (a remote wall) hears the impact at the board, not beside themselves", () => {
  const remota = { ...DIANA, remoto: true };
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: () => {}, identitySign: sign, features: [crearSonido({}), crearDardos({ sitios: [remota] })] });
  const lejos = inst.join(0), cerca = inst.join(1);
  const a = new ClientSession(lejos, { identity: keeper("a") }), b = new ClientSession(cerca, { identity: keeper("b") });
  const suena = (s: ClientSession, id: string) => s.features.log.filter((l) => l.feature === "sonido" && l.event === "suena" && l.msg.sonido === id).map((l) => l.msg);
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { lejos.flush(); cerca.flush(); inst.tick(); lejos.flush(); cerca.flush(); } };
  pump();
  inst.sim.tf.cols.x[a.entity] = fx(900); inst.sim.tf.cols.z[a.entity] = fx(900);
  inst.sim.tf.cols.x[b.entity] = fx(DIANA.x); inst.sim.tf.cols.z[b.entity] = fx(DIANA.z);
  pump();
  a.features.send("dardos", "jugar", { sitio: "diana", desde: "lejos" });
  pump();
  a.features.send("dardos", "lanzar", { sitio: "diana", x: 0, y: 0, fuerza: 0.5, desde: "lejos" });
  pump();
  const imp = suena(b, "dardo-impacto");
  assert.equal(imp.length, 1, "whoever stands by the board hears the impact");
  assert.deepEqual([imp[0].x, imp[0].z], [DIANA.x, DIANA.z], "where it hit");
  assert.equal(suena(b, "dardo-lanzar").length, 0, "the throw is at the thrower, 1000 m away: not heard by the board");
  assert.equal(suena(a, "dardo-impacto").length, 0, "and the thrower, far away, is not placed next to the impact either");
});
