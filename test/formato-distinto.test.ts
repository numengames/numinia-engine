// J2b: a server that speaks another wire format than the page. The page must not join a world it cannot read: it says so
// («the world was updated: reload the page») and the session stays out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeWelcome, encodeSnapshot, loopbackPair, MSG, WIRE_FORMAT } from "../packages/net/src/index.ts";
import { createSim, spawnAvatar } from "../packages/sim/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { formatoDistinto } from "../packages/client/src/formato-distinto.ts";

const REF = { seed: 5, ticks: 6, n: 7, hash: 8 };
const bienvenida = (format: number | undefined) => encodeWelcome({ entity: 1, tick: 2, x: 3, z: 4, ref: REF, ...(format === undefined ? {} : { format }) });

test("J2b formatoDistinto: same number → null; otherwise who is ahead", () => {
  assert.equal(formatoDistinto(WIRE_FORMAT), null);
  assert.deepEqual(formatoDistinto(WIRE_FORMAT + 1), { servidor: WIRE_FORMAT + 1, pagina: WIRE_FORMAT, adelantado: "servidor" });
  assert.deepEqual(formatoDistinto(1), { servidor: 1, pagina: WIRE_FORMAT, adelantado: "pagina" });
  assert.deepEqual(formatoDistinto(0), { servidor: 0, pagina: WIRE_FORMAT, adelantado: "pagina" }, "a server from before J2 sends no number: 0");
  assert.equal(formatoDistinto(3, 3), null);
});


test("J2b a server of format 1: the session raises the notice once, never joins, sends nothing and reads nothing more", () => {
  const [server, client] = loopbackPair();
  const sent: Uint8Array[] = [];
  server.onMessage((b) => sent.push(b));
  const s = new ClientSession(client);
  const avisos: Array<{ servidor: number; pagina: number }> = [];
  s.onFormatoDistinto = (f) => avisos.push({ servidor: f.servidor, pagina: f.pagina });
  server.send(bienvenida(1), true); client.flush();
  assert.deepEqual(avisos, [{ servidor: 1, pagina: WIRE_FORMAT }]);
  assert.equal(s.formatoDistinto?.adelantado, "pagina");
  assert.equal(s.entity, -1, "not joined");
  s.tick(127, 0); s.ping(); // a page that is not joined sends no input
  server.flush();
  assert.ok(!sent.some((b) => b[0] === MSG.INPUT), "no INPUT on the wire");
  // a snapshot of the server's own format is ignored: the session is out
  const sim = createSim(2, 1); spawnAvatar(sim, 0);
  server.send(encodeSnapshot(sim, 0, 1, [0]), false); client.flush();
  assert.equal(s.stats.snapshots, 0);
  assert.equal(avisos.length, 1);
});

test("J2b a server from before J2 (no number on the wire) and a newer one raise the notice too; a server in our format does not", () => {
  const casos: Array<[string, Uint8Array, boolean]> = [
    ["before J2", bienvenida(0), true],
    ["newer", bienvenida(WIRE_FORMAT + 1), true],
    ["same", bienvenida(WIRE_FORMAT), false],
    ["default (the server's own constant)", bienvenida(undefined), false],
  ];
  for (const [nombre, bytes, avisa] of casos) {
    const [server, client] = loopbackPair();
    const s = new ClientSession(client);
    let n = 0; s.onFormatoDistinto = () => n++;
    server.send(bytes, true); client.flush();
    assert.equal(n, avisa ? 1 : 0, nombre);
    assert.equal(s.formatoDistinto !== null, avisa, nombre);
    assert.equal(s.entity >= 0, !avisa, nombre);
  }
  // a notice that was set after the welcome arrived is still readable from the session (the page checks it when it mounts)
  const [server, client] = loopbackPair();
  const s = new ClientSession(client);
  server.send(bienvenida(1), true); client.flush();
  assert.equal(s.formatoDistinto?.servidor, 1);
});

test("J2b a real server and a real page of the same format join as before", () => {
  const inst = new Instance({ seed: 5, capacity: 4, k: 4, snapshotEvery: 2 });
  const [server, client] = loopbackPair();
  inst.connect(server);
  const s = new ClientSession(client);
  let n = 0; s.onFormatoDistinto = () => n++;
  client.flush(); inst.tick(); client.flush();
  assert.equal(n, 0); assert.equal(s.formatoDistinto, null); assert.ok(s.entity >= 0);
});
