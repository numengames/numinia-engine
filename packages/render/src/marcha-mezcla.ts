// The gait of a body that moves: the stroll, brisk walk, jog and sprint loops played TOGETHER, phase-locked, weighted by the speed (a 1-D blend space).
// Pure decisions only (no three.js): `mezclaMarcha(speed) → weights + cycles a second`; avatares.ts applies them to the mixer.
//
// Why a blend and not «the nearest clip, slowed down or sped up»: the house walk loop
// is a calm stroll (measured 0.72 m/s, a step of 0.48 m, 90 steps a minute); at 3 m/s the nearest clip was the jog drawn in slow motion, with a
// flight phase. A walk played faster than ~1.3x reads as a jog, so the walk keeps its own cadence (never above `ANDAR_RITMO_MAX`), borrows a
// little stride from the jog at the top of the walking pace (at most `ANDAR_TROTE_MAX` of the mix) and the rest of the way to the run is a
// real blend. (Since the brisk walk, `brioso`: the house walk, 1.6 m/s, was still drawn with the stroll and read as dragging its feet; a captured
// brisk walk of about 1.7 m/s on the house avatar now carries the walk, the stroll stays for a gentle push of the stick and for starting and stopping.)
// Every clip is advanced by the SAME phase (the left heel strikes line up, `FASE_TALON`), so the legs never fight and the feet do not skip.
import type { Clip } from "./avatares-politica.ts";
import { CADENCIA, CORRER_PLANTADO, TROTAR_PLANTADO } from "./avatares-politica.ts";

export type Marchas = "andar" | "brioso" | "trotar" | "correr";
export type Mezcla = { pesos: Record<Marchas, number>; /** loop cycles a second, the same for every clip (phase = cycles × time) */ ciclos: number; dominante: Marchas };

/** Where in each loop (0..1) the left heel strikes, measured on the clips themselves (`tools/vrma/medir-ual.mjs`, heel of each foot).
 * Clip time = ((phase + this) mod 1) × duration, so at phase 0 every clip of the mix is at the left heel strike. */
export const FASE_TALON: Record<Marchas, number> = { andar: 0, brioso: 0.292, trotar: 0.964, correr: 0.875 };

/** The walk loop is cycled at most this much faster than authored (past ~1.3x it reads as a jog). */
export const ANDAR_RITMO_MAX = 1.3;
/** The brisk walk is cycled between these shares of its authored rate (below the lower one the stroll carries the pace; above the upper one the feet slide
 * rather than the legs scurry). 1.15 keeps one foot always down at the sim's walk (measured: tools/vrma/medir-mezcla.mjs). */
export const BRIOSO_RITMO_MIN = 0.8, BRIOSO_RITMO_MAX = 1.15;
/** The walking pace of the house (m/s, the sim's full stick), in hip heights a second for the 0.907 m house avatars: up to here the mix is a walk. */
export const ANDAR_TOPE = 2.0 / 0.907;
/** At the top of the walking pace this share of the jog is mixed in to lengthen the stride (more would show a flight phase). */
export const ANDAR_TROTE_MAX = 0.08;
/** Speeds (hip heights a second) where the jog is the whole mix, and where the sprint starts and is the whole mix. */
export const TROTAR_PURO = 3.3, CORRER_DESDE = 4.4, CORRER_PURO = 6.6;
/** Slowest the loops are cycled (cycles a second): a body that has just started (or is about to stop) still takes a visible step, never a crawl. */
export const CICLOS_MIN = 0.62;
/** Weights below this are dropped, so a clip that is not needed is not even fetched. */
export const PESO_MIN = 0.02;
/** The gait that is named (the label the page, the HUD and the polish go by) changes only when another gait leads the one it has by more than this share
 * of the mix: a speed that wobbles around the tie of two loops no longer flips the label every few frames. The drawn blend is never touched. */
export const DOMINANTE_HISTERESIS = 0.15;

const suave = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/**
 * `v` = ground speed (m/s), `cadera` = the avatar's hips height (m), `natural` = each clip's ground speed in hip heights a second (the catalogue),
 * `duracion` = each loop's length (s). The stride of a cycle is the walk's, lengthened by the jog's share; the cycle rate plants the foot for that
 * stride, except that the walk is never cycled faster than ANDAR_RITMO_MAX (the feet slide a little instead of the legs scurrying).
 * `previo` = the gait named last frame: it stays the name until another leads it by DOMINANTE_HISTERESIS.
 */
