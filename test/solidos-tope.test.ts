// SOL1: the simulation honours at most SOLIDS_MAX solid things (the first ones in key order); more used to be dropped without a word.
// Now: a pure count (sim), the instance keeps it, the server tells it (/status, /metrics, /metrics.prom, ONE log line per change), a builder who
// makes one more thing solid is told (objetos `aviso`, the change still lands) and the world check warns. What the simulation keeps, and the
// reference fingerprint, are unchanged (solids never enter it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hex } from "../packages/core/src/index.ts";
import { contarSolidos, createSim, setSolids, solidosFueraDeTope, solidsFrom, SOLIDS_MAX, stateHash, spawnAvatar, step, REFERENCE, referenceRecording, replayFingerprint } from "../packages/sim/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { startServer } from "../packages/server/src/server.ts";
import { crearAvisoSolidos, textoSolidosPerdidos } from "../packages/server/src/solidos-aviso.ts";
import { solidosDeDatos } from "../packages/server/src/solidos-mundo.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { objetos, SOLIDOS_TOPE } from "../features/objetos/feature.ts";
import { TEXTOS_OBJETOS } from "../features/objetos/textos.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };

const BLOQUE = biblioteca.modelos.find((m) => m.id === "bloque")!.modelo;
const clave = (i: number) => `o${String(i).padStart(4, "0")}`;
const caja = (i: number, solido = true) => ({ solido, bx0: i, by0: 0, bz0: 0, bx1: i + 0.5, by1: 1, bz1: 0.5 });
const valores = (n: number, solidos = n): [string, Record<string, unknown>][] => Array.from({ length: n }, (_, i) => [clave(i), caja(i % 90, i < solidos)] as [string, Record<string, unknown>]);

test("the cap the feature knows is the one the simulation honours", () => { assert.equal(SOLIDOS_TOPE, SOLIDS_MAX); });

test("sim: counts solid things beyond the cap (512 → 0, 513 → 1, 600 → 88) without changing which boxes are kept", () => {
  assert.equal(solidosFueraDeTope(valores(0)), 0);
  assert.equal(solidosFueraDeTope(valores(SOLIDS_MAX)), 0);
  assert.equal(solidosFueraDeTope(valores(SOLIDS_MAX + 1)), 1);
  assert.equal(solidosFueraDeTope(valores(600)), 88);
  assert.equal(contarSolidos(valores(700, 600)), 600, "things that are not solid are not counted");
  assert.equal(contarSolidos([["plano", { solido: true, bx0: 0, bx1: 0, bz0: 0, bz1: 1 }]]), 0, "a box with no width is not a solid (the same rule as solidsFrom)");
  const cajas = solidsFrom(valores(600));
  assert.equal(cajas.length, SOLIDS_MAX * 6, "the simulation still keeps 512");
  const primeras = solidsFrom(valores(SOLIDS_MAX));
  assert.deepEqual([...cajas], [...primeras], "and they are the first 512 in key order, as before");
});

test("sim: the fingerprint of the reference run is unchanged, and setting 600 solids (or counting them) never enters a state hash", () => {
  assert.equal(hex(replayFingerprint(referenceRecording(REFERENCE.seed, REFERENCE.ticks, REFERENCE.n))), "6b1ef57c"); // same pin as test/engine.test.ts (sim format 9)
  const a = createSim(7, 4), b = createSim(7, 4);
  spawnAvatar(a, 0); spawnAvatar(b, 0);
  setSolids(b, solidsFrom(valores(600)));
  solidosFueraDeTope(valores(600));
  assert.equal(stateHash(a), stateHash(b), "solids are world geometry: not part of the fingerprint");
  step(a, new Int32Array([0, 0, 0, 0])); step(b, new Int32Array([0, 0, 0, 0]));
  assert.equal(stateHash(a), stateHash(b), "an avatar far from every box moves the same");
});

test("the warning: ONE line per change, rate-limited, says how to fix it, and a world at 0 says nothing", () => {
  let t = 0; const lineas: string[] = [];
  const dar = crearAvisoSolidos((l) => lineas.push(l), { ahora: () => t, cadaMs: 10_000 });
  for (let i = 0; i < 50; i++) dar(0);
  assert.deepEqual(lineas, [], "nothing lost: nothing said");
  dar(88); dar(88); dar(88);
  assert.equal(lineas.length, 1, "the same number again and again: one line");
  assert.match(lineas[0], /88 solid things are beyond the 512 the simulation honours; people walk through them\. Remove solids or mark decorations `colision: ninguna`/);
  t = 1_000; dar(89); dar(90);
  assert.equal(lineas.length, 1, "a change inside the window waits");
  t = 10_001; dar(90);
  assert.equal(lineas.length, 2, "…and is told when the window ends, with the number it has now");
  assert.match(lineas[1], /90 solid things/);
  t = 25_000; dar(0);
  assert.equal(lineas.length, 3); assert.match(lineas[2], /every solid thing is inside the 512/);
  dar(0); assert.equal(lineas.length, 3);
  assert.equal(textoSolidosPerdidos(1), "1 solid things are beyond the 512 the simulation honours; people walk through them. Remove solids or mark decorations `colision: ninguna`.");
});

