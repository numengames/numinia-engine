// pies-cuestas (QA 7-12): on a slope or a ramp the avatar's feet must not go under the surface. The real simulation walks the QA Range's
// collision mesh, the real `createAvatares` dresses a real VRM with the real clips, and every sole point is compared with the surface under
// that very point (tools/medir-pies-cuestas.ts). Before the per-foot slope clearance a 25° ramp sank a foot 16 cm, a 45° one 46 cm.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearBanco, type Resultado } from "../tools/medir-pies-cuestas.ts";

const peor = (r: Resultado): number => Math.min(r.izq.peor_cm, r.der.peor_cm);

test("Nomad: walking and running up and down 25°, 35° and 45° ramps keeps both soles out of the surface", async () => {
  const banco = await crearBanco("nomad");
  assert.match(banco.cabecera, /dressed true, errors 0/, "the avatar must be dressed with its clips for the measure to mean anything");
  const limite: Record<string, number> = { "rampa25-andar-sube": -2.5, "rampa25-correr-sube": -2.5, "rampa35-andar-baja": -2.5, "rampa45-andar-sube": -7, "rampa45-andar-baja": -7 };
  for (const e of banco.escenarios.filter((x) => x.id in limite)) {
    const r = await banco.correr(e);
    assert.ok(r.frames > 40, `${e.id}: measured ${r.frames} frames`);
    assert.ok(peor(r) >= limite[e.id], `${e.id}: a foot went ${-peor(r)} cm under the ramp (left ${r.izq.peor_cm}, right ${r.der.peor_cm}; allowed ${-limite[e.id]})`);
  }
});

test("Nomad: flat ground and stairs are left as they were (no foot under, no lifted foot above the walking bounce)", async () => {
  const banco = await crearBanco("nomad");
  const llano = await banco.correr(banco.escenarios.find((x) => x.id === "llano-andar")!);
  assert.ok(peor(llano) >= -2, `flat walk: ${peor(llano)} cm`);
  assert.ok(llano.pieMasBajo_p95_cm! <= 6, `flat walk: the lowest foot is up to ${llano.pieMasBajo_p95_cm} cm over the floor (it was 4.6)`);
  const escalera = await banco.correr(banco.escenarios.find((x) => x.id === "escalera25-andar-sube")!);
  assert.ok(peor(escalera) >= -2.5, `25 cm stairs up: ${peor(escalera)} cm`);
});

test("Polybot (the shortest legs of the catalogue): a 35° ramp, walking down, keeps the soles out of the surface", async () => {
  const banco = await crearBanco("polybot");
  const r = await banco.correr(banco.escenarios.find((x) => x.id === "rampa35-andar-baja")!);
  assert.ok(peor(r) >= -3, `a foot went ${-peor(r)} cm under the ramp (left ${r.izq.peor_cm}, right ${r.der.peor_cm})`);
});
