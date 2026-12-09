# Comfort and safety (V7): flash limiter, seated mode, reduced motion

Three small pieces, each a plain setting or a pure function. Nothing here touches the simulation, the wire format or the
fingerprint, and each one costs nothing while it is off.

## Flash limiter (WCAG 2.3.1: at most 3 flashes in any second)

`packages/feature/src/destellos.ts`. Any effect that flashes the picture asks `destellosDePantalla().pedir()` first and
skips the flash on `false`. There is ONE limiter per page, so a blow, a photo and a light column together stay under 3 a
second. A feature that needs its own clock in a test uses `crearLimitadorDestellos(reloj)` and may pass it in
(`crearPeso({ limitador })`). Askers today: the fight's hit flash (`features/lucha`) and the photo's white flash
(`apps/plaza/foto.ts`). Particle emitters that blink (the campfire) are limited by their own curve, tested in `curvas.ts`.

## Seated mode (VR)

Setting `controles.sentadoVR` (Controls group, only where `xrVr` is true, off by default; it is also in the VR menu, just
above «Height in VR»). With it on, the headset's head height above the floor is measured for 30 frames (median, so a nod
does not count), the lift to standing eye height (1.6 m) is `alturaSentado()` capped at 0.6 m, and the rig rises to it at
0.5 m/s (no sudden drop). A device with no floor (head near 0) never lifts. «Height in VR» (`controles.alturaVR`) still adds
on top. Pure maths: `packages/render/src/sentado-politica.ts`; wiring: `view.vr.sentado` / `view.vr.sentadoM` in `vr.ts`.
The desktop view has no head height to lift: it is not changed.

### V7b: the height trim

Setting `controles.alturaSentadoVR` («Seated height adjust in VR», Controls group, only where `xrVr` is true): −20…20 cm in steps
of 5, 0 by default, kept per device like every setting, right under the switch in Settings and in the VR wrist menu (− / + buttons).
The trim adds to the measured lift (`elevacionSentado` in `sentado-politica.ts`): never below 0, never above the cap plus 20 cm, and
nothing at all until the 30-frame measurement is ready. It moves only the local view offset (`view.vr.ajusteSentadoM`); the avatar the
server holds is never touched, and the desktop view is unchanged. It is reachable by keyboard alone (O, Enter, the Controls category,
← →, with its label) and spoken: when the switch or the trim really changes the page says «Seated mode on…» / «Seated height: +5
centimetres.» in the page language (`apps/plaza/sentado-voz.ts`, into the `#avisos` live region; not on the first apply at start-up).
Tests: `test/sentado-ajuste.test.ts`; browser: `tools/e2e-vr.mjs` (emulated headset at 1.2 m reads the eye height at the camera).

## Reduced motion and contrast

`accesibilidad.menosMovimiento` and `accesibilidad.altoContraste` start from `prefers-reduced-motion` and
`prefers-contrast` (read by capability before the first frame, `capacidades.ts`) and the person can change them in the menu.
Pieces read `view.movimientoReducido?.()` on every use, never cached. With it on: no hit pause, no flash, no walking-path
animation, no hops in the interface.

### V7a: what stands still, what asks the limiter

With «reduce motion» on (`calma-politica.ts`, read by the view on every frame): the nature clock (grass, trees, birds, butterflies) and the
elementos clock (water, fire, particles) get a zero step; the live sky's clouds stop drifting (`view.nubesQuietas`); a body standing idle
keeps its first pose (walking, jumping, waving and dancing still play); the hologram's shimmer is steady (`titileo`). Every flash the
view starts by itself (a beam's swell on arrival and for a mission, a bubble's flash, a trip's light) asks `puedeDestellar(quieto, opts.destellos)`:
false with reduce motion (the limiter is not even asked, so a flash that never happens does not spend the budget), otherwise the
screen's limiter (`destellosDePantalla().pedir()`, at most 3 per second, handed in by the plaza). Tests: `test/calma.test.ts`; browser leg:
`node tools/e2e-piernas/menos-movimiento.mjs` (chromium + firefox, `reducedMotion: reduce` and `contrast: more` emulated).
