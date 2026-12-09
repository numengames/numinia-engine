// J1b: names, bubbles and gesture labels sit on the head of the VRM each avatar wears, not on one fixed height.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearAlturaDePlaca, CAPSULA_MEDIA_ALTURA_M } from "../packages/render/src/cabeza-placa.ts";

type P = { y: number };
const avatar = (y: number) => ({ position: { y } });

test("J1b a capsule keeps the capsule's top; a VRM gives its own head top, whatever its height (a small and a tall model)", () => {
  const cabezas = new Map<number | "yo", number>([[1, 1.45], [2, 2.2], ["yo", 1.7]]); // three models of three heights (m over the ground)
  const llamadas: Array<number | "yo"> = [];
  const alto = crearAlturaDePlaca<P>((c, out) => { llamadas.push(c); const y = cabezas.get(c); if (y === undefined) return null; out.y = y; return out; }, { y: 0 });
  assert.equal(alto(1, avatar(0.85)), 1.45);
  assert.equal(alto(2, avatar(0.85)), 2.2);
  assert.equal(alto("self", avatar(0.85)), 1.7, "yourself is asked as «yo» (avatares.ts' own key)");
  assert.deepEqual(llamadas, [1, 2, "yo"]);
  // someone who wears a capsule (no VRM yet, far away, or the model failed): the capsule's top, as before J1b
  assert.equal(alto(9, avatar(3)), 3 + CAPSULA_MEDIA_ALTURA_M);
  assert.equal(CAPSULA_MEDIA_ALTURA_M, 0.85);
});

test("J1b the same scratch point is reused: no allocation per call, and each answer is read before the next call", () => {
  const scratch: P = { y: 0 };
  const vistos = new Set<P>();
  const alto = crearAlturaDePlaca<P>((c, out) => { vistos.add(out); out.y = Number(c) * 0.5; return out; }, scratch);
  const ys = [alto(1, avatar(0)), alto(2, avatar(0)), alto(4, avatar(0))];
  assert.deepEqual(ys, [0.5, 1, 2], "numbers, not the shared point: the second call does not change the first answer");
  assert.equal(vistos.size, 1);
  assert.ok(vistos.has(scratch));
});

test("J1b the head follows the avatar: a head that bobs or rises moves the plate, one that is gone falls back to the capsule", () => {
  let y: number | null = 1.6;
  const alto = crearAlturaDePlaca<P>((_c, out) => (y === null ? null : ((out.y = y), out)), { y: 0 });
  assert.equal(alto(5, avatar(1)), 1.6);
  y = 1.63; assert.equal(alto(5, avatar(1)), 1.63);
  y = null; assert.equal(alto(5, avatar(1)), 1.85);
});
