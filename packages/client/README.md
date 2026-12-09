# client

Session on the player's side: prediction of the own avatar (height and jumps included, J2), interpolation of others (150 ms in the past), reconnection to the server URL.
Also the settings registry and the device capabilities (N2): `ajustes.ts` keeps what the person chooses (versioned local
storage, per device or per world), picks defaults by device tier and capability, applies them through functions the page
attaches, and reads a world's JSON; `capacidades.ts` reads what the device can do into one flat object; `ajustes-motor.ts`
lists the engine's own settings; `densidad.ts` (U20) is the density dial's table — which panel shows at Mínimo/Normal/Completo and when (`siempre`/`al_cambiar`/`bajo_demanda`), and (U3) where each one sits (`caja`) and its glass; `reloj.ts` is the clock beside the minimap (format, local/UTC); `cada-visible.ts` (HID1) is `setInterval` for repaint timers that is cleared while the page is hidden and comes back with one immediate run (never for network keep-alives or XR/voice timers). Recipe: `docs/extender/anadir-un-ajuste.md`, `docs/extender/anadir-una-capacidad.md`.

- **Does not:** Drawing; it never touches three.js or the DOM beyond a location object (settings: the page passes the storage and the browser globals).
- **Depends on:** core, schema, ecs, sim, net, feature (rule: `tools/layers.json`)
- **Tested by:** `test/engine.test.ts`, `test/salto.test.ts`, `test/ajustes.test.ts`, `test/densidad.test.ts`, `test/marcos.test.ts`; browser: `tools/auto.sh e2e` (`tools/e2e-piernas/salto.mjs`, `tools/e2e-piernas/ajustes.mjs`)
- **Main API:** `ClientSession` (`tick(mx, mz, buttons?)` with `BTN_JUMP`/`BTN_RUN` from sim; `selfPosition(alpha)` → `{x, y, z, speed, grounded}`; `remotePositions()` → `{id, x, y, z, speed}`: `y` = height of the feet in metres, `speed` = horizontal m/s, ≈4 walking, ≈8 running), `serverUrl`, `INTERP_TICKS`; settings: `crearAjustes` (`declarar`, `aplicarMundo`, `alAplicar`, `aplicarTodo`, `get`, `set`, `forzar`, `restablecer`, `lista`, `grupos`, `alCambiar`), `AJUSTES_MOTOR`, `leerTextoGuardado`; capabilities: `leerNavegador`, `crearCapacidades` (`poner`, `agregar`, `describir`, `alCambiar`), `nivelAparato`
- **The tick burst's cap (E2E3, `src/rafaga-ticks.ts`, pure, `test/rafaga-ticks.test.ts`):** `crearRafagaTicks` (`rellenar`, `tomar`, `fichas`), `RAFAGA_MAX_TICKS` (5): a token bucket on the wall clock that decides how many 20 Hz input ticks the page may run back to back after a stall; always ≥ 2 below the server's `MAX_QUEUE`, so a catch-up never makes the server drop moving inputs (which showed as 0.1 m «corrections»).
- **The movement wheel's arithmetic (J7b, `src/rueda.ts`, pure, `test/rueda.test.ts`):** `porcionDe` (direction → one of 8 slices, 0 at the top, clockwise; dead zone), `centroDe`/`trazoDe` (drawing), `siguiente` (arrows skip empty slices), `anillos` (rings of eight), `leerFavoritos`/`alternarFavorito` (the saved favourites, checked), `esToque` (G tapped or held).
- **The map's arithmetic (J5, `src/mapa.ts`, pure, `test/mapa.test.ts`):** `proyectar`/`desproyectar` (north-up or turned), `rumbo`/`enPalabras` («al noreste, a 23 m»), `lado`, `crearLimitador` (redraw only on change, ≤ 5/s), `crearRegistro` (marker kinds; card roles → kinds), `reunir` (sources), `cercanos` (the HTML twin's rows), `firma`.

## Details moved from llms.txt

These clauses were in the one-line `llms.txt` bullet for this package and are kept here verbatim.

- the game features' client runtime.
