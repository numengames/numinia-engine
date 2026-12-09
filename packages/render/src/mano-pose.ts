// mano-pose: the pose of an avatar's own hand when no clip or held thing asks for a fist. The clips the house uses draw closed hands
// almost everywhere (idle, walk, run), which reads as angry and stiff; this is a loosely curled hand, each finger a little different,
// the thumb resting beside the index. Pure numbers (no three.js): avatares-vrm.ts `manosRelajadas` turns them into bone rotations on the
// normalized rig and test/mano-pose.test.ts runs them.
//
// Joints per finger, in the order of the bones from the palm out: a finger = proximal, intermediate, distal; the thumb = metacarpal,
// proximal, distal. Angles are how far each joint bends towards the palm, in degrees.

export type Dedo = "thumb" | "index" | "middle" | "ring" | "little";
export const DEDOS: readonly Dedo[] = ["thumb", "index", "middle", "ring", "little"];
/** The bones of each finger on the normalized rig, from the palm out (VRM 1.0 names; the left/right prefix is added by the caller). */
export const HUESOS_DEDO: Record<Dedo, readonly [string, string, string]> = {
  thumb: ["ThumbMetacarpal", "ThumbProximal", "ThumbDistal"],
  index: ["IndexProximal", "IndexIntermediate", "IndexDistal"],
  middle: ["MiddleProximal", "MiddleIntermediate", "MiddleDistal"],
  ring: ["RingProximal", "RingIntermediate", "RingDistal"],
  little: ["LittleProximal", "LittleIntermediate", "LittleDistal"],
};

/** A hand at rest: fingers gently curled, more towards the little finger (as a hanging hand is), the thumb nearly straight. */
export const RELAJADA: Record<Dedo, readonly [number, number, number]> = {
  thumb: [6, 10, 12],
  index: [12, 18, 8],
  middle: [17, 23, 10],
  ring: [22, 28, 12],
  little: [27, 32, 15],
};
/** A hand around a handle (a rod, a sword, a torch): every finger wrapped, the thumb across. */
export const AGARRE: Record<Dedo, readonly [number, number, number]> = {
  thumb: [14, 22, 24],
  index: [52, 68, 38],
  middle: [58, 72, 40],
  ring: [62, 74, 42],
  little: [64, 76, 44],
};
/** The right hand is not the mirror of the left to the degree: a hand is never exactly like its twin (deg added to every joint of the finger). */
export const VARIACION_DER: Record<Dedo, number> = { thumb: 2, index: -2, middle: 1, ring: -1, little: 3 };

/** The clips whose hands do something with the fingers (a grip, a point, a fist to strike): they keep the hands they draw. Every other clip,
 * and the loops the body lives in, wears the relaxed hand: the house clips leave the fingers closed in a fist wherever the move itself has
 * no use for them (idle, walk, run, jump, a wave, a dance, a seat). */
export const CLIPS_MANO_PROPIA: ReadonlySet<string> = new Set([
  "espada-guardia", "espada-tajo", "pistola-arriba", "pistola-disparar", "pistola-guardia", "pistola-recargar", "antorcha",
  "hechizo-preparar", "hechizo-sostener", "hechizo-lanzar", "jab", "directo", "golpe-cabeza", "golpe-pecho",
  "usar", "coger", "arreglar", "conducir", "empujar", "senalar",
]);

/** How much of the relaxed pose a hand wears: 1 = fully relaxed, 0 = the clip's own fingers. Without any clip the rig is in its rest
 * pose: nothing to add. */
export function pesoManoMeta(clip: string | undefined): number {
  return clip !== undefined && !CLIPS_MANO_PROPIA.has(clip) ? 1 : 0;
}

/** `actual` moved towards `meta` at `k` per second (0..1 stays 0..1; never overshoots). */
export function acercarPeso(actual: number, meta: number, dt: number, k = 8): number {
  const f = 1 - Math.exp(-Math.max(0, dt) * k);
  const r = actual + (meta - actual) * f;
  return Math.abs(meta - r) < 1e-3 ? meta : r;
}

/** The bend (rad) of one joint of one finger: the relaxed pose, moving to the grip by `agarre` (0..1). */
export function curvaRad(dedo: Dedo, junta: 0 | 1 | 2, agarre: number, derecha: boolean): number {
  const g = Math.max(0, Math.min(1, agarre));
  const v = derecha ? VARIACION_DER[dedo] : 0;
  const grados = (RELAJADA[dedo][junta] + v) + (AGARRE[dedo][junta] - RELAJADA[dedo][junta]) * g;
  return (grados * Math.PI) / 180;
}

/** A hand is a fist when its fingers bend (summed over the four fingers' three joints) past this many degrees on average. */
export const PUNO_GRADOS = 150;
/** The mean total bend per finger, degrees (the four fingers, not the thumb): used by the tests and by the live check. */
export function curvaMediaGrados(agarre: number, derecha = false): number {
  let t = 0;
  for (const d of ["index", "middle", "ring", "little"] as const) for (const j of [0, 1, 2] as const) t += (curvaRad(d, j, agarre, derecha) * 180) / Math.PI;
  return t / 4;
}

/** Most an arm is lifted back to meet the clip's T-pose (rad, ~57°). */
export const BRAZO_REPOSO_MAX_RAD = 1;
/** A rest arm that droops less than this below the horizontal is left alone (rad, 10°): the clips are drawn for a near-flat T-pose. */
const BRAZO_REPOSO_ZONA_MUERTA = 0.1745;

/**
 * How far (rad) to lift an upper arm because its rest pose already hangs: the clips turn the arm DOWN from a flat T-pose, and a rig whose
 * normalized forearm rests below the horizontal gets turned past where the clip meant (the Polybot's, 38° down, hung 25° across its body).
 * (`x`, `y`) = the forearm's rest offset from the upper arm, `x` taken as the distance out from the body (any sign), `y` up. 0 inside the dead band.
 */
export function brazoReposoRad(x: number, y: number): number {
  const caida = Math.atan2(-y, Math.abs(x));
  return caida > BRAZO_REPOSO_ZONA_MUERTA ? Math.min(BRAZO_REPOSO_MAX_RAD, caida) : 0;
}
