import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANIMAR_HASTA_M, BOCA_SILENCIO_RMS, CUPO_VRM, PARADA_S, QUIETO_MS, nuevoVuelo, ritmoVoltereta, seguirVuelo, TRIANGULOS_MAX, clipPara, cupoVRM, decaerBoca, elegirAvatar, elegirCercanos, estadoPor, girarHacia, nivelBoca, nuevaMarcha, seguir,
} from "../packages/render/src/avatares-politica.ts";
import { TRIANGULOS_MAX_VRM } from "../packages/server/src/vrm.ts";

// J1: the plaza's avatar decisions (pure). The house library is checked by test/avatares-biblioteca.test.ts.

test("J1 policy: VRM cap per device class (12 phone, 25 headset, 60 desktop) and the 10,000-triangle limit agree", () => {
  assert.equal(cupoVRM({ mobile: true, xr: false }), 12);
  assert.equal(cupoVRM({ mobile: false, xr: true }), 25);
  assert.equal(cupoVRM({ mobile: true, xr: true }), 25);
  assert.equal(cupoVRM({ mobile: false, xr: false }), 60);
  assert.deepEqual(CUPO_VRM, { escritorio: 60, visor: 25, movil: 12 });
  assert.equal(TRIANGULOS_MAX, TRIANGULOS_MAX_VRM, "page and server refuse at the same number");
  assert.equal(ANIMAR_HASTA_M, 40);
});

test("policy: a player who has not chosen wears the house default, the first of the catalogue (11-11: the Nomad)", () => {
  for (const id of [-4, 0, 1, 2, 7, 49]) assert.equal(elegirAvatar(id, 3), 0);
  assert.equal(elegirAvatar(7, 0), -1);
});

test("J1 policy: state by horizontal speed and height (idle < 0.3 m/s, run > 5 m/s, in the air > 0.15 m)", () => {
  assert.equal(estadoPor(0, 0), "quieto");
  assert.equal(estadoPor(0.29, 0), "quieto");
  assert.equal(estadoPor(0.3, 0), "andar");
  assert.equal(estadoPor(4, 0), "andar"); // the sim's walking speed today
  assert.equal(estadoPor(5.01, 0), "correr");
  assert.equal(estadoPor(0, 0.5), "saltar");
});

test("J1 policy: walking picks the stride that fits the avatar; missing clips fall back; rate stays in 0.5..2", () => {
  const natural = { andar: 0.797, trotar: 5.184, correr: 7.772 };
  const todo = () => true;
  // a tall avatar (hips 0.89 m) at 1 m/s walks; a short one (hips 0.41 m) at 4 m/s jogs
  assert.equal(clipPara("andar", 1, 0.89, natural, todo)?.clip, "andar");
  assert.equal(clipPara("andar", 4, 0.41, natural, todo)?.clip, "trotar");
  assert.equal(clipPara("andar", 4, 0.89, natural, todo)?.clip, "trotar");
  const r = clipPara("andar", 4, 0.89, natural, todo)!;
  assert.ok(Math.abs(r.ritmo - 4 / (5.184 * 0.89)) < 1e-9);
  assert.equal(clipPara("andar", 40, 0.41, natural, todo)!.ritmo, 2);
  assert.equal(clipPara("quieto", 0, 0.89, natural, todo)?.ritmo, 1);
  // only idle loaded so far: idle plays (the caller keeps the old clip until the wanted one loads)
  assert.equal(clipPara("andar", 4, 0.89, natural, (c) => c === "quieto")?.clip, "quieto");
  assert.equal(clipPara("correr", 6, 0.89, natural, (c) => c !== "correr")?.clip, "trotar");
  assert.equal(clipPara("andar", 1, 0.89, natural, () => false), null);
});