const cosas = defineFeature({
  id: "cosas", version: 1, describe: "Cosas sólidas (prueba de SOL1).",
  state: { describe: "Cada cosa: si es sólida y su caja.", fields: {
    solido: { kind: "bool", default: false },
    bx0: { kind: "fixed", min: -100, max: 100, step: 1 / 64 }, by0: { kind: "fixed", min: -100, max: 100, step: 1 / 64 }, bz0: { kind: "fixed", min: -100, max: 100, step: 1 / 64 },
    bx1: { kind: "fixed", min: -100, max: 100, step: 1 / 64 }, by1: { kind: "fixed", min: -100, max: 100, step: 1 / 64 }, bz1: { kind: "fixed", min: -100, max: 100, step: 1 / 64 },
  } },
});
const sembrar = (api: ServerApi, n: number) => { for (const [k, v] of valores(n)) api.state.set(k, v); };

test("instance: keeps the count of solid things and how many are beyond the cap (not the hash)", () => {
  for (const [n, perdidos] of [[SOLIDS_MAX, 0], [SOLIDS_MAX + 1, 1], [600, 88]] as const) {
    let api!: ServerApi;
    const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; })] });
    sembrar(api, n); inst.tick();
    assert.equal(inst.solidosTotales, n); assert.equal(inst.solidosPerdidos, perdidos);
    assert.equal(inst.sim.solids.length, SOLIDS_MAX * 6, "the simulation honours the first 512, no more, no fewer");
  }
});

test("server: /status, /metrics and /metrics.prom say it; the log gets ONE warning line", async () => {
  const log: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", sesiones: null, version: "prueba", log: (l: string) => log.push(l), statsMs: 60_000, features: [serverPart(cosas, (a) => sembrar(a, 600))] } as never);
  try {
    const url = (p: string) => `http://127.0.0.1:${srv.port}${p}`;
    let st = { solidos: 0, solidosPerdidos: 0 };
    for (let i = 0; i < 100 && st.solidos === 0; i++) { st = await (await fetch(url("/status"))).json() as typeof st; if (!st.solidos) await new Promise((r) => setTimeout(r, 50)); }
    assert.deepEqual({ solidos: st.solidos, solidosPerdidos: st.solidosPerdidos }, { solidos: 600, solidosPerdidos: 88 });
    const m = await (await fetch(url("/metrics"))).json() as { solidos: { total: number; perdidos: number; tope: number } };
    assert.deepEqual(m.solidos, { total: 600, perdidos: 88, tope: 512 });
    const prom = await (await fetch(url("/metrics.prom"))).text();
    assert.match(prom, /^numinia_solids 600$/m); assert.match(prom, /^numinia_solids_lost 88$/m); assert.match(prom, /^numinia_solids_cap 512$/m);
    await new Promise((r) => setTimeout(r, 300)); // several more ticks: still one line
    const avisos = log.filter((l) => l.startsWith("[solidos]"));
    assert.equal(avisos.length, 1, log.join("\n"));
    assert.match(avisos[0], /88 solid things are beyond the 512 .* Remove solids or mark decorations `colision: ninguna`/);
  } finally { await srv.close(); }
});

test("server: a world with no solids at all says 0 and logs nothing", async () => {
  const log: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", sesiones: null, version: "prueba", log: (l: string) => log.push(l), statsMs: 60_000 } as never);
  try {
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json() as { solidos: number; solidosPerdidos: number };
    assert.deepEqual([st.solidos, st.solidosPerdidos], [0, 0]);
    assert.equal(log.filter((l) => l.startsWith("[solidos]")).length, 0);
  } finally { await srv.close(); }
});

