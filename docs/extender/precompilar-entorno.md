# Compile the environment before drawing it (H12c)

When a world's environment changes live (a builder picks another preset, a day cycle crosses a threshold, the settings menu
changes the quality tier), nothing the player sees should stop. This piece is not a feature a world switches on: it is how
the render package keeps an environment change from hitching a frame.

## Why a change hitches

three keys every lit material by a few scene-wide facts (`NodeManager.getCacheKey`, `getOutputCacheKey`, r186). When one of
them changes, **every** material of the world gets a new key and the next drawn frame links all their programs inside the
frame; on a GPU without `KHR_parallel_shader_compile` that blocks the page (0.2–2 s measured on software GL). Colours,
distances, intensities, the sun's direction and the sky's re-bakes are uniforms: they are free and never reach this piece.

| Key (`ClavesEscena`) | Changes when |
|---|---|
| `tono` | the tone curve is swapped (`entorno.tono`, the nature's atmosphere on/off) — also needs the full-screen output pass |
| `niebla` | fog switched on/off, or the atmosphere's fog node takes over |
| `luzEntorno` | the sky or an HDR file starts/stops lighting the world |
| `sombra` | the sun's shadow switches on for the first time / off |
| `fondo` | the background is a colour, a texture or nothing |
| `xr` | a headset session starts/ends |

## How it works

1. `packages/render/src/entorno.ts` calls its `alCambiarClaves` hook only when a change is **final** (end of `aplicar`, end of a
   sky bake, a file that arrived), never half-way through.
2. `claves-escena.ts` (`crearVigilanteClaves`, pure: no three, no GPU) reads the keys, compares with the last ones and, if one
   changed **after the loading screen came down**, calls `alCambiar(motivos)` once.
3. `index.ts` answers like it does for a new light set (`luzCambiada`): the draw loop holds the **last picture** from that
   very frame (the hold starts synchronously, so the frame that follows in the same task cannot be the one that links), the
   world is compiled for the new state with `compileAsync` (`compilarMundo`: the visible scene, the hidden lote cells, the
   name plates) and, when the tone curve changed, the output pass for the new curve (`salida-tono.ts`; the quad is not in
   the scene, so `compileAsync(scene)` never sees it). The hold ends when everything is linked, or after `ESPERA_MAX_MS`.
4. `view.busy()` stays true during the hold so the page keeps ticking and draws the new state the moment it ends.

Before the loading screen comes down nothing is held: the loading work compiles for what it finds.

## Checking it

- `view.compiles()`: `tardias` (pipelines linked inside a drawn frame after loading: must stay 0), `claves` (`avisos`,
  `ultimoMotivo`, current `firma`).
- `view.precompilarEntorno(false|true)`: switch it off and on to measure what it removes. `view.salidasPreparadas()`.
- `test/claves-escena.test.ts`: the decision, no GPU.
- `tools/e2e-piernas/entorno-cambio.mjs` (slow leg, own server; `node tools/e2e-piernas/entorno-cambio.mjs`): six live
  changes (tone, fog off/on, three sky kinds) in a fresh page with the pre-linking OFF and another with it ON; prints late
  compiles and the longest frame gap of each change. Passes when ON has no late compile of a world material and spends less late-compile time than OFF (the sky's own bake and the already-linked output pass are listed, not counted).

## Limits

- The sky bake for the light (`PMREMGenerator.fromScene`) renders the sky in its own pass: a **first** bake for a sky kind
  can still link the sky's own material inside that pass. It is not a world material and it is not held.
- A key is the kind (none/fog/node…), never a value: changing the fog's colour or distance, or the sun's height, costs nothing here.
- Software-GL gaps depend on the machine's load; real GPUs link far faster. The counter of late compiles (`tardias`) does not.
