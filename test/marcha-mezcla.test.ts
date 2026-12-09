// The walk is a real walk: the gait is a blend of the stroll, brisk walk, jog and sprint loops by speed,
// on one shared phase, and the house walk is 2 m/s. Pure decisions, no browser: speed → weights and cycle rate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { SPEED, RUN_SPEED } from "../packages/sim/src/index.ts";
import { mezclaMarcha, clipsDeMezcla, ritmoDe, tiempoDeClip, FASE_TALON, ANDAR_RITMO_MAX, BRIOSO_RITMO_MAX, ANDAR_TROTE_MAX, ANDAR_TOPE, CICLOS_MIN } from "../packages/render/src/marcha-mezcla.ts";
import { inclinarMeta, ladearMeta, INCLINAR_MAX_RAD, LADEAR_MAX_RAD, CORRER_PLANTADO, clipPara } from "../packages/render/src/avatares-politica.ts";

const CADERA = 0.907; // the house avatars' hips (m)
const natural = { andar: 0.79, brioso: 1.87, trotar: 2.92, correr: 3.87 }; // hip heights a second the loops are made for (tools/vrma/medir-paso.mjs)
const duracion = { andar: 1.333, brioso: 0.8, trotar: 0.933, correr: 0.667 };
const mezcla = (v: number, h = CADERA) => mezclaMarcha(v, h, natural, duracion);

test("the house walks 2 m/s and runs 6 m/s, and the page's walking pace is the sim's", () => {
  assert.ok(Math.abs(fxToFloat(SPEED) - 2) < 1e-3 && fxToFloat(RUN_SPEED) === 6);
  assert.ok(Math.abs(ANDAR_TOPE * CADERA - fxToFloat(SPEED)) < 0.01, "the top of the walking mix is the sim's walk");
});

test("walking: nearly all walk loops (the stroll, then the brisk walk), cycled within their clamps, a stride's worth of jog at most, no sprint", () => {
  for (const v of [0.4, 0.8, 1.2, 1.6, 2.0]) {
    const m = mezcla(v);
    assert.ok(m.pesos.andar + m.pesos.brioso >= 1 - ANDAR_TROTE_MAX - 1e-9, `v=${v}: walk weight ${m.pesos.andar + m.pesos.brioso}`);
    assert.ok(m.pesos.trotar <= ANDAR_TROTE_MAX + 1e-9 && m.pesos.correr === 0, `v=${v}`);
    assert.ok(m.dominante === "andar" || m.dominante === "brioso", `v=${v}: ${m.dominante}`);
    const ritmo = ritmoDe(m, duracion);
    assert.ok(ritmo <= Math.max(ANDAR_RITMO_MAX, BRIOSO_RITMO_MAX) + 1e-9 && ritmo >= 0.75, `v=${v}: the walk loop plays at ${ritmo}x`);
  }
  assert.ok(Math.abs(mezcla(0.8).pesos.andar - 1) < 1e-9, "a slow walk is the pure stroll loop");
  assert.equal(mezcla(1.6).dominante, "brioso", "the pace people walk at is the brisk walk, not the stroll dragged along");
  assert.equal(mezcla(2).dominante, "brioso", "the house walk, at full stick");
  assert.ok(mezcla(2).pesos.brioso > 0.9, "at the house walk the brisk loop carries (almost) all of it");
});

test("a catalogue without the brisk walk keeps the stroll all the way, as before", () => {
  const sin = { andar: 0.79, trotar: 2.92, correr: 3.87 };
  const m = mezclaMarcha(1.6, CADERA, sin, { andar: 1.333, trotar: 0.933, correr: 0.667 });
  assert.equal(m.pesos.brioso, 0);
  assert.ok(m.pesos.andar > 0.6 && m.dominante === "andar");
});