/** A world of things with `solidos` of them already solid (a box each), saved as the server saves them; `n` things in all. */
function mundoGuardado(n: number, solidos: number): string {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "solidos-"));
  const lineas = Array.from({ length: n }, (_, i) => JSON.stringify({ t: "2026-12-05T00:00:00.000Z", v: objetos.version, op: "s", key: clave(i), value: {
    modelo: BLOQUE, x: i % 90, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, nombre: `Muro ${i}`, decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1,
    solido: i < solidos, colision: i < solidos ? "caja" : "ninguna", bx0: i < solidos ? i % 90 : 0, by0: 0, bz0: 0, bx1: i < solidos ? (i % 90) + 1 : 0, by1: i < solidos ? 1 : 0, bz1: i < solidos ? 1 : 0,
    alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" } }));
  writeFileSync(join(dir, "objetos.jsonl"), lineas.join("\n") + "\n");
  return dir;
}
function constructor(dir: string, idioma?: string) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearObjetos(undefined, [], [], idioma)], storage: new FileStorage(dir), puede: (_w, accion) => accion === "construir" });
  const t = inst.join(0), cli = crearCliente();
  const s = new ClientSession(t, { features: [cli.part as ClientPart], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const pump = (k = 3) => { for (let i = 0; i < k; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  const avisos = () => s.features.announcements.filter((a) => a.feature === "objetos" && a.event === "aviso");
  const hizo = (id: string) => (s.features.stateOf("objetos").get(id) as { solido?: boolean } | undefined)?.solido === true;
  return { inst, s, pump, avisos, hizo };
}
const AJUSTE = { solido: true, colision: "caja", bx0: 1, by0: 0, bz0: 1, bx1: 2, by1: 1, bz1: 2, oculto: false, volumen: 1, alcance: "burbuja", radio: 8, grupo: "auto", enlace: "" };

test("objetos: making the 513th thing solid still lands, with a notice that carries the same text; the 512th says nothing", () => {
  const W = constructor(mundoGuardado(520, SOLIDS_MAX - 1));
  W.s.features.send("objetos", "ajustar", { id: clave(SOLIDS_MAX - 1), ...AJUSTE }); W.pump();
  assert.equal(W.hizo(clave(SOLIDS_MAX - 1)), true); assert.deepEqual(W.avisos(), [], "the 512th solid is inside the cap: no notice");
  W.s.features.send("objetos", "ajustar", { id: clave(SOLIDS_MAX), ...AJUSTE }); W.pump();
  assert.equal(W.hizo(clave(SOLIDS_MAX)), true, "not refused: the thing is solid in the world");
  const a = W.avisos();
  assert.equal(a.length, 1);
  assert.equal(a[0].text, "1 cosas sólidas pasan del tope de 512 que respeta la simulación: se atraviesan. Quita sólidos o marca los adornos con `colision: ninguna`.");
  assert.equal(a[0].sound, "aviso");
  W.pump(); assert.equal(W.inst.solidosPerdidos, 1, "the instance counts it too");
});

test("objetos: duplicating a solid thing beyond the cap lands and says how many are lost; a non-solid copy says nothing", () => {
  const W = constructor(mundoGuardado(600, 600), "en");
  assert.equal(W.inst.solidosPerdidos, 88, "the world was born over the cap: the instance already knows");
  W.s.features.send("objetos", "duplicar", { id: clave(0) }); W.pump();
  const a = W.avisos();
  assert.equal(a.length, 1);
  assert.equal(a[0].text, "89 solid things are beyond the 512 the simulation honours; people walk through them. Remove solids or mark decorations `colision: ninguna`.");
  assert.equal(W.inst.solidosPerdidos, 89);
  W.s.features.send("objetos", "ajustar", { id: clave(0), ...AJUSTE, solido: false, colision: "ninguna" }); W.pump();
  assert.equal(W.avisos().length, 1, "making a thing NOT solid never warns");
});

test("objetos: the notice fits the 160 bytes of `motivo` in both languages, with room for four digits", () => {
  for (const idioma of ["en", "es"]) {
    const t = TEXTOS_OBJETOS[idioma].solidos_tope.replace("{n}", "9999").replace("{max}", "512");
    assert.ok(Buffer.byteLength(t) <= 160, `${idioma}: ${Buffer.byteLength(t)} bytes`);
    assert.match(t, /colision: ninguna/);
  }
});

test("world check: counts the solids a world folder has saved (and warns past the cap)", () => {
  assert.deepEqual(solidosDeDatos(mundoGuardado(10, 3)), { total: 3, perdidos: 0, tope: 512 });
  assert.deepEqual(solidosDeDatos(mundoGuardado(600, 600)), { total: 600, perdidos: 88, tope: 512 });
  assert.deepEqual(solidosDeDatos(mundoGuardado(513, 513)), { total: 513, perdidos: 1, tope: 512 });
  assert.deepEqual(solidosDeDatos(join(tmpdir(), "no-existe-solidos-sol1")), { total: 0, perdidos: 0, tope: 512 }, "no datos folder: nothing to warn about");
  const vacia = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "solidos-")); mkdirSync(join(vacia, "activos"));
  assert.equal(solidosDeDatos(vacia).total, 0);
});
