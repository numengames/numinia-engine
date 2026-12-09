// lucha: the training dummy (bestiario `entrenamiento`). It only receives: its armour takes a share off every blow and ability,
// it never strikes back, never dissolves (at 0 it is whole again), and it keeps the count since its first blow in the shared
// state (total, golpes, decimas). After CALMA_ENTRENO_S without blows it is whole and `quieta`, the last count stays readable,
// and the next blow starts a new count. The page shows each blow as a rising number (view.numero), the dummy's plate line and
// the Objetivo frame's meter. Floating numbers: pure path of render/numeros.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lucha, trasArmadura, CALMA_ENTRENO_S, ENFRIAMIENTO_TICKS, DANO_BASE, DANO_VAR } from "../features/lucha/feature.ts";
import { crearLucha, valorDe, HZ } from "../features/lucha/server.ts";
import { crearCliente, lineaMuneco, numeroDeGolpe, porSegundo, barra } from "../features/lucha/client.ts";
import { BESTIARIO } from "../features/lucha/bestiario.ts";
import { medidor } from "../apps/plaza/objetivo.ts";
import { trayecto, ladeo, NUMERO_MS, NUMERO_SUBE_M } from "../packages/render/src/numeros.ts";

const sign = signer("una-clave-de-prueba-larga");
type Keeper = GuestKeeper & { token: string | null };
const keeper = (): Keeper => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
const M = { id: "m1", especie: "muneco-armadura", x: 10, z: 0, y: 0 }, KEY = "c:m1";

function mundo(criaturas = [M]) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearLucha({ criaturas, semilla: 7 })], log: () => {}, identitySign: sign });
  const hora = { now: 1_000_000 }, numeros: { texto: string; color?: string; grande?: boolean; quieto?: boolean }[] = [], eventos: { event: string; msg: Record<string, unknown> }[] = [];
  const t = inst.join(0), cli = crearCliente((event, msg) => eventos.push({ event, msg }), () => hora.now);
  const s = new ClientSession(t, { features: [cli.part], identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {}, numero: (p) => numeros.push(p), here: () => ({ x: 11, y: 0, z: 0 }) } });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { hora.now += 50; t.flush(); inst.tick(); t.flush(); } };
  const estado = () => { for (const [k, v] of inst.features.allState()) if (k === `lucha:${KEY}`) return v; throw new Error("sin muñeco"); };
  const evs = (ev: string) => eventos.filter((x) => x.event === ev).map((x) => x.msg);
  pump(2); inst.sim.tf.cols.x[s.entity] = fx(11); inst.sim.tf.cols.z[s.entity] = fx(0); pump(12);
  return { inst, s, l: cli.lucha, pump, estado, evs, numeros };
}

test("muñeco: armour is a share off the blow, at least 1 gets through, never more than the blow", () => {
  assert.deepEqual(trasArmadura(5, 0), { dano: 5, absorbe: 0 });
  assert.deepEqual(trasArmadura(5, 40), { dano: 3, absorbe: 2 });
  assert.deepEqual(trasArmadura(3, 40), { dano: 2, absorbe: 1 });
  assert.deepEqual(trasArmadura(1, 90), { dano: 1, absorbe: 0 });
  assert.deepEqual(trasArmadura(110, 40), { dano: 66, absorbe: 44 });
  assert.deepEqual(trasArmadura(4, 500), { dano: 1, absorbe: 3 }, "armour is capped at 90 %");
});

test("muñeco: the sheets are dummies; their value carries entrena and armour, a world may set its own armour", () => {
  assert.deepEqual(lucha.issues, []);
  for (const id of ["muneco-entrenamiento", "muneco-armadura"]) assert.ok(BESTIARIO[id]?.entrenamiento && !BESTIARIO[id]?.conducta, `${id}: a dummy never walks`);
  const v = valorDe(M)!;
  assert.equal(v.entrena, true); assert.equal(v.armadura, 40);
  assert.equal(valorDe({ ...M, armadura: 15 })!.armadura, 15);
  assert.equal(valorDe({ id: "g", especie: "guardian-crisalida", x: 0, z: 0 })!.entrena, undefined, "a creature is not a dummy");
});

test("muñeco: a blow takes armour off, never strikes back, and the count grows in the shared state", () => {
  const W = mundo();
  assert.equal(W.estado().total, 0);
  W.l.golpear(KEY); W.pump(2);
  const g = W.evs("golpe");
  assert.equal(g.length, 1);
  const bruto = Number(g[0].dano) + Number(g[0].absorbe);
  assert.ok(bruto >= DANO_BASE && bruto < DANO_BASE + DANO_VAR, `bruto ${bruto}`);
  assert.deepEqual(trasArmadura(bruto, 40), { dano: Number(g[0].dano), absorbe: Number(g[0].absorbe) });
  assert.equal(W.evs("jugadorHerido").length, 0, "a dummy never strikes back");
  assert.equal(W.estado().coherencia, 200 - Number(g[0].dano));
  assert.equal(W.estado().total, Number(g[0].dano)); assert.equal(W.estado().golpes, 1); assert.equal(W.estado().decimas, 0);
  assert.equal(W.numeros.length, 1, "the page shows the blow as a rising number");
  assert.equal(W.numeros[0].texto, numeroDeGolpe(Number(g[0].dano), Number(g[0].absorbe)));
  assert.equal(W.numeros[0].color, "#ffffff", "my own blow is white");
  W.pump(ENFRIAMIENTO_TICKS); W.l.golpear(KEY); W.pump(2);
  const total = W.evs("golpe").reduce((s, m) => s + Number(m.dano), 0);
  assert.equal(W.estado().total, total); assert.equal(W.estado().golpes, 2);
  assert.ok(Number(W.estado().decimas) >= ENFRIAMIENTO_TICKS / 2, `décimas ${W.estado().decimas}`);
});

