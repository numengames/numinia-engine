// sentado-politica (V7, seated mode): pure maths for «I play seated». The headset reports where the head is above the floor
// (reference space `local-floor`); a seated person's eyes are lower than a standing avatar's, so the avatar's hands and the
// things in the world sit too high. Seated mode lifts the rig by the difference, measured on the person, then eases there.
// No three.js, no DOM, no clock: vr.ts feeds it one head height per frame and reads the lift it should apply.

/** Eye height of a standing avatar (m): what seated mode raises the head to. */
export const OJOS_DE_PIE_M = 1.6;
/** The largest lift seated mode will ever add (m): a child, or a head measured too low, never sinks the person into the world. */
export const SENTADO_MAX_M = 0.6;
/** A head lower than this is not a measurement of the floor (a device without a floor reports about 0): ignored. */
export const CABEZA_MIN_CREIBLE_M = 0.5;
/** Frames the measurement waits for (about a third of a second): the headset has settled and a nod does not count. */
export const MUESTRAS_SENTADO = 30;
/** How fast the lift changes (m/s): slow enough not to be felt as a drop, fast enough to be done in about a second. */
export const VELOCIDAD_SENTADO_MS = 0.5;

/** The lift (m) for a head `cabezaM` above the floor: standing eyes minus it, kept between 0 and SENTADO_MAX_M. */
export function alturaSentado(cabezaM: number): number {
  if (!Number.isFinite(cabezaM) || cabezaM < CABEZA_MIN_CREIBLE_M) return 0;
  return Math.max(0, Math.min(SENTADO_MAX_M, OJOS_DE_PIE_M - cabezaM));
}

/** The person's own trim of the seated height (m), either way: a few centimetres for a chair that is higher or lower than the measure says. */
export const AJUSTE_SENTADO_M = { min: -0.2, max: 0.2 } as const;

/** A trim in metres, kept inside AJUSTE_SENTADO_M (a bad number is no trim). */
export function acotarAjusteSentado(m: number): number {
  return Number.isFinite(m) ? Math.max(AJUSTE_SENTADO_M.min, Math.min(AJUSTE_SENTADO_M.max, m)) : 0;
}

/**
 * The lift to reach (m) with the trim: the measured lift plus `ajusteM`, never below 0 (the view is never sunk into the
 * world) and never above SENTADO_MAX_M plus the largest trim. Until the measurement is `listo` nothing is lifted, trim or not.
 * It is the local view offset only: the avatar the server holds is never touched.
 */
export function elevacionSentado(listo: boolean, medidoM: number, ajusteM: number): number {
  if (!listo || !Number.isFinite(medidoM)) return 0;
  return Math.max(0, Math.min(SENTADO_MAX_M + AJUSTE_SENTADO_M.max, medidoM + acotarAjusteSentado(ajusteM)));
}

/** Move `actual` toward `objetivo` by at most `velocidad * dt` (dt in seconds; a bad dt moves nothing). */
export function acercar(actual: number, objetivo: number, dt: number, velocidad: number = VELOCIDAD_SENTADO_MS): number {
  if (!Number.isFinite(dt) || dt <= 0) return actual;
  const paso = velocidad * dt, d = objetivo - actual;
  return Math.abs(d) <= paso ? objetivo : actual + Math.sign(d) * paso;
}

export type MedidorSentado = {
  /** One head height (m above the floor) per frame. Untrusted values (NaN, below CABEZA_MIN_CREIBLE_M) are dropped. */
  anadir: (cabezaM: number) => void;
  /** The measurement is complete (MUESTRAS_SENTADO trusted frames in). */
  listo: () => boolean;
  /** The lift to reach (m): 0 until `listo`, then alturaSentado of the median head height. */
  objetivo: () => number;
  /** Forget the samples (a new session, or the switch turned on again). */
  reiniciar: () => void;
};

/** Median of the last `muestras` trusted heights: a lean or a nod in those frames does not move it. */
export function crearMedidorSentado(muestras: number = MUESTRAS_SENTADO): MedidorSentado {
  const n = Math.max(1, Math.floor(muestras) || MUESTRAS_SENTADO);
  const alturas: number[] = [];
  const mediana = (): number => { const o = [...alturas].sort((a, b) => a - b); return o[Math.floor(o.length / 2)]!; };
  return {
    anadir: (y) => {
      if (!Number.isFinite(y) || y < CABEZA_MIN_CREIBLE_M) return;
      alturas.push(y);
      if (alturas.length > n) alturas.shift();
    },
    listo: () => alturas.length >= n,
    objetivo: () => (alturas.length >= n ? alturaSentado(mediana()) : 0),
    reiniciar: () => { alturas.length = 0; },
  };
}
