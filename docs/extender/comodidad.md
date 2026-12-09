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

## Reduced motion and contrast

`accesibilidad.menosMovimiento` and `accesibilidad.altoContraste` start from `prefers-reduced-motion` and
`prefers-contrast` (read by capability before the first frame, `capacidades.ts`) and the person can change them in the menu.
Pieces read `view.movimientoReducido?.()` on every use, never cached. With it on: no hit pause, no flash, no walking-path
animation, no hops in the interface.