test("J1 policy: the nearest wear a VRM, within the cap, and whoever has one keeps it against a near tie", () => {
  const yo = { x: 0, z: 0 };
  const otros = Array.from({ length: 30 }, (_, i) => ({ id: i, x: i + 1, z: 0 })); // id i at i+1 m
  const s = elegirCercanos(yo, otros, 12, new Set());
  assert.equal(s.size, 11, "12 minus yourself");
  assert.ok([...s].every((id) => id < 11));
  // id 20 (21 m) already has one: someone at 19.5 m does not take it (margin 3 m); someone at 15 m does
  const pocos = [{ id: 20, x: 21, z: 0 }, { id: 21, x: 19.5, z: 0 }];
  assert.deepEqual([...elegirCercanos(yo, pocos, 2, new Set([20]))], [20]);
  assert.deepEqual([...elegirCercanos(yo, [{ id: 20, x: 21, z: 0 }, { id: 22, x: 15, z: 0 }], 2, new Set([20]))], [22]);
  assert.equal(elegirCercanos(null, otros, 5, new Set()).size, 5, "no self yet: all five places for others");
});

test("J1 policy: speed and facing come from position deltas, smoothed; a long pause gives no speed", () => {
  const m = nuevaMarcha();
  seguir(m, 0, 0, 0.05);
  for (let i = 1; i <= 40; i++) seguir(m, i * 0.2, 0, 0.05); // +X at 4 m/s for 2 s
  assert.ok(Math.abs(m.velocidad - 4) < 0.05, `speed ${m.velocidad}`);
  assert.ok(Math.abs(m.rumbo - Math.PI / 2) < 0.02, "faces +X (yaw = atan2(vx, vz))");
  for (let i = 1; i <= 40; i++) seguir(m, 8, -i * 0.2, 0.05); // then −Z
  assert.ok(Math.abs(Math.atan2(Math.sin(m.rumbo - Math.PI), Math.cos(m.rumbo - Math.PI))) < 0.02, "turned to face −Z");
  for (let i = 1; i <= 40; i++) seguir(m, 8, -8, 0.05); // stands still: speed decays, facing stays
  assert.ok(m.velocidad < 0.3);
  const rumbo = m.rumbo;
  seguir(m, 100, 100, 5); // tab hidden for 5 s, then teleport: no 30 m/s burst
  assert.equal(m.velocidad, 0);
  assert.equal(m.rumbo, rumbo);
  assert.ok(Math.abs(girarHacia(3, -3, 10, 0.1) - (-3 + 2 * Math.PI)) < 1e-6, "turns the short way across ±π");
});

test("U13 policy: voice RMS under the silence floor keeps the mouth shut; above it, it opens and saturates at 1", () => {
  assert.equal(nivelBoca(0), 0);
  assert.equal(nivelBoca(BOCA_SILENCIO_RMS), 0, "right at the floor: still shut");
  assert.ok(nivelBoca(BOCA_SILENCIO_RMS + 0.01) > 0);
  assert.equal(nivelBoca(1), 1, "a very loud frame saturates, never above 1");
  // monotonic: louder decoded audio never closes the mouth more than quieter audio
  assert.ok(nivelBoca(0.05) < nivelBoca(0.08));
});

test("U13 policy: the mouth fades on its own between voice frames instead of sticking open", () => {
  const abierta = nivelBoca(0.1); // a loud frame just arrived
  assert.ok(abierta > 0);
  let nivel = decaerBoca(0, 0.1);
  assert.equal(nivel, abierta, "the first frame opens it at once");
  let pasos = 0;
  while (nivel > 0.01 && pasos < 100) { nivel = decaerBoca(nivel, null); pasos++; } // no more frames arrive: it closes
  assert.ok(pasos > 0 && pasos < 30, `closed in ${pasos} ticks (100 ms each) without sticking open forever`);
  assert.equal(decaerBoca(0, null), 0, "silence from the start stays silence");
  // a frame too quiet to open the mouth on its own still lets the previous level decay by `factor`
  assert.ok(Math.abs(decaerBoca(0.9, 0.001) - 0.9 * 0.55) < 1e-9);
  assert.ok(decaerBoca(0.1, 0.1) >= nivelBoca(0.1), "a new frame at least as loud as the kept level wins");
});