test("running: the sprint, whole; the speeds in between are a blend that never jumps", () => {
  const c = mezcla(6);
  assert.deepEqual([c.pesos.andar + c.pesos.brioso, c.pesos.trotar, c.pesos.correr].map((x) => Math.round(x * 1e6) / 1e6), [0, 0, 1]);
  assert.equal(c.dominante, "correr");
  assert.equal(mezcla(3).dominante, "trotar");
  let antes = mezcla(0), andarAntes = 1;
  for (let v = 0.01; v <= 7.5; v += 0.01) {
    const m = mezcla(v);
    assert.ok(Math.abs(m.pesos.andar + m.pesos.brioso + m.pesos.trotar + m.pesos.correr - 1) < 1e-9, `weights add up at ${v}`);
    assert.ok(m.pesos.andar <= andarAntes + 1e-9, `the walk share never grows with speed (${v})`);
    assert.ok(Math.abs(m.ciclos - antes.ciclos) < 0.08, `the cycle rate has no jump at ${v}: ${antes.ciclos} → ${m.ciclos}`);
    for (const k of ["andar", "brioso", "trotar", "correr"] as const) assert.ok(Math.abs(m.pesos[k] - antes.pesos[k]) < 0.06, `${k} weight has no pop at ${v}`);
    antes = m; andarAntes = m.pesos.andar;
  }
});

test("a walk and a run are clearly different: stride rate, and the loops drawn", () => {
  const a = mezcla(2), r = mezcla(6);
  assert.ok(r.ciclos > 0.9 * a.ciclos, `a run cycles ${r.ciclos}/s, a walk ${a.ciclos}/s`); // not much slower in steps a second: the stride is what tells them apart
  assert.ok(6 / r.ciclos > 2 * (2 / a.ciclos), "and a run strides more than twice as far as the brisk walk does");
  assert.ok(clipsDeMezcla(a).includes("brioso") && !clipsDeMezcla(a).includes("correr"), "a walk draws the brisk loop and never the sprint");
  assert.deepEqual(clipsDeMezcla(r), ["correr"]);
  assert.deepEqual(clipsDeMezcla(mezcla(0.5)), ["andar"], "a slow walk fetches only the walk loop");
});

test("a start and a stop still take a visible step (never a crawl, never frozen on the spot)", () => {
  assert.ok(mezcla(0).ciclos >= CICLOS_MIN && mezcla(0.05).ciclos >= CICLOS_MIN);
  assert.ok(ritmoDe(mezcla(0.05), duracion) >= 0.8 - 1e-9);
});

test("taller and shorter bodies: the same speed is a smaller or bigger share of their stride", () => {
  assert.ok(mezcla(1.6, 1.2).pesos.trotar <= mezcla(1.6, 0.7).pesos.trotar);
  assert.ok(mezcla(1.6, 0.4).ciclos > mezcla(1.6, 1.8).ciclos, "a small body steps faster at the same speed");
});

test("the loops share one phase: at phase 0 every clip is at its left heel strike, and it wraps", () => {
  for (const k of ["andar", "brioso", "trotar", "correr"] as const) {
    assert.equal(tiempoDeClip(k, 0, duracion[k]), FASE_TALON[k] * duracion[k]);
    assert.ok(Math.abs(tiempoDeClip(k, 1, duracion[k]) - tiempoDeClip(k, 0, duracion[k])) < 1e-9, "a whole cycle is the same pose");
    assert.ok(tiempoDeClip(k, -0.25, duracion[k]) >= 0 && tiempoDeClip(k, 3.7, duracion[k]) < duracion[k]);
  }
});

test("the lean: forward into a start, back into a stop, into a turn; capped, smooth in its input, and none with reduced motion", () => {
  assert.ok(inclinarMeta(20) > 0 && inclinarMeta(-40) < 0 && inclinarMeta(0) === 0);
  assert.equal(inclinarMeta(1000), INCLINAR_MAX_RAD); assert.equal(inclinarMeta(-1000), -INCLINAR_MAX_RAD);
  assert.ok(INCLINAR_MAX_RAD <= 0.1 && LADEAR_MAX_RAD <= 0.1, "a few degrees");
  assert.ok(ladearMeta(3, 6) > 0 && ladearMeta(-3, 6) < 0 && ladearMeta(3, 0) === 0, "into the turn, and none when standing");
  assert.equal(ladearMeta(100, 6), LADEAR_MAX_RAD);
  assert.equal(inclinarMeta(20, true), 0); assert.equal(ladearMeta(3, 6, true), 0);
  assert.equal(inclinarMeta(NaN), 0);
});

