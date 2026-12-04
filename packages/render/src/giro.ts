// giro (continuous object spin): the decision behind «a thing that turns by itself», pure (no three.js, no DOM) so tests run
// it without a GPU. A thing may carry `gira = { eje, vpm }` (axis of its own, turns a minute); the page turns it on top of the
// place its state gives (the way reaccion.ts hops it), frame by frame. Presentation only: nothing is sent, the state never changes
// and the simulation never sees it. index.ts applies it.

/** The axes a thing may spin around (its own, after its placed turn). */
export const EJES_GIRO = ["x", "y", "z"] as const;
export type EjeGiro = (typeof EJES_GIRO)[number];
export type GiroObjeto = { eje: EjeGiro; vpm: number };
/** Most turns a minute (the schema of `giraVpm` has the same bound: features/objetos/feature.ts). */
export const GIRO_VPM_MAX = 120;
/** Farther than this from the player a spin stands still: nothing draws it, nothing wakes the page for it (same reach as a clip's
 * animation, ANIMATE_WITHIN_M in index.ts; a test keeps the two equal). */
export const GIRO_ALCANCE_M = 40;

/** What the state says (`giraEje`, `giraVpm`) as a spin, or undefined when it does not turn (no axis, or 0 or an unreadable speed). */
export function giroDe(eje: unknown, vpm: unknown): GiroObjeto | undefined {
  if (eje !== "x" && eje !== "y" && eje !== "z") return undefined;
  const v = Number(vpm);
  if (!Number.isFinite(v) || v === 0) return undefined;
  return { eje, vpm: Math.max(-GIRO_VPM_MAX, Math.min(GIRO_VPM_MAX, v)) };
}

/** Radians turned `ms` milliseconds after the clock started, wrapped to one turn (a long session keeps its precision). Positive vpm =
 * counter-clockwise seen from the positive end of the axis, like three.js. Time-based, not frame-based: a slow frame never slows the
 * turn, and a thing seen again after a while is where the clock says. */
export function radianesDeGiro(vpm: number, ms: number): number {
  const vueltas = (vpm * ms) / 60000;
  return (vueltas - Math.trunc(vueltas)) * 2 * Math.PI;
}

/** Does this spin run now? Not with «reduce motion» on, not for a thing farther than GIRO_ALCANCE_M, not for one behind the camera
 * (`delante`; the page computes it the way it does for a person who lives). A thing that does not run stands at the place its state gives. */
export function debeGirar(o: { giro: GiroObjeto | undefined; reducido: boolean; distancia2: number; delante: boolean; oculto?: boolean }): boolean {
  return !!o.giro && !o.reducido && !o.oculto && o.delante && o.distancia2 <= GIRO_ALCANCE_M * GIRO_ALCANCE_M;
}