test("N1b: a jog is played at the pace its planted foot moves (no slow-motion bounding, no sliding); shorter legs step faster", () => {
  const natural = { andar: 0.797, trotar: 5.184, correr: 7.772 }, duracion = { andar: 1.667, trotar: 1.167, correr: 0.833 };
  const hay = () => true;
  const sinPaso = clipPara("andar", 4, 0.888, natural, hay)!;              // from the catalogue's pace alone: 0.87
  const conPaso = clipPara("andar", 4, 0.888, natural, hay, duracion)!;
  assert.equal(conPaso.clip, "trotar");
  assert.ok(sinPaso.ritmo < 0.9 && conPaso.ritmo > 1.4 && conPaso.ritmo < 1.7, `${sinPaso.ritmo} → ${conPaso.ritmo}`); // 4 m/s over a planted-foot pace of 2.92 hips/s
  const bajo = clipPara("andar", 4, 0.6, natural, hay, duracion)!;
  assert.ok(bajo.ritmo > conPaso.ritmo && bajo.ritmo <= 2);
  assert.equal(clipPara("andar", 0.7, 0.888, natural, hay, duracion)!.clip, "andar"); // a slow walk is untouched
  assert.equal(clipPara("andar", 0.7, 0.888, natural, hay, duracion)!.ritmo, clipPara("andar", 0.7, 0.888, natural, hay)!.ritmo);
});

// Movement feel (client): the animation follows the body's real speed, not a long average of it.
test("movement feel: a body drawn in 20 Hz steps at 60 fps reads its real speed, stops within 0.2 s and keeps speed through a turn round", () => {
  const m = nuevaMarcha();
  let x = 0;
  const paso = (dt: number, avanza: number) => { if (avanza) x += avanza; seguir(m, x, 0, dt, PARADA_S.yoMandando); };
  seguir(m, 0, 0, 1 / 60, PARADA_S.yoMandando);
  // 3 m/s: the position changes every third frame by 0.15 m (the 20 Hz tick drawn at 60 fps)
  for (let i = 1; i <= 120; i++) paso(1 / 60, i % 3 === 0 ? 0.15 : 0);
  assert.ok(Math.abs(m.velocidad - 3) < 0.7, `steady speed ${m.velocidad}`);
  assert.ok(m.objetivo > 2 && m.objetivo < 4.5, `measured speed ${m.objetivo}`);
  // the key is released: the steps stop; 0.2 s later the speed is under the idle threshold
  let s = 0;
  for (; s < 12 && m.velocidad >= QUIETO_MS; s++) paso(1 / 60, 0);
  assert.ok(s * (1 / 60) <= 0.2, `stopped after ${(s / 60).toFixed(3)} s`);
  assert.equal(estadoPor(m.velocidad, 0), "quieto");
  // a turn round (+X then −X) never passes through idle: the speed stays above the walking threshold
  const r = nuevaMarcha();
  seguir(r, 0, 0, 0.05);
  let px = 0;
  for (let i = 1; i <= 20; i++) { px += 0.15; seguir(r, px, 0, 0.05, PARADA_S.yoMandando); }
  let minimo = Infinity;
  for (let i = 1; i <= 20; i++) { px -= 0.15; seguir(r, px, 0, 0.05, PARADA_S.yoMandando); minimo = Math.min(minimo, r.velocidad); }
  assert.ok(minimo > 2, `lowest speed in the turn ${minimo}`);
  assert.ok(Math.abs(Math.atan2(Math.sin(r.rumbo + Math.PI / 2), Math.cos(r.rumbo + Math.PI / 2))) < 0.2, "faces −X after the turn");
  // a teleport in one frame is not a run
  const tp = nuevaMarcha(); seguir(tp, 0, 0, 0.016); seguir(tp, 80, 0, 0.016);
  assert.equal(tp.velocidad, 0);
});

