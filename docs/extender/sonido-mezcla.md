# Sound mix: notices volume, mono, and reading the graph (V6, part 1)

Three things live in Settings → Sound and apply to the one audio graph (`packages/render/src/audio/nucleo.ts`):

- **Notices** (`sonido.avisos`, 0–100 %, default 100): the volume of the `interfaz` bus, which carries the house's
  notices (confirmations, errors, quest and adventure sounds). It is its own slider, apart from **Effects**: turning
  effects down to 0 leaves notices where they were. It never goes under the accessibility floor (`SUELO`, 20 %), so a
  notice can always be heard.
- **Mono sound** (`sonido.mono`, off by default): the master is folded to one fixed channel before the limiter, so a
  sound on the right reaches both ears the same. For people who hear with one ear or through a single speaker.
- Both are saved per device (like every engine setting), applied before anything sounds, reachable with the keyboard
  (O → Settings → Sound, Tab, arrows / Space), have a label and a description for screen readers, and the status line
  says the new value. Agents use `__numinia.ajustes.get/set("sonido.avisos" | "sonido.mono")`.

## Reading what the graph holds

`__numinia.audio` (read-only, for agents and browser checks):

| Call | Returns |
|---|---|
| `ganancias()` | `{ grafo, volumen: { <bus>: gain 0–1 }, salida: "mono" \| "estereo", canales }`, read back from the Web Audio nodes (not from the requests). Builds nothing: before the graph exists `grafo` is `false` and `volumen` is empty. |
| `estado()` | The core's state (context, ducking, pauses, requested volumes, `mono`). |
| `preparar()` | Builds the graph (it is lazy) and returns `ganancias()`. |

Gains move with a short time constant, so a check should wait until the node reads the expected value
(`tools/e2e-piernas/sonido-mezcla.mjs` does).

## Tests

`test/audio-mezcla.test.ts` (graph shape, mono, notices volume and floor, `ganancias()`); browser leg
`tools/e2e-piernas/sonido-mezcla.mjs` (chromium + firefox: keyboard path, node values, reload, floor, reset).

Not here yet (later parts of V6): the beacon's step-by-step guidance (V9).

## Part 2: head, source cap, accessibility first, hidden tab

- **One voice pool per page** (`voces()` in `voces.ts`). The catalogue door, the one door `sonar()` and the media all use it, so
  the device's cap holds for everything that sounds (before, each user could build its own pool).
- **Cap by device tier**: the page puts the tier (A–D) on the core (`nucleo.aparato(n)`, from the same `nivel` the rest of the
  page uses) and the pool reads it: `limits.json` `audio_sources` A32 · B16 · C8 · D4 (still `estimated`).
- **Accessibility first**: a source is *accessible* when it goes through an immune bus (`interfaz`, `voz-gente`,
  `voz-lector`) or when its caller says `accesible: true` (the beacon does). An accessible source is never set aside before one
  that is not (`BONO_ACCESIBLE` in the ranking); among accessible ones, priority-by-distance as before. Long beds and music
  cannot take the last `RESERVA_ACCESIBLE` places (A4 · B3 · C2 · D1), so a notice or the beacon always finds room.
- **The pool follows the head**: `oyente.ts` writes the head pose to the `AudioListener` every frame (in VR, from the viewer
  pose) and tells the pool (`alMoverCabeza`); priority-by-distance and the HRTF share count distances from there. The
  share is redone only when the head moved `CABEZA_PASO_M` (25 cm), with no allocation per frame.
- **Silent when hidden**: the core is suspended while the tab is hidden (`pausas` has `pagina`); now the pool also starts
  nothing then (`reproducir` returns `null`, counted in `ocultas`), the head does not redo the share, and the beacon does not tick.
- `__numinia.audio` also has `voces()` (the pool's state: tier, cap, who sounds, who is set aside, `accesible`, `ocultas`),
  `fuente({id, bus, prioridad, accesible, posicion, segundos, bucle})` (a silent source through the same pool) and `silenciar()`.

Tests: `test/audio-tope-accesible.test.ts` (cap by tier, accessibility first, reserve, head, hidden tab, one pool, beacon);
browser leg `tools/e2e-piernas/sonido-fuentes.mjs` (chromium + firefox, simple beacon on).
