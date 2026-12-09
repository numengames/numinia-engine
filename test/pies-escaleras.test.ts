// MOV1: on the QA range's stairs a foot is put on the tread. The simulation lifts a body onto a step as soon as its 0.35 m footprint touches it, so the drawn
// body was up to a footprint early (going up) or late (going down) and both feet hung over the floor; now the body is drawn where its centre stands, the foot
// that reaches up goes onto the tread, and a planted foot is brought down onto a lower tread. Real simulation, real clips, every sole point against the surface
// under it (tools/medir-pies-cuestas.ts). Before: the lower foot was over 3 cm above the tread in 38-97 % of the frames walking (median 2.5-9.6 cm).
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearBanco, type Resultado } from "../tools/medir-pies-cuestas.ts";
import { metaPie, caidaDelCuerpo, seguirCaida, CAIDA_MAX_M, PIE_BAJAR_MAX_M, PIE_MAX_M } from "../packages/render/src/avatares-politica.ts";

test("metaPie: up out of a surface, down onto a lower tread only while the clip has the foot planted", () => {
  assert.equal(metaPie(0.1, 0, 0), 0.1, "under the surface: up by the depth");
  assert.equal(metaPie(0.9, 0, 0), PIE_MAX_M, "never more than the cap");
  assert.equal(metaPie(0, 0.01, 0), 0, "the walking bounce is left alone");
  assert.ok(Math.abs(metaPie(0, 0.18, 0) + 0.16) < 1e-9, "planted 18 cm over a tread: down by the part over the bounce");
  assert.equal(metaPie(0, 0.9, 0), -PIE_BAJAR_MAX_M, "never lowered more than the cap");
  assert.equal(metaPie(0, 0.3, 0.1), 0, "a foot the clip holds in the air (a swing, a run's flight) is not pulled down");
  const medio = metaPie(0, 0.18, 0.04);
  assert.ok(medio < 0 && medio > metaPie(0, 0.18, 0), `fades between planted and swinging: ${medio}`);
});

test("caidaDelCuerpo / seguirCaida: the body is drawn where its centre stands; down at once, back up smoothly", () => {
  assert.equal(caidaDelCuerpo(0.25, 0), CAIDA_MAX_M > 0.25 ? 0.25 : CAIDA_MAX_M, "the simulation is a step up: drawn down to the floor under the centre (at most the cap)");
  assert.equal(caidaDelCuerpo(0.25, 0.25), 0, "centre on the same height: not moved");
  assert.equal(caidaDelCuerpo(0.1, 0.2), 0, "never raised above the simulation");
  assert.equal(caidaDelCuerpo(1, NaN), 0, "no floor known: not moved");
  assert.equal(seguirCaida(0, 0.1, 0.016), 0.1, "stays down where the simulation lifted it, in the same frame");
  const sube = seguirCaida(0.1, 0, 0.016);
  assert.ok(sube > 0 && sube < 0.1, `rises through the step, not in one frame: ${sube}`);
  let c = 0.1; for (let i = 0; i < 30; i++) c = seguirCaida(c, 0, 0.016);
  assert.equal(c, 0, "ends exactly on the simulation's height");
});

const peor = (r: Resultado): number => Math.min(r.izq.peor_cm, r.der.peor_cm);