// Lane F: A right after D. The body turns round through a dip (no movement for a tick, then half the speed, then full: 20 Hz steps seen at 60 fps).
test("movement feel: reversing direction keeps the gait's speed through the dip, so the gait does not drop to the stroll and back", () => {
  const m = nuevaMarcha();
  let x = 0, minimo = Infinity, t = 0;
  const frame = (avanza: number) => { x += avanza; seguir(m, x, 0, 1 / 60, PARADA_S.yoMandando); t += 1 / 60; };
  frame(0);
  for (let i = 1; i <= 90; i++) frame(i % 3 === 0 ? 0.0889 : 0); // 1.78 m/s along +X, 20 Hz steps
  assert.ok(Math.abs(m.velocidad - 1.78) < 0.3, `before ${m.velocidad}`);
  // the reversal: ticks of 0 (nothing), 0.0444 (half), then 0.0889 back along −X
  const pasos = [0, -0.0444, -0.0889, -0.0889, -0.0889, -0.0889, -0.0889, -0.0889];
  for (const d of pasos) for (let k = 0; k < 3; k++) { frame(k === 2 ? d : 0); if (t > 0) minimo = Math.min(minimo, m.velocidad); }
  assert.ok(minimo > 1.2, `lowest speed through the reversal ${minimo}`);
  assert.ok(Math.abs(m.velocidad - 1.78) < 0.3, `after ${m.velocidad}`);
  // …but a reversal that ends in a stop is still a stop within the usual time
  const q = nuevaMarcha(); let y = 0;
  const f2 = (a: number) => { y += a; seguir(q, y, 0, 1 / 60, PARADA_S.yoMandando); };
  f2(0); for (let i = 1; i <= 60; i++) f2(i % 3 === 0 ? 0.0889 : 0);
  f2(0); f2(0); f2(-0.0444);
  let n = 0; for (; n < 30 && q.velocidad >= QUIETO_MS; n++) f2(0);
  assert.ok(n / 60 <= 0.35, `a reversal that stops stops after ${(n / 60).toFixed(3)} s`);
});

// Lane F: the same reversal when the push really stops for two ticks (the keys change within a tick of each other): while a key is held the speed falls slowly.
test("movement feel: a reversal through a stopped tick, key held: the speed stays above the stroll's; let go, it stops as fast as ever", () => {
  const corre = (agarrado: boolean) => {
    const m = nuevaMarcha(); let x = 0;
    const frame = (avanza: number, ag: boolean) => { x += avanza; seguir(m, x, 0, 1 / 60, ag ? PARADA_S.yoMandando : PARADA_S.yo, ag); };
    frame(0, true);
    for (let i = 1; i <= 90; i++) frame(i % 3 === 0 ? 0.0889 : 0, true); // 1.78 m/s along +X
    let minimo = Infinity;
    for (const d of [0, 0, -0.0444, -0.0889, -0.0889, -0.0889]) for (let k = 0; k < 3; k++) { frame(k === 2 ? d : 0, agarrado); minimo = Math.min(minimo, m.velocidad); }
    return minimo;
  };
  assert.ok(corre(true) > 1.0, `lowest speed with the key held ${corre(true)}`);
  // the key is let go for good: the body is still and the speed is gone within 0.2 s, as the existing stop test needs
  const q = nuevaMarcha(); let y = 0; seguir(q, 0, 0, 1 / 60, PARADA_S.yo, false);
  for (let i = 1; i <= 60; i++) { if (i % 3 === 0) y += 0.0889; seguir(q, y, 0, 1 / 60, PARADA_S.yo, true); }
  let n = 0; for (; n < 30 && q.velocidad >= QUIETO_MS; n++) seguir(q, y, 0, 1 / 60, PARADA_S.yo, false);
  assert.ok(n / 60 <= 0.2, `a body whose key is let go stops after ${(n / 60).toFixed(3)} s`);
});

