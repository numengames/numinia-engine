// J1b: where names, bubbles and gesture labels sit over an avatar. One function, handed to `nombres.setTop`: the world y of the top of
// the head of the VRM that avatar wears (N18, `avatares.cabeza`: the head's top over its bone, measured once per model copy and cached),
// or the capsule's top while that player wears a capsule. Pure and allocation-free: it reuses ONE scratch point, so calling it several
// times per avatar per frame (names, bubbles, labels, who-you-look-at) costs nothing and makes no garbage.
export type Punto = { y: number };
/** `avatares.cabeza(clave, out)`: fills `out` with the head's top and returns it, or null while the player wears a capsule. */
export type CabezaDe<P extends Punto> = (clave: number | "yo", out: P) => P | null;

/** The capsule is drawn with its centre at the avatar's position: its top is half its height (1.7 m) higher. */
export const CAPSULA_MEDIA_ALTURA_M = 0.85;

export function crearAlturaDePlaca<P extends Punto>(cabezaDe: CabezaDe<P>, scratch: P): (t: number | "self", avatar: { position: Punto }) => number {
  return (t, avatar) => {
    const c = cabezaDe(t === "self" ? "yo" : t, scratch);
    return c ? c.y : avatar.position.y + CAPSULA_MEDIA_ALTURA_M;
  };
}
