// How the VR stick's push (and a tracked hand's walk) becomes what the sim is told: a push in -1..1 and the run flag.
// VR keeps a human pace whatever the flat-screen pace of the world: «Velocidad al andar en VR» (controles.velocidadVR,
// 40-200 %) is a share of ANDAR_VR (1.5 m/s; never more than the world's own walk), and the stick's edge runs at
// CORRER_VR (4 m/s; never more than the world's own run). Any speed up to the world's walking pace is a shorter push;
// above it, a shorter push with the run flag, whose step is the world's running pace: the same m/s, no change to the
// sim, no new speed the server does not already know. Pure numbers: no three.js, no view.

/** The setting's top, as a share of the VR walking pace (2 = 200 %, 3 m/s). Published in limits.json («vr_stick_speed_cap»). */
export const VELOCIDAD_MAX = 2;
/** The setting's bottom (comfort). */
export const VELOCIDAD_MIN = 0.4;
/** The house walking and running pace of the sim (packages/sim/src/index.ts SPEED, RUN_SPEED), m/s: test/vr-velocidad.test.ts keeps them equal. */
export const ANDAR_MS = 2, CORRER_MS = 6;
/** VR's own pace at 100 % and at the stick's edge, m/s: a human walk and a light run (comfort; the headset's pace since J3). */
export const ANDAR_VR = 1.5, CORRER_VR = 4;
/** The stick's push (after the setting up to 100 %) from which it runs: most of the throw walks, only the very end runs. */
export const BORDE_CORRER = 0.97;

export type PasoVR = { mx: number; mz: number; correr: boolean };

/** `mx`, `mz`: the push in the world frame, length ≤ 1; `velocidad`: the setting as a share (1 = 100 %); `andar`,
 * `correr`: the world's pace in m/s (the sim's, which the page predicts with). */
export function pasoVR(mx: number, mz: number, velocidad: number, andar = ANDAR_MS, correr = CORRER_MS): PasoVR {
  const m = Math.hypot(mx, mz);
  if (!(m > 0) || !(andar > 0) || !(correr > 0)) return { mx: 0, mz: 0, correr: false };
  const v = Math.max(VELOCIDAD_MIN, Math.min(VELOCIDAD_MAX, Number.isFinite(velocidad) ? velocidad : 1));
  const objetivo = m * Math.min(v, 1) >= BORDE_CORRER ? Math.min(CORRER_VR, correr) // the edge: a light run, as shipped
    : m * v * Math.min(ANDAR_VR, andar);
  const ux = mx / m, uz = mz / m, t = Math.min(objetivo, correr);
  if (t <= andar) { const k = t / andar; return { mx: ux * k, mz: uz * k, correr: false }; }
  const k = t / correr; // faster than the world's walk: a shorter push with the run flag, the same m/s
  return { mx: ux * k, mz: uz * k, correr: true };
}

/** m/s the sim moves you for a push of this length (≤ 1) and flag, with the house pace unless told: the number a test checks the cap against. */
export const metrosPorSegundo = (largo: number, correr: boolean, andar = ANDAR_MS, corre = CORRER_MS): number => largo * (correr ? corre : andar);