test("movement feel: a second jump is recognised from how the body rises, an ordinary jump or a fall never is", () => {
  const G = 20, V = 7.75; // sim: ~1.5 m peak
  // heights of a body at 60 fps whose position only changes on 20 Hz ticks; `salto2` = tick (s) of a second impulse, `desde` = start height
  const vuelo = (opts: { desde?: number; salto2?: number; sinSalto?: boolean; dur?: number }) => {
    const out: { y: number; aire: boolean }[] = [{ y: opts.desde ?? 0, aire: false }, { y: opts.desde ?? 0, aire: false }]; // standing for two frames first
    const y0 = opts.desde ?? 0, suelo = opts.sinSalto ? 0 : y0;
    let vy = opts.sinSalto ? 0 : V, y = y0, t0 = 0;
    for (let k = 0; k < Math.round(60 * (opts.dur ?? 2.4)); k++) {
      const t = k / 60;
      if (Math.floor(t * 20) !== Math.floor((t - 1 / 60) * 20) || k === 0) {  // a 20 Hz tick
        if (opts.salto2 !== undefined && t >= opts.salto2 && t0 === 0) { vy = V; t0 = 1; }
        vy -= G * 0.05; y += vy * 0.05;
        if (y <= suelo) { y = suelo; vy = 0; }
      }
      out.push({ y, aire: y - suelo > 0.15 });
    }
    return out;
  };
  const corre = (hs: { y: number; aire: boolean }[]) => { const v = nuevoVuelo(); let n = 0; for (const h of hs) if (seguirVuelo(v, h.y, 1 / 60, h.aire)) n++; return n; };
  assert.equal(corre(vuelo({})), 0, "an ordinary jump does not flip");
  assert.equal(corre(vuelo({ salto2: 0.25 })), 1, "a second jump flips, once");
  assert.equal(corre(vuelo({ salto2: 0.6 })), 1, "a second jump at the top of the first flips");
  assert.equal(corre(vuelo({ desde: 5, sinSalto: true, dur: 1 })), 0, "a fall from a roof does not flip");
  assert.equal(corre(vuelo({ desde: 5 })), 0, "a jump from a roof is measured from the roof");
  assert.ok(ritmoVoltereta(1.833) > 1.5 && ritmoVoltereta(1.833) <= 2.5);
});

test("walking polish: the jog is played at the pace its planted foot moves (no sliding), the gait polish only touches gait clips, the sole lift never pushes down", async () => {
  const { TROTAR_PLANTADO, esMarcha, reboteDe, levantarSuela, BRAZOS_PEGADOS_RAD, SUELA_MAX_M, REBOTE_ANDAR, REBOTE_CORRER } = await import("../packages/render/src/avatares-politica.ts");
  const natural = { andar: 0.797, trotar: 5.184, correr: 7.772 }, dur = { andar: 1.667, trotar: 1.167, correr: 0.833 };
  const r = clipPara("andar", 3, 0.9, natural, () => true, dur)!;
  assert.equal(r.clip, "trotar");
  assert.ok(Math.abs(r.ritmo - 3 / (TROTAR_PLANTADO * 0.9)) < 1e-9, `rate ${r.ritmo}`);
  assert.ok(esMarcha("andar") && esMarcha("trotar") && esMarcha("correr") && !esMarcha("saludar") && !esMarcha("bailar") && !esMarcha(undefined));
  // the bounce is kept in full for any clip but the jog, squeezed at walking pace, and back in full at a run
  assert.equal(reboteDe("andar", 1), REBOTE_ANDAR);
  assert.equal(reboteDe("correr", 6), REBOTE_CORRER);
  assert.ok(REBOTE_ANDAR < 0.5 && REBOTE_CORRER < 0.5, "the head rides calm in a walk and a run");
  assert.equal(reboteDe("trotar", 3), 0.3);
  assert.equal(reboteDe("trotar", 6), 1);
  assert.ok(reboteDe("trotar", 4.5) > 0.3 && reboteDe("trotar", 4.5) < 1);
  assert.ok(reboteDe("trotar", 3, true) < reboteDe("trotar", 3), "reduced motion squeezes it more");
  assert.ok(BRAZOS_PEGADOS_RAD > 0.14 && BRAZOS_PEGADOS_RAD < 0.27, "8–15 degrees");
  // a sole above the ground lifts nothing; one under it lifts the body by that much (at most SUELA_MAX_M), and the lift relaxes when the sole comes up
  assert.equal(levantarSuela(0, 0.05, 1), 0);
  assert.ok(levantarSuela(0, -0.05, 1 / 60) > 0.02 && levantarSuela(0, -0.05, 1 / 60) <= 0.05);
  assert.equal(levantarSuela(0, -1, 10), SUELA_MAX_M);
  assert.ok(levantarSuela(0.05, 0.1, 1 / 60) < 0.05 && levantarSuela(0.05, 0.1, 1 / 60) > 0);
  assert.equal(levantarSuela(0.05, NaN, 10), 0);
});

