// impulso: the dash is the SERVER's. 4.5 m the way you point, once a second, once in the air (landing gives it back); a page
// that asks too soon, with no direction, or twice in the air gets nothing and is told. Headless: an in-memory world, pages pumped by ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { TICK_HZ, BTN_JUMP, getBody, createSim, spawnAvatar, step, ORDER_EMPUJAR } from "../packages/sim/src/index.ts";
import { crearImpulso, ENFRIAMIENTO_TICKS, MOTIVOS } from "../features/impulso/server.ts";
import { crearImpulsoCliente } from "../features/impulso/client.ts";
import { IMPULSO_M } from "../features/impulso/feature.ts";
import { crearRumbo } from "../apps/plaza/impulso-rumbo.ts";

const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

function mundo(n = 2) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearImpulso()], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearImpulsoCliente();
    const rechazos: string[] = [], vistos: number[][] = [];
    const s = new ClientSession(t, { features: [c.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
    s.features.tap((f, e, m) => { if (f === "impulso" && e === "rechazado") rechazos.push(String(m.motivo)); });
    c.impulso.alImpulsar((q, dx, dz, aire) => vistos.push([q, dx, dz, aire ? 1 : 0]));
    return { t, s, c: c.impulso, rechazos, vistos };
  });
  const pump = (ticks = 1, botones = 0) => { for (let k = 0; k < ticks; k++) { for (const g of gente) { g.s.tick(0, 0, botones); g.t.flush(); } inst.tick(); for (const g of gente) g.t.flush(); } };
  pump(4);
  return { inst, gente, pump, x: (i: number) => fxToFloat(getBody(inst.sim, gente[i].s.entity).x), z: (i: number) => fxToFloat(getBody(inst.sim, gente[i].s.entity).z), y: (i: number) => fxToFloat(getBody(inst.sim, gente[i].s.entity).y) };
}

test("impulso: on the ground it carries about 4.5 m the way you point, and those near see it", () => {
  const w = mundo(); const [a, b] = w.gente;
  w.pump(15); // the server learns who is near whom every half second
  const x0 = w.x(0), z0 = w.z(0);
  assert.deepEqual(a.c.impulsar([127, 0]), { ok: true });
  w.pump(30);
  const d = w.x(0) - x0;
  assert.ok(d > IMPULSO_M - 0.4 && d < IMPULSO_M + 0.4, `distance ${d}`);
  assert.ok(Math.abs(w.z(0) - z0) < 0.05);
  assert.deepEqual(a.vistos, [[a.s.entity, 127, 0, 0]], "you hear your own dash");
  assert.equal(Math.abs(w.x(1) - w.x(0)) > 40, true, "the spawn spots are far apart");
  assert.deepEqual(b.vistos, [], "someone beyond 40 m does not");
  assert.deepEqual(a.rechazos, []);
});

test("impulso: the direction is normalised, not trusted: a long vector goes the same 4.5 m; no direction is refused", () => {
  const w = mundo(1); const [a] = w.gente;
  const z0 = w.z(0);
  a.s.features.send("impulso", "impulso", { dx: 0, dz: -127 }); w.pump(30);
  assert.ok(Math.abs(z0 - w.z(0) - IMPULSO_M) < 0.4, `z moved ${z0 - w.z(0)}`);
  w.pump(25);
  a.s.features.send("impulso", "impulso", { dx: 0, dz: 0 }); w.pump(2);
  assert.deepEqual(a.rechazos, [MOTIVOS.sin]);
  assert.equal(a.c.impulsar(null).ok, false, "the page does not even send it");
});

test("impulso: one a second: too soon is refused and told, a second later it works", () => {
  const w = mundo(1); const [a] = w.gente;
  a.s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w.pump(5);
  a.s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w.pump(2);
  assert.deepEqual(a.rechazos, [MOTIVOS.recarga]);
  w.pump(ENFRIAMIENTO_TICKS);
  const x1 = w.x(0);
  a.s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w.pump(30);
  assert.deepEqual(a.rechazos, [MOTIVOS.recarga], "no new refusal");
  assert.ok(w.x(0) - x1 > IMPULSO_M - 0.4);
});

test("impulso: once in the air (the second one is refused until you land); a ground dash does not spend the air one", () => {
  const w = mundo(1); const [a] = w.gente;
  const dash = (dx: number, dz: number) => { a.s.features.send("impulso", "impulso", { dx, dz }); w.pump(1); };
  dash(127, 0); w.pump(ENFRIAMIENTO_TICKS);                                     // on the ground: spends nothing in the air
  w.pump(1, BTN_JUMP); w.pump(1);                                               // up
  assert.ok(w.y(0) > 0.1, "in the air");
  dash(0, 127); assert.deepEqual(a.rechazos, [], "the air dash works");
  w.pump(6); w.pump(1, BTN_JUMP);                                               // the jump in the air keeps the body up past the cooldown
  w.pump(ENFRIAMIENTO_TICKS - 8);
  assert.ok(w.y(0) > 0.05, "still in the air after the cooldown");
  dash(0, 127); assert.deepEqual(a.rechazos, [MOTIVOS.aire], "the air one is spent");
  w.pump(60); assert.equal(w.y(0), 0, "landed");
  w.pump(ENFRIAMIENTO_TICKS);
  dash(0, 127); assert.deepEqual(a.rechazos, [MOTIVOS.aire], "landing gave it back: no new refusal");
});

test("impulso: the push is an order of the simulation, so a replay is the same (determinism)", () => {
  const run = () => { const s = createSim(8, 7); const e = spawnAvatar(s, 0); const x0 = getBody(s, e).x; const o = new Int32Array([e, ORDER_EMPUJAR, fx(11.25), 0, 0, 0]); step(s, new Int32Array([e, 0, 0, 0]), o); for (let i = 0; i < 40; i++) step(s, new Int32Array([e, 0, 0, 0])); return getBody(s, e).x - x0; };
  assert.equal(run(), run());
  assert.ok(fxToFloat(run()) > 4 && fxToFloat(run()) < 5);
});

test("impulso (page): the direction is the last push of the stick, or the camera's front before any", () => {
  const r = crearRumbo();
  assert.deepEqual(r.dar(0), [0, -127]);
  r.ejes(0, 0); assert.deepEqual(r.dar(0), [0, -127], "no push: no change");
  r.ejes(100, 20); r.ejes(0, 0); assert.deepEqual(r.dar(1.2), [100, 20], "the last push stays, whatever the camera does");
});
