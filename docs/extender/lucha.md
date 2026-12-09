# Lucha (v1, L1): criaturas con coherencia y un golpe que decide el servidor

`features/lucha` es el ejemplo de **cosa del mundo que se golpea**. Una criatura es una entrada de estado con `at` y ficha
`criatura` (`interact: { intent: "golpear", prompt: "golpear a {nombre}", radius: "radio" }`): «E: golpear a Guardián de
Crisálida» al acercarte. Diseño completo (combate y bestiario de 12): `mmo-browser-study/SISTEMA-DE-LUCHA-Y-BESTIARIO.md`.
- **Caja sólida sin tocar la simulación**: el valor lleva `solido: true` y `bx0 by0 bz0 bx1 by1 bz1` (m), igual que
  `objetos`; la instancia y la página rehacen las cajas solas (`solidsFrom`). Al disolverse, `solido: false` y se atraviesa.
- **Coherencia, no vida**: en Numinia las criaturas se disuelven, no mueren. `coherencia`/`coherenciaMax` vienen de la
  ficha (`bestiario.ts`: nombre, caja, radio, color y la cita del canon). A 0: `modo: "disuelta"`, evento `disuelta`, y
  `vuelve` entera a los `REAPARICION_S` (20 s; `reaparicion: 0` en el mundo = nunca).
- **El golpe** (`feature.ts`): `golpear { objetivo }` → `api.within` (radio + margen J4; si no, `aire` solo a ti) →
  enfriamiento por jugador como «tick desde el que puede» (`ENFRIAMIENTO_TICKS` 12 = 0,6 s; el segundo golpe se traga sin
  evento) → daño `DANO_BASE + rngNext % DANO_VAR` (3-5) con el PRNG del motor mezclando el tick (misma semilla, mismos
  golpes) → `golpe { objetivo, de, dano, queda }` a 40 m. Nada de trabajo cuando nada cambia: `onTick` solo mira la lista
  de disueltas pendientes.
- **La página** (`client.ts`) dibuja la criatura con el bloque de la casa escalado a su caja y pintado del color de la
  ficha (`view.place("lucha:<clave>")`), el nombre encima (`view.tag`), flash blanco 100 ms y «−N» 700 ms al golpe; el
  tinte va a gris con la coherencia. Sin partículas, sin 3D nuevo.
- **Golpe con peso (Y25) and the «reduce motion» contract** (`features/lucha/peso.ts`, presentation only: no `sim`, no fingerprint, no wire
  format, no new event). A blow you land does three things on your page: the picture holds for `PAUSA_FOTOGRAMAS` (3; always 2-5) frames
  through `view.pausa(n)` (the page skips only its draw; the 20 Hz ticks and the network go on), the creature (never the screen) flashes
  `DESTELLO_MS` (100 ms) and a low thud plays (`golpe-material`, through `view.sonido`). Only YOUR blow pauses; other people's blows
  flash and thud but never stutter your picture. A flash never repeats more than `DESTELLOS_POR_S_MAX` (3) per second, however many
  blows, abilities and lunges land. Inside a headset (VR/AR) there is no pause.
  - **The switch** is the engine setting `accesibilidad.menosMovimiento` («Reducir movimiento»): its default follows the system's
  `prefers-reduced-motion` (`menosMovimiento` capability, updated live) and the person may force it. A feature reads it with
  `view.movimientoReducido?.()` on every use (pull, never cache). With it on: no pause, no flash, no shake, no vignette. What stays: the
  «−N» text, the announcement (`Golpe: −{dano}, le quedan {queda}.`) and the sound, so a blow is never left without a signal.
  - **Contract for the next ones** (L5 camera shake and vignette, Y26 local acknowledgement): ask `view.movimientoReducido?.()` or
  `crearPeso({ reducido, enXR })` before moving anything that is not the person's own input; never add an event for it. The verb the
  juice serves is «golpear»; other verbs get no extra shake.
  - Tests: `test/lucha-peso.test.ts` (both switch positions, the burst limit, the live change, text/announcement/sound always present).