test("your own body, drawn blended every frame, is called still within 4 frames of really stopping (the legs do not run on)", () => {
  const m = nuevaMarcha(); let x = 0;
  seguir(m, 0, 0, 1 / 60, PARADA_S.yo);
  for (let i = 0; i < 90; i++) { x += 0.1; seguir(m, x, 0, 1 / 60, PARADA_S.yo); } // 6 m/s, a new position every frame
  assert.ok(m.objetivo > 5);
  let f = 0;
  for (; f < 10 && m.objetivo > 0; f++) seguir(m, x, 0, 1 / 60, PARADA_S.yo);
  assert.ok(f <= 4, `still after ${f} frames`);
  assert.equal(estadoPor(m.velocidad, 0) === "quieto" || m.objetivo === 0, true);
});

test("the body faces a turn in about 0.1 s: quick, never a snap, never past the new heading", () => {
  const m = nuevaMarcha(); let x = 0, z = 0;
  seguir(m, 0, 0, 1 / 60, PARADA_S.yoMandando);
  for (let i = 0; i < 60; i++) { x += 0.1; seguir(m, x, 0, 1 / 60, PARADA_S.yoMandando); } // 6 m/s towards +X: yaw π/2
  const antes = m.rumbo; let tNoventa = -1, pasado = false, previo = antes, saltoMax = 0;
  for (let f = 1; f <= 30; f++) { // a quarter turn to +Z (yaw 0) at the same speed
    z += 0.1; seguir(m, x, z, 1 / 60, PARADA_S.yoMandando);
    if (tNoventa < 0 && antes - m.rumbo >= 0.9 * antes) tNoventa = f / 60;
    if (m.rumbo < -0.001 || m.rumbo > antes + 0.001) pasado = true;
    saltoMax = Math.max(saltoMax, Math.abs(m.rumbo - previo)); previo = m.rumbo;
  }
  assert.ok(Math.abs(antes - Math.PI / 2) < 0.01);
  assert.ok(tNoventa > 0 && tNoventa <= 0.15, `90 % faced after ${tNoventa} s`);
  assert.equal(pasado, false, "no overshoot");
  assert.ok(saltoMax <= 22 / 60 + 1e-9, `no frame swings more than the cap: ${saltoMax}`);
  assert.ok(Math.abs(girarHacia(0, Math.PI, 1 / 60, 0.035, 22)) <= 22 / 60 + 1e-9);
  assert.ok(girarHacia(0, 1, 1, 0.12) > 0.99, "without a cap it is the old exponential");
});
