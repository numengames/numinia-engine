// mano-pose: the relaxed hand, the grip, and the weights that blend them with the clip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AGARRE, BRAZO_REPOSO_MAX_RAD, DEDOS, HUESOS_DEDO, PUNO_GRADOS, RELAJADA, acercarPeso, brazoReposoRad, curvaMediaGrados, curvaRad, pesoManoMeta } from "../packages/render/src/mano-pose.ts";

test("the relaxed hand is not a fist: gently curled, far from the grip, thumb nearly straight", () => {
  assert.ok(curvaMediaGrados(0) < PUNO_GRADOS * 0.5, `relaxed hand bends ${curvaMediaGrados(0)}° per finger`);
  assert.ok(curvaMediaGrados(1) > PUNO_GRADOS, `the grip bends ${curvaMediaGrados(1)}° per finger`);
  for (const d of DEDOS) for (const j of [0, 1, 2] as const) {
    assert.ok(RELAJADA[d][j] > 0, `${d}[${j}] has some curl (a flat hand is as odd as a fist)`);
    assert.ok(RELAJADA[d][j] < 45, `${d}[${j}] relaxed curl ${RELAJADA[d][j]}°`);
    assert.ok(AGARRE[d][j] > RELAJADA[d][j], `${d}[${j}] grips tighter than it rests`);
  }
  for (const j of [0, 1, 2] as const) assert.ok(RELAJADA.thumb[j] <= 14, "the thumb rests nearly straight");
});

test("the fingers differ: more curl towards the little finger, and the two hands are not twins", () => {
  const dedos = ["index", "middle", "ring", "little"] as const;
  for (let k = 1; k < dedos.length; k++) {
    const suma = (d: (typeof dedos)[number]) => RELAJADA[d][0] + RELAJADA[d][1] + RELAJADA[d][2];
    assert.ok(suma(dedos[k]) > suma(dedos[k - 1]), `${dedos[k]} curls more than ${dedos[k - 1]}`);
  }
  assert.notEqual(curvaRad("index", 0, 0, true), curvaRad("index", 0, 0, false));
  // and the right hand's variation stays small
  for (const d of DEDOS) assert.ok(Math.abs(curvaRad(d, 1, 0, true) - curvaRad(d, 1, 0, false)) < (5 * Math.PI) / 180);
});

test("the grip blends smoothly and is clamped", () => {
  const a = curvaRad("middle", 1, 0, false), b = curvaRad("middle", 1, 0.5, false), c = curvaRad("middle", 1, 1, false);
  assert.ok(a < b && b < c);
  assert.equal(curvaRad("middle", 1, 5, false), c);
  assert.equal(curvaRad("middle", 1, -2, false), a);
});

test("a clip that grips, strikes or points keeps its hands, as does a missing clip; anything else wears the relaxed hand", () => {
  for (const c of ["quieto", "andar", "trotar", "correr", "saltar", "saludar", "bailar", "sentado", "agachado", "hablar"]) assert.equal(pesoManoMeta(c), 1, c);
  for (const c of ["espada-guardia", "jab", "hechizo-sostener", "antorcha", "pistola-guardia", "usar", "coger", "senalar"]) assert.equal(pesoManoMeta(c), 0, c);
  assert.equal(pesoManoMeta(undefined), 0, "no clip yet: the rig's own rest pose");
});

test("the weight eases to its goal in about a third of a second and never overshoots", () => {
  let w = 0;
  for (let i = 0; i < 20; i++) { w = acercarPeso(w, 1, 1 / 60); assert.ok(w >= 0 && w <= 1); }
  assert.ok(w > 0.5 && w < 1, `after a third of a second the weight is ${w}`);
  for (let i = 0; i < 120; i++) w = acercarPeso(w, 1, 1 / 60);
  assert.equal(w, 1, "it lands exactly");
  assert.equal(acercarPeso(0.4, 0.4, 0.016), 0.4);
  assert.equal(acercarPeso(1, 0, 0), 1, "no time, no change");
});

test("every finger names three bones, none repeated", () => {
  const nombres = DEDOS.flatMap((d) => [...HUESOS_DEDO[d]]);
  assert.equal(new Set(nombres).size, 15);
});

// Lane G (2026-12-05): the clips turn an arm down from a T-pose, but the Polybot's normalized rig is not one: its forearm rests 38° below
// the horizontal (offset −0.094, −0.073 from the upper arm), so every clip over-turned the arm and it hung 25° across its body (hands at the
// midline standing still, forearms crossed over the belly while walking). The other three rest within 5° of horizontal.
test("an arm whose rest pose already hangs is lifted back by that much, so the clip's turn lands where it was drawn", () => {
  const grados = (r: number) => (r * 180) / Math.PI;
  assert.ok(Math.abs(grados(brazoReposoRad(0.094, -0.073)) - 37.8) < 0.5, "Polybot: lifted by its 38°");
  assert.equal(brazoReposoRad(0.307, 0.023), 0, "Nomad rests a hair above horizontal: untouched");
  assert.equal(brazoReposoRad(0.292, 0), 0, "Astrodisco: untouched");
  assert.equal(brazoReposoRad(0.274, 0), 0, "Skelly: untouched");
  assert.equal(brazoReposoRad(0.3, -0.03), 0, "a 6° droop is inside the dead band");
  assert.equal(brazoReposoRad(0.0, -0.3), BRAZO_REPOSO_MAX_RAD, "capped");
  assert.equal(brazoReposoRad(0, 0), 0, "no offset, nothing to measure");
});
