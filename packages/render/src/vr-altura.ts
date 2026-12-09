// vr-altura (J19): «Altura del suelo en VR» (controles.alturaPieVR), a correction for a headset whose floor is wrong.
// Some headsets report a floor that is not where the floor is (a standing player's eyes read 1.11 m: the floor ~0.5 m too high).
// The fix is made where the world is placed, not on the avatar: the session's `local-floor` reference space is shifted by the
// player's correction (`getOffsetReferenceSpace`), so the eyes AND the hands/controllers move together. 0 is today's code path: no
// shifted space is asked for. Pure: no three, no WebXR, so the clamp and the sign are tested without a headset.

/** The correction, in centimetres, as the setting offers it (ajustes-motor.ts: min, max, step 1). Positive raises the view. */
export const ALTURA_PIE_CM = { min: -60, max: 60 } as const;

/** A number of centimetres from anywhere (a saved value, an agent) → a whole number inside the range; anything that is not a finite number is 0. */
export function acotarOffsetCm(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return 0;
  const r = Math.round(Math.max(ALTURA_PIE_CM.min, Math.min(ALTURA_PIE_CM.max, n)));
  return r === 0 ? 0 : r; // never -0
}

/**
 * What goes into `new XRRigidTransform(...)` for `base.getOffsetReferenceSpace(...)`, or null for 0 (no shifted space at all).
 * The new space's origin sits at the transform's position, so a pose measured in it is the old pose MINUS that position:
 * to RAISE the view by 10 cm the position is y = -0.10.
 */
export function transformDeOffset(cm: unknown): { y: number } | null {
  const c = acotarOffsetCm(cm);
  return c === 0 ? null : { y: -c / 100 };
}