test("the name of the gait does not flicker when the speed wobbles around the tie of two loops", () => {
  const nombres = (conHisteresis: boolean) => {
    let previo: "andar" | "brioso" | "trotar" | "correr" | undefined; let cambios = 0;
    for (let i = 0; i < 300; i++) { // 4.9 ± 0.15 m/s (the sprint leads by half the mix near 4.9)
      const v = 4.9 + 0.15 * Math.sin(i * 0.31);
      const d = mezclaMarcha(v, CADERA, natural, duracion, conHisteresis ? previo : undefined).dominante;
      if (previo && d !== previo) cambios++; previo = d;
    }
    return cambios;
  };
  assert.ok(nombres(false) >= 6, `without hysteresis it flips: ${nombres(false)}`);
  assert.ok(nombres(true) <= 2, `with it, it settles: ${nombres(true)}`);
});

test("hysteresis never changes the blend, only the name: the weights are the same with or without a previous gait", () => {
  for (const v of [0.5, 1.6, 3, 4.9, 6]) assert.deepEqual(mezclaMarcha(v, CADERA, natural, duracion, "andar").pesos, mezclaMarcha(v, CADERA, natural, duracion).pesos);
});

test("the sprint is cycled slower than the pace that would plant its foot, never faster: the feet slide a little, the legs do not scurry", () => {
  const h = 0.907, m = mezclaMarcha(6, h, natural, duracion);
  const planta = (6 / h) / CORRER_PLANTADO; // playback rate that plants the foot exactly
  const ritmo = m.ciclos * (duracion.correr || 0.667);
  assert.ok(ritmo > 0.5 * planta && ritmo <= planta, `ritmo ${ritmo} against ${planta} (planted)`);
});

// The run read as «fast little legs»: 3.6 steps a second with a 1.7 m stride at 6 m/s (a person takes about 3 steps a second and a 2 m stride).
// Measured on the real avatar (docs/RUNLOG.md): slower than ~2.8 steps a second keeps the planted foot within 10 cm of sliding; faster slides more.
const duracionReal = { andar: 1.667, brioso: 0.8, trotar: 1.167, correr: 0.833 }; // the loops' real lengths (activos/animaciones/conversion.json)
test("the run at 6 m/s takes 2.6–3.0 steps a second with a stride of 2.0–2.3 m for the house avatar", () => {
  const m = mezclaMarcha(6, CADERA, natural, duracionReal);
  const pasosPorS = 2 * m.ciclos; // a loop is two steps
  assert.ok(pasosPorS >= 2.6 && pasosPorS <= 3.0, `steps a second ${pasosPorS}`);
  assert.ok(6 / pasosPorS >= 2.0 && 6 / pasosPorS <= 2.3, `stride ${6 / pasosPorS} m`);
});

test("the run: shorter legs take more steps a second, longer legs a longer stride", () => {
  const pasosS = (h: number) => 2 * mezclaMarcha(6, h, natural, duracionReal).ciclos; // 0.7 and 0.8 m hips are a full sprint at 6 m/s
  assert.ok(pasosS(0.7) > pasosS(0.8) && pasosS(0.8) > pasosS(0.907), "shorter legs step faster");
  assert.ok(6 / pasosS(0.907) > 6 / pasosS(0.8), "longer legs, longer stride");
});

test("the single-clip run (no blend) cycles at the same pace as the blended one", () => {
  const a = clipPara("correr", 6, CADERA, { andar: 0.797, trotar: 5.184, correr: 7.772 }, () => true, duracionReal)!;
  const m = mezclaMarcha(6, CADERA, natural, duracionReal);
  assert.equal(a.clip, "correr");
  assert.ok(Math.abs(a.ritmo - m.ciclos * duracionReal.correr) < 1e-9, `${a.ritmo} against ${m.ciclos * duracionReal.correr}`);
});
