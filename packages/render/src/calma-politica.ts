// calma-politica (V7): what «reduce motion» and the flash limiter mean for the things the view draws by itself, as pure functions
// (no three.js, no DOM) so a test can read them. «Reduce motion» is the engine setting `accesibilidad.menosMovimiento`, whose default
// follows the system's prefers-reduced-motion before the first frame. Whatever the person DOES (walk, aim, press) still moves; what
// the scene does ON ITS OWN (wind, water flow, rising sparks, fire flicker, a hologram's shimmer, a light that swells) stands still.

/** The seconds the scene's own clocks may advance this frame: none while «reduce motion» is on (they stand on one still pose). */
export const dtPropio = (dt: number, quieto: boolean): number => (quieto ? 0 : dt);

/** May a flash of light begin now? Never with «reduce motion»; else only if the screen's flash limiter lets it through (it counts the
 * flash). `pedir` is the limiter's ask (`destellosDePantalla().pedir`); with no limiter wired the flash is allowed. */
export function puedeDestellar(quieto: boolean, pedir?: () => boolean): boolean {
  if (quieto) return false;
  return pedir ? pedir() : true;
}

/** A lit hologram's shimmer (a soft flicker and a rare dip, about 0.4..1 of its opacity) at `t` seconds; a steady 1 while «reduce motion» is on. */
export function titileo(t: number, quieto: boolean): number {
  if (quieto) return 1;
  return 0.86 + 0.1 * Math.sin(t * 23) + 0.04 * Math.sin(t * 61) - (Math.sin(t * 7.3) > 0.97 ? 0.3 : 0);
}