test("muñeco: it never dissolves (at 0 it is whole again), and after the calm a new count starts", () => {
  const W = mundo([{ ...M, especie: "muneco-entrenamiento" }]);
  for (let i = 0; i < 70; i++) { W.l.golpear(KEY); W.pump(ENFRIAMIENTO_TICKS); }
  assert.equal(W.evs("disuelta").length, 0);
  assert.ok(W.evs("golpe").some((m) => Number(m.queda) === 0), "some blow took it to 0");
  assert.equal(W.estado().modo, "alerta"); assert.equal(W.estado().solido, true);
  assert.equal(W.estado().golpes, 70);
  const total = Number(W.estado().total);
  assert.equal(total, W.evs("golpe").reduce((s, m) => s + Number(m.dano), 0));
  W.pump(CALMA_ENTRENO_S * HZ + 2);
  assert.equal(W.estado().modo, "quieta"); assert.equal(W.estado().coherencia, 200, "whole again after the calm");
  assert.equal(W.estado().total, total, "the last count stays readable");
  W.l.golpear(KEY); W.pump(2);
  assert.equal(W.estado().golpes, 1, "the next blow starts a new count");
  assert.equal(W.estado().total, Number(W.evs("golpe").at(-1)!.dano));
});

test("muñeco: abilities cost and give Carga as always, take armour off, and are never struck back", () => {
  const W = mundo();
  W.l.habilidad("corte-breve"); W.pump(2);
  const h = W.evs("habilidad");
  assert.equal(h.length, 1);
  const bruto = Number(h[0].dano) + Number(h[0].absorbe);
  assert.ok(bruto === 12 || bruto === 24, `bruto ${bruto}`);
  assert.equal(Number(h[0].absorbe), trasArmadura(bruto, 40).absorbe);
  assert.equal(W.l.carga(), 12, "Carga is generated as against any creature");
  assert.equal(W.evs("jugadorHerido").length, 0);
  assert.equal(W.estado().total, Number(h[0].dano));
  assert.equal(W.numeros.length, 1);
});

test("muñeco: a blow or an ability with no target named goes to the nearest creature, not the first one listed", () => {
  const W = mundo([{ id: "lejos", especie: "muneco-entrenamiento", x: 30, z: 0, y: 0 }, M]);
  W.l.habilidad("corte-breve"); W.pump(2);
  assert.equal(W.evs("aire").length, 0, "not the far one");
  assert.equal(W.evs("habilidad")[0]?.objetivo, KEY);
});

test("muñeco: the plate line, the meter and the number texts", () => {
  assert.equal(barra(150, 200), "▰▰▰▰▰▰▰▰▱▱");
  assert.equal(porSegundo(10, 0), null, "a single blow has no rate");
  assert.equal(porSegundo(30, 60), 5);
  assert.equal(numeroDeGolpe(3, 2, false, "es"), "−3 (2 absorbido)");
  assert.equal(numeroDeGolpe(24, 0, true, "en"), "−24!");
  assert.equal(numeroDeGolpe(24, 0, true, "es"), "¡−24!");
  assert.equal(lineaMuneco({ coherencia: 150, coherenciaMax: 200, armadura: 40, total: 50, decimas: 100 }, "es"), "▰▰▰▰▰▰▰▰▱▱ 150/200 · Σ 50 (5/s)");
  assert.equal(lineaMuneco({ coherencia: 200, coherenciaMax: 200, armadura: 0, total: 0, decimas: 0 }, "en"), "▰▰▰▰▰▰▰▰▰▰ 200/200 · armour 0 %");
  const m = medidor({ armadura: 40, total: 45, golpes: 6, decimas: 30 });
  assert.match(m.armadura, /40 %/); assert.match(m.cuenta, /45/); assert.match(m.cuenta, /15/);
  assert.match(medidor({ armadura: 0, total: 0, golpes: 0, decimas: 0 }).cuenta, /count|cuenta/);
});

test("numeros: a number rises and fades in NUMERO_MS; with «reduce motion» it only fades; a burst spreads sideways", () => {
  assert.deepEqual(trayecto(0), { subida: 0, opacidad: 1 });
  assert.equal(trayecto(NUMERO_MS).subida, NUMERO_SUBE_M); assert.equal(trayecto(NUMERO_MS).opacidad, 0);
  assert.ok(trayecto(NUMERO_MS / 4).opacidad === 1 && trayecto(NUMERO_MS * 0.75).opacidad < 1);
  assert.equal(trayecto(NUMERO_MS / 2, true).subida, 0);
  assert.notEqual(ladeo(0), ladeo(1));
});