export function mezclaMarcha(v: number, cadera: number, natural: Partial<Record<Clip, number>>, duracion: Partial<Record<Clip, number>>, previo?: Marchas): Mezcla {
  const h = Math.max(0.1, cadera), r = Math.max(0, v) / h;
  const dA = duracion.andar || 1.333, dC = duracion.correr || 0.667, dB = duracion.brioso || 0.8;
  const pasoA = natural.andar ?? 0.8, zancadaA = pasoA * dA, zancadaT = TROTAR_PLANTADO * (duracion.trotar || 0.933);
  // the walk is the stroll up to its own fastest and the brisk walk from where the brisk one can be cycled slowly enough; a gap between (a crossfade of the
  // two walks on one phase). A catalogue without the brisk walk keeps the stroll all the way, as before.
  const pasoB = natural.brioso ?? 0, hayB = pasoB > 0;
  const zancadaB = pasoB * dB;
  const strollTop = ANDAR_RITMO_MAX * pasoA;
  const wB = hayB ? suave((r - strollTop) / Math.max(0.1, BRIOSO_RITMO_MIN * pasoB - strollTop)) : 0;
  const andarHasta = strollTop + (hayB ? BRIOSO_RITMO_MAX * pasoB - strollTop : 0) * wB; // the speed where the walk alone is at its fastest
  const tope = Math.max(andarHasta + 0.1, ANDAR_TOPE);
  // the jog's share: none up to the walk's own fastest, ANDAR_TROTE_MAX at the walking pace, then all the way to the jog
  const t1 = r <= tope ? ANDAR_TROTE_MAX * suave((r - andarHasta) / (tope - andarHasta))
    : ANDAR_TROTE_MAX + (1 - ANDAR_TROTE_MAX) * suave((r - tope) / (TROTAR_PURO - tope));
  const t2 = suave((r - CORRER_DESDE) / (CORRER_PURO - CORRER_DESDE)); // jog → sprint
  const pesos = { andar: (1 - t1) * (1 - wB), brioso: (1 - t1) * wB, trotar: t1 * (1 - t2), correr: t1 * t2 };
  // the cycle rate that plants the foot for the walk/jog part, held at the walk's top rate while the mix is still mostly walk
  const zancadaW = zancadaA + (zancadaB - zancadaA) * wB; // the walk's stride a cycle, hip heights
  const planta = r / (zancadaW + (zancadaT - zancadaW) * t1);
  const techoW = (ANDAR_RITMO_MAX / dA) * (1 - wB) + (BRIOSO_RITMO_MAX / dB) * wB;
  const techo = techoW + Math.max(0, r - tope) * 2;
  const ciclosMarcha = Math.min(planta, techo);
  // … and the sprint's own: its natural pace met half way by the step rate people take (cadence ∝ 1/√hips, like a pendulum)
  const nC = CORRER_PLANTADO;
  const ritmoC = Math.sqrt((r / nC) * ((CADENCIA.correr * Math.sqrt(0.9 / h)) / (2 / dC)));
  const ciclosCorrer = ritmoC / dC;
  const ciclos = Math.max(CICLOS_MIN, ciclosMarcha + (ciclosCorrer - ciclosMarcha) * t2);
  const caminar = pesos.andar + pesos.brioso; // the walk as a whole, against the jog and the sprint
  const nuevo: Marchas = pesos.correr > 0.5 ? "correr" : caminar >= pesos.trotar ? (pesos.brioso > pesos.andar ? "brioso" : "andar") : "trotar";
  const dominante: Marchas = previo && previo !== nuevo && pesos[previo] >= pesos[nuevo] - DOMINANTE_HISTERESIS ? previo : nuevo;
  return { pesos, ciclos, dominante };
}

/** Which clips a mix needs loaded (the ones with a weight worth drawing). */
export const clipsDeMezcla = (m: Mezcla): Marchas[] => (["andar", "brioso", "trotar", "correr"] as const).filter((c) => m.pesos[c] > PESO_MIN);

/** How fast the dominant clip is cycled, as a playback rate (what the HUD and the tests call «ritmo»). */
export const ritmoDe = (m: Mezcla, duracion: Partial<Record<Clip, number>>): number => m.ciclos * (duracion[m.dominante] || 1);

/** The clip time (s) of `clip` at the shared `fase` (0..1). */
export const tiempoDeClip = (clip: Marchas, fase: number, duracionS: number): number => {
  const f = (fase + FASE_TALON[clip]) % 1;
  return (f < 0 ? f + 1 : f) * duracionS;
};
