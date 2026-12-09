// pies-cuestas (QA 7-12): on a slope or a ramp the avatar's feet must not go under the surface. The real simulation walks the QA Range's
// collision mesh, the real `createAvatares` dresses a real VRM with the real clips, and every sole point is compared with the surface under
// that very point (tools/medir-pies-cuestas.ts). Before the per-foot slope clearance a 25° ramp sank a foot 16 cm, a 45° one 46 cm; after it the
// worst case left was 5.7 cm (Nomad, 45° up) and 6.9 cm (Polybot): the ankle was capped at 40 cm and a knee already at its limit could not bring
// the ankle up, so the body now rises by what the legs cannot (MOV2). Target: every ramp, up and down, walking and running, at most 2 cm under.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearBanco, type Resultado } from "../tools/medir-pies-cuestas.ts";

const peor = (r: Resultado): number => Math.min(r.izq.peor_cm, r.der.peor_cm);

for (const avatar of ["nomad", "polybot"]) {
  test(`${avatar}: walking and running up and down the 15°, 25°, 35° and 45° ramps keeps both soles within 2 cm of the surface`, async () => {
    const banco = await crearBanco(avatar);
    assert.match(banco.cabecera, /dressed true, errors 0/, "the avatar must be dressed with its clips for the measure to mean anything");
    const rampas = banco.escenarios.filter((x) => x.id.startsWith("rampa"));
    assert.equal(rampas.length, 16, "4 angles × up/down × walk/run");
    for (const e of rampas) {
      const r = await banco.correr(e);
      assert.ok(r.frames > 40, `${e.id}: measured ${r.frames} frames`);
      assert.ok(peor(r) >= -2, `${e.id}: a foot went ${-peor(r)} cm under the ramp (left ${r.izq.peor_cm}, right ${r.der.peor_cm}; allowed 2)`);
    }
  });
}

test("Nomad: flat ground and stairs are left as they were (no foot under, no lifted foot above the walking bounce)", async () => {
  const banco = await crearBanco("nomad");
  const llano = await banco.correr(banco.escenarios.find((x) => x.id === "llano-andar")!);
  assert.ok(peor(llano) >= -2, `flat walk: ${peor(llano)} cm`);
  assert.ok(llano.pieMasBajo_p95_cm! <= 6, `flat walk: the lowest foot is up to ${llano.pieMasBajo_p95_cm} cm over the floor (it was 4.6)`);
  const escalera = await banco.correr(banco.escenarios.find((x) => x.id === "escalera25-andar-sube")!);
  assert.ok(peor(escalera) >= -2.5, `25 cm stairs up: ${peor(escalera)} cm`);
});