test("Nomad on the QA range stairs, walking up and down: the feet are on the treads (not hanging, not through them)", async () => {
  const banco = await crearBanco("nomad");
  assert.match(banco.cabecera, /dressed true, errors 0/);
  // [riser cm, share of frames over 3 cm allowed, median cm allowed]: measured 14/8, 19/11, 40/45, 40/46 % and 2-2.8 cm (before 53/38, 73/71, 92/97, 88/97 % and 2.5-9.6 cm)
  const limites: [number, number, number][] = [[10, 25, 3], [18, 30, 3], [25, 60, 3.5], [35, 60, 3.5]];
  for (const [alto, flota, mediana] of limites) {
    for (const via of ["sube", "baja"]) {
      const e = banco.escenarios.find((x) => x.id === `escalera${alto}-andar-${via}`)!;
      const r = await banco.correr(e);
      assert.ok(r.frames > 100, `${e.id}: measured ${r.frames} frames`);
      assert.ok(r.flota_gt3cm_pct <= flota, `${e.id}: neither foot on the tread in ${r.flota_gt3cm_pct} % of the frames (allowed ${flota})`);
      assert.ok(r.pieMasBajo_mediana_cm! <= mediana, `${e.id}: the lower foot is ${r.pieMasBajo_mediana_cm} cm over the tread (allowed ${mediana})`);
      assert.ok(peor(r) >= -10, `${e.id}: a foot went ${-peor(r)} cm into the stair`);
      assert.ok(r.izq.hundido_gt2cm_pct <= 5 && r.der.hundido_gt2cm_pct <= 8, `${e.id}: feet more than 2 cm in the stair in ${r.izq.hundido_gt2cm_pct}/${r.der.hundido_gt2cm_pct} % of the frames`);
    }
  }
});

// MOV1B: running. A run's flight phase (both feet off the ground, a few frames per stride) is the clip's, not the engine's: it cannot be closed without scaling
// the playback, so what is judged is the support phase (a foot in stance: its ankle moves less than a quarter of the body's speed) and the soles through steps.
// Measured with 13 start offsets (0-1.2 m) pooled: support median 2.0-2.2 cm on the four stairs up and down (before 2.1-2.9), worst sole through a step 0.2 cm
// (before 14-29 cm, in 0-4 frames of the run), share of the support frames over 3 cm 4-32 % up and 3-18 % down (before 19-46 % and 17-41 %).
test("Nomad on the QA range stairs, running up and down: the foot that carries the body is on the tread, no sole goes through a step", async () => {
  const banco = await crearBanco("nomad");
  for (const alto of [10, 18, 25, 35]) {
    for (const via of ["sube", "baja"]) {
      const e = banco.escenarios.find((x) => x.id === `escalera${alto}-correr-${via}`)!;
      const r = await banco.correr(e, undefined, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2]);
      assert.ok(r.apoyo_frames! > 15, `${e.id}: only ${r.apoyo_frames} support frames`);
      assert.ok(r.apoyo_mediana_cm! <= 3, `${e.id}: the supporting foot is ${r.apoyo_mediana_cm} cm over the tread (allowed 3)`);
      assert.ok(peor(r) >= -3, `${e.id}: a sole went ${-peor(r)} cm into a step`);
      assert.ok(r.izq.hundido_gt2cm_pct <= 1 && r.der.hundido_gt2cm_pct <= 1, `${e.id}: soles more than 2 cm in a step in ${r.izq.hundido_gt2cm_pct}/${r.der.hundido_gt2cm_pct} % of the frames`);
    }
  }
});

// MOV3: the Polybot has the shortest legs. Running on the 35 cm stairs its reaching foot is lowered onto the lower tread and then lifted off the step's edge by 17 cm,
// but its knee stops at the limit after 15 cm: the sole stayed 1.8 cm in the edge (8 cm on the run down before the per-foot slope work). What the knee cannot bring
// up the body now does. Measured on the whole course (13 offsets pooled): worst sole −0.5 cm (before −1.8); the other three avatars are unchanged to the tenth of a cm.
test("Polybot on the QA range stairs, running up and down: no sole goes more than 1 cm into a step", async () => {
  const banco = await crearBanco("polybot");
  assert.match(banco.cabecera, /dressed true, errors 0/);
  for (const alto of [10, 18, 25, 35]) {
    for (const via of ["sube", "baja"]) {
      const e = banco.escenarios.find((x) => x.id === `escalera${alto}-correr-${via}`)!;
      const r = await banco.correr(e, undefined, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2]);
      assert.ok(r.frames > 100, `${e.id}: measured ${r.frames} frames`);
      assert.ok(peor(r) >= -1, `${e.id}: a sole went ${-peor(r)} cm into a step (allowed 1)`);
    }
  }
});