// impulso-prediccion: the page predicts its own dash. The snapshot carries the push still alive (wire 4), so the owner's prediction restarts
// from the server's exact state and the dash is not corrected every snapshot. Before: ~50 corrections in one dash.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { encodeSnapshot, decodeSnapshot, WIRE_FORMAT } from "../packages/net/src/index.ts";
import { createSim, spawnAvatar, step, ORDER_EMPUJAR, getBody, BTN_RUN } from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";
import { crearImpulso } from "../features/impulso/server.ts";
import { crearImpulsoCliente } from "../features/impulso/client.ts";

const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
function mundo() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearImpulso()], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const t = inst.join(0), c = crearImpulsoCliente();
  const s = new ClientSession(t, { features: [c.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
  const pump = (ticks = 1, mx = 0, mz = 0, botones = 0) => { for (let k = 0; k < ticks; k++) { s.tick(mx, mz, botones); t.flush(); inst.tick(); t.flush(); } };
  pump(4);
  return { inst, s, c: c.impulso, pump };
}

test("wire 4: a snapshot carries the push only while it lives, and says so; without one it is the bytes it was", () => {
  assert.equal(WIRE_FORMAT, 4);
  const s = createSim(2, 3); const e = spawnAvatar(s, 0);
  const sin = encodeSnapshot(s, e, 7, [e]);
  assert.deepEqual([decodeSnapshot(sin)!.self.ix, decodeSnapshot(sin)!.self.iz], [0, 0]);
  step(s, new Int32Array([e, 0, 0, 0]), new Int32Array([e, ORDER_EMPUJAR, fx(8), 0, fx(-3), 0]));
  const con = encodeSnapshot(s, e, 7, [e]);
  assert.equal(con.length, sin.length + 9, "the jump tail's count byte and 8 bytes of push");
  const d = decodeSnapshot(con)!;
  assert.equal(d.self.ix, s.mo.cols.ix[e]); assert.equal(d.self.iz, s.mo.cols.iz[e]);
  assert.notEqual(d.self.ix, 0);
  assert.deepEqual(d.saltos, []);
  for (let i = 0; i < 400; i++) step(s, new Int32Array([e, 0, 0, 0]));
  assert.equal(encodeSnapshot(s, e, 7, [e]).length, sin.length, "once it has died out the snapshot is the short one again");
});

test("a dash is predicted: no correction after the first snapshot that carries it, and the page ends where the server does", () => {
  const w = mundo();
  w.pump(20); const antes = w.s.stats.corrections;
  assert.deepEqual(w.c.impulsar([127, 0]), { ok: true });
  w.pump(90);
  const durante = w.s.stats.corrections - antes;
  assert.ok(durante <= 3, `corrections during and after a dash: ${durante}`);
  const srv = getBody(w.inst.sim, w.s.entity), yo = w.s.selfPosition(1);
  assert.ok(Math.abs(yo.x - srv.x / 65536) < 0.01, `the page ends where the server does: ${yo.x} vs ${srv.x / 65536}`);
});

test("a dash while running is predicted too", () => {
  const w = mundo();
  w.pump(20, 0, -127, BTN_RUN); const antes = w.s.stats.corrections;
  assert.deepEqual(w.c.impulsar([0, -127]), { ok: true });
  w.pump(30, 0, -127, BTN_RUN); w.pump(60);
  assert.ok(w.s.stats.corrections - antes <= 3, `corrections: ${w.s.stats.corrections - antes}`);
});
