// lucha/cuerpo: the BODY in a fight — whoever strikes plays an attack move then the guard, on every page that sees the blow;
// a person hit flinches; the clips are asked for ahead once the page hears of fighting. Presentation only (view.movimiento).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import type { MovimientoVista, ViewHooks } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { crearLucha } from "../features/lucha/server.ts";
import { crearCliente } from "../features/lucha/client.ts";
import { CLIPS_DE_LUCHA, GESTO_DE_HABILIDAD, GOLPES_BASICOS, GUARDIA, GUARDIA_S, REACCION, movimientoDeAtaque, movimientoDeGolpe } from "../features/lucha/cuerpo.ts";
import { MOVIMIENTOS } from "../features/gestos/movimientos.ts";

const KEY = "c:guardian-1";
const G = { id: "guardian-1", especie: "guardian-crisalida", x: 10, z: 0, y: 0, fija: true };
const sign = signer("una-clave-de-prueba-larga");

test("cuerpo: the attack, the flinch and the guard use clips the house moves know, end by themselves and draw calm", () => {
  const conocidos = new Set(MOVIMIENTOS.flatMap((m) => m.clips));
  for (const c of [...CLIPS_DE_LUCHA, ...GOLPES_BASICOS, ...Object.values(GESTO_DE_HABILIDAD), REACCION, GUARDIA]) assert.ok(conocidos.has(c), `clip ${c} is one of the house's`);
  for (const m of [movimientoDeAtaque(0), movimientoDeAtaque(1), movimientoDeAtaque(0, "discontinuidad"), movimientoDeGolpe()]) {
    assert.equal(m.clips.at(-1), GUARDIA, "ends in the guard");
    assert.equal(m.modo, "bucle"); assert.equal(m.hastaS, GUARDIA_S); assert.equal(m.viva, false, "the guard draws at the idle rate");
  }
  assert.notEqual(movimientoDeAtaque(0).clips[0], movimientoDeAtaque(1).clips[0], "a plain blow alternates");
  assert.equal(movimientoDeAtaque(0, "discontinuidad").clips[0], "espada-tajo");
});

function arena() {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas: [G], semilla: 7 })], log: () => {}, identitySign: sign });
  const t = { now: 1_000_000 };
  const pages = Array.from({ length: 2 }, (_, i) => {
    const movs: { quien: number; mov: MovimientoVista | null }[] = [], pre: string[][] = [];
    const tr = inst.join(i), cli = crearCliente(undefined, () => t.now);
    const k: GuestKeeper & { token: string | null } = { token: null, load: () => k.token, save: (x: string) => { k.token = x; } };
    const view: ViewHooks = {
      label() {}, bounce() {}, place() {}, tag() {}, sonido: () => true, announce() {},
      movimiento: (quien, mov) => { movs.push({ quien, mov }); return true; },
      precargarMovimientos: (c) => pre.push([...c]),
    };
    return { t: tr, s: new ClientSession(tr, { features: [cli.part], identity: k, view }), l: cli.lucha, movs, pre };
  });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { for (const c of pages) c.t.flush(); inst.tick(); for (const c of pages) c.t.flush(); } };
  const place = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  pump(); pump(2);
  place(pages[0].s.entity, 11, 0); place(pages[1].s.entity, 12, 1);
  pump(12);
  return { pages, pump };
}

test("cuerpo: my blow plays the attack on me and on my neighbour's page, then the flinch of the creature's answer; the clips were asked for ahead", () => {
  const W = arena();
  const [yo, vecino] = W.pages;
  assert.ok(yo.pre.some((c) => c.join() === CLIPS_DE_LUCHA.join()), "asked for the fight's clips once it heard of fighting");
  assert.equal(yo.pre.length, 1, "only once");
  yo.l.golpear(KEY); W.pump(2);
  const mio = yo.movs.find((m) => m.quien === yo.s.entity), suyo = vecino.movs.find((m) => m.quien === yo.s.entity);
  assert.ok(mio?.mov && GOLPES_BASICOS.includes(mio.mov.clips[0]), `my own body swings: ${JSON.stringify(yo.movs)}`);
  assert.ok(suyo?.mov && suyo.mov.clips[0] === mio.mov.clips[0], "and the neighbour sees the same swing");
  assert.equal(yo.movs.filter((m) => m.mov?.id === "lucha-encaja").length, 0, "the flinch waits (so the swing is seen first)");
});

test("cuerpo: the creature's answer makes me flinch after the swing (and a miss is still a swing)", async () => {
  const W = arena();
  const [yo] = W.pages;
  yo.l.golpear(KEY); W.pump(2);
  await new Promise((r) => setTimeout(r, 520));
  const orden = yo.movs.filter((m) => m.quien === yo.s.entity).map((m) => m.mov?.id);
  assert.ok(orden.length >= 2 && orden[0] !== "lucha-encaja", `${orden}`);
  assert.equal(orden.at(-1), "lucha-encaja", `swing first, flinch last: ${orden}`);
});