- **Cooldown you can see (page only)**: the three ability slots (`apps/plaza/combate.ts`) darken when the server confirms YOUR use
  (your own `habilidad` event; never on asking, so «aire», no Carga or a refusal start nothing) and a shade drains top to bottom over
  the table's `enfriamiento` (one CSS transition, no per-frame work), with the seconds left in digits (refreshed ≤ 10/s and only while
  something cools). The slot's spoken label adds «Recargando, N s». Pressing it meanwhile sends nothing and says «X se está recargando
  (N s)» at most once a second (`REPETIR_RECARGA_MS`); in the last `MARGEN_ENVIO_MS` (100) the page asks anyway and the server decides,
  because its clock runs up to a tick behind. With «reduce motion» the shade stays still and the digits count. Agents read the same
  thing with `lucha.enfriamiento(cual)` (`{ restanteMs, totalMs }`). No new event, no wire change. Tests: `test/lucha.test.ts`
  («cooldown on the page»), `test/hud-personaje.test.ts` («cooldown: …»).
- **Un mundo** trae sus criaturas en `MUNDO_DIR/lucha.json` (`{ "criaturas": [{ id, especie, x, y, z, nombre?,
  reaparicion? }] }`, `features/mundo.ts`); sin fichero, el Guardián de la casa en (24, 10). Especie desconocida = se
  avisa y no se pone.
- **Muñeco de entrenamiento** (bestiario `entrenamiento: { armadura }`; especies `muneco-entrenamiento`, 0 %, y `muneco-armadura`, 40 %;
  un mundo cambia la armadura con `armadura` en su línea de `lucha.json`): solo recibe. La armadura quita `floor(golpe·armadura/100)` y
  siempre pasa al menos 1 (`trasArmadura`, `feature.ts`); no devuelve el golpe, no camina y no se disuelve (a 0 se recompone). El estado
  lleva `entrena`, `armadura` y la cuenta desde su primer golpe (`total`, `golpes`, `decimas`); tras `CALMA_ENTRENO_S` (6 s) sin golpes
  vuelve entero y `quieta`, la última cuenta sigue a la vista y el golpe siguiente empieza otra. Los eventos `golpe` y `habilidad` traen
  `absorbe`. La página enseña cada golpe como un número que sube y se apaga (`view.numero`, `packages/render/src/numeros.ts`: el mío
  blanco, el de otros gris, el crítico dorado y grande; con «Reducir movimiento» no sube), la línea del muñeco bajo su nombre (vida,
  armadura, total y por segundo) y el medidor del marco Objetivo (`apps/plaza/objetivo.ts` `medidor`). Fuera del libro del mundo: un
  ensayo no es una pelea. Test: `test/lucha-muneco.test.ts`.
- **PVE por defecto**: el objetivo es una criatura salvo que el mundo active el PVP en su `entorno.json` (`pvp` / `zonasPvp`, arriba; objetivo `p:<entidad>`); que la criatura se mueva es fila L2-L8.
- **The Estado ladder slows the person (L2, server only)**: `estados.ts` `VELOCIDAD_POR_NIVEL` = ninguno 1, desestabilizado 1 (the warning rung: HUD only), confundido 0.75, colapsado 0.5 (and cannot strike), aletargado 0 (held still, then back on the last safe spot). The walk has no speed knob (changing it would touch the shared simulation and every page's prediction), so the server freezes the person one tick out of N with `api.ordenar(e, { quieto })` (`quieto(nivel, t)`: confundido every 4th tick, colapsado every 2nd). No hit points, nothing lost. Work is zero in a world where nobody is on a rung (`escalera.size === 0`). Caveat: the page's prediction does not carry the frozen mode, so a slowed person's own screen is corrected by the server (a light rubber band); a real speed factor in the sim is the fix (L2b). Test: `test/lucha-pvp.test.ts`.

## From llms.txt: Fighting (lucha v1, L1), summary (moved verbatim)

Fighting (lucha v1, L1): features/lucha (a creature is a state entry with coherence, a mode and a solid box the simulation honours through `solido`+bx0…bz1; `golpear { objetivo }` → the server checks `within`, one blow per 12 ticks per player, damage 3-5 from the seeded PRNG, `golpe`/`aire`/`disuelta`/`vuelve`; the page draws the house block scaled to the box through view.place and flashes it). Sheets in bestiario.ts (one: Guardián de Crisálida); a world brings its own in MUNDO_DIR/lucha.json. PVE only; the creature does not move yet. Design: mmo-browser-study/SISTEMA-DE-LUCHA-Y-BESTIARIO.md.
