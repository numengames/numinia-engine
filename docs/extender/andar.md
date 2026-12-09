# Walking: a real walk, and a blend of the three loops

A body that walks must read as walking, and a walk and a run must look different at a glance. The house has three
locomotion loops (`andar`, `trotar`, `correr`, `activos/animaciones/*.vrma`) and one rule for drawing them.

## The numbers (measured: `tools/vrma/medir-paso.mjs`, `tools/vrma/medir-ual.mjs`)

| Loop | Planted-foot pace | Step | Notes |
|---|---|---|---|
| `andar` (`Walk_Loop`) | 0.79 hip heights/s = 0.72 m/s for a 0.907 m hip | 0.48 m, 90 steps/min | a calm walk, heel strike, one foot always down |
| `trotar` (`Jog_Fwd_Loop`) | 2.92 hip heights/s | long, flight phase | hips rise and fall 24 cm per step |
| `correr` (`Sprint_Loop`) | 3.87 hip heights/s | flight phase | |

No other UAL1 or UAL2 clip is a faster walk (`Walk_Formal_Loop` has the same pace; `Walk_Carry_Loop`, `Zombie_Walk_Fwd_Loop`
are character walks). A walk loop played faster than ~1.3× its own pace reads as a jog, and a jog slowed down reads as a
walk in slow motion: that was the old walk (sim 3 m/s).

## What the sim does

The house walk is **2 m/s** (`SPEED`, sim format 8; it was 1.6 in formats 6-7), the run **6 m/s** (`RUN_SPEED`). A world may set its own pace (`movimiento` in `entorno.json`).
Half a touch stick walks (no run flag), the edge of the stick runs, and in between the speed rises smoothly (`PALANCA` in `packages/client/src/ritmo.ts`).

## What the page does (`packages/render/src/marcha-mezcla.ts`)

`mezclaMarcha(speed, hips, natural, duration)` gives, per frame, the weight of each loop and one shared **cycle rate**:

- up to the stroll's own fastest (1.3× = 0.94 m/s) it is the pure stroll loop (`andar`);
- from there the brisk walk (`brioso`, a captured clip of 1.81 m/s, CC BY 4.0: see `activos/animaciones/LICENCIAS.md`) takes over by a smooth crossfade and carries the house walk (2 m/s) cycled at 1.15× at most (`BRIOSO_RITMO_MAX`); a catalogue without it keeps the stroll all the way;
- up to the house walk (2 m/s) the jog is mixed in up to 8 % (`ANDAR_TROTE_MAX`; more shows a flight phase);
- from there to a jog (3.3 hips/s) and a run (4.4–6.6 hips/s) the weights move smoothly, with no pop (tested at every 0.01 m/s).

All loops advance by the **same phase**: at phase 0 each is at its left heel strike (`FASE_TALON`, measured), so legs never fight and feet do not skip.
`avatares.ts` plays the four actions with `timeScale 0` and sets their `time` from the phase each frame; leaving the gait (stop, jump, a move) fades every loop of the mix out.

On top of it (`avatares-politica.ts`, `avatares-vrm.ts`): arms held 15° in, a steadied head, soles kept out of the ground, the jog's bounce squeezed where it
is drawn, and a lean of the spine (≤ 5°) forward into a start, back into a stop and into a turn. All of it fades with a non-gait clip and is off with reduced motion
(`inclinarMeta`, `ladearMeta`).

## Tests

`tools/vrma/medir-mezcla.mjs` measures the blend at a speed (flight %, planted-foot slide, steps a minute; no browser); `test/marcha-mezcla.test.ts` (speed → weights and rates inside the clamp, no pop, shared phase, lean), `test/movimiento-mundo.test.ts`
and `test/ritmo.test.ts` (house speeds, touch stick). Frame sheets: `tools/vrma/medir-ual.mjs` measures; the sheets of the change are in the diary entry.

## Settings: «Walking and running» (`controles.ritmo`)
One per-device choice, saved by the settings panel and applied live: `pasear` (stroll, ~1 m/s in the house world), `normal` (walk 2 m/s; the default: you run only by holding Shift, pushing the touch stick to its edge or clicking the gamepad stick), `trotar` (jog, half way to the run) and `correr` («Always run»: you run all the time and Shift, or the gamepad stick click, walks instead; `ritmoConTecla` in `packages/client/src/ritmo.ts`). The id and the four values are stable (they are what is stored). Its description and note give the house speeds; each world may set its own (`movimiento` in the world's data). `test/ritmo.test.ts` pins the values, the default, the Spanish names and the text limits.

## Stairs: feet on the treads (MOV1)

The simulation lifts a body onto a step when its 0.35 m footprint touches it, and lets it down when the footprint has left it (`groundHeight`), so on a stair
the body is up to a footprint's width early going up and late going down. The page draws the avatar where its CENTRE stands (`punto` of `crearSueloTerreno`:
the walkable mesh exactly under a point): the body is brought down by that difference, at most `CAIDA_MAX_M` (15 cm), at once, and rises through the step at
`CAIDA_SUBE`; each sole is judged against the surface exactly under it, so the foot that reaches up goes onto the tread; and a foot the clip has planted
(`metaPie`) is brought down onto a tread lower than the floor the clip was authored for (the trailing foot going up). Client only: the simulation is untouched.
`test/escaleras-qa-range.test.ts` proves with the real simulation that the four staircases of the QA range are climbed and descended;
`test/pies-escaleras.test.ts` measures the feet (`tools/medir-pies-cuestas.ts`, field `flota_gt3cm_pct`).

### Running on stairs (MOV1B)

A run's stride has a flight phase (both feet off the ground) that belongs to the clip; it is not closed here (that would take scaling the playback), so a run is
judged in its SUPPORT phase: a frame where some foot is in stance (its ankle moves less than a quarter of the body's speed between the neighbouring frames;
fields `apoyo_*`). The stance foot is brought down onto the tread (`PIE_BAJAR_MAX_M` 0.5 m, `PIE_BAJA_PIE` 500 /s) and, after the hip is lowered, `ajustarPies`
looks at the pose as it really is and raises what is still under the surface, so no sole goes through a step edge. Measure with `--desfases 0,0.1,...,1.2`
(start the run further back so the stride meets the stairs at different phases; the frames are pooled).

A short-legged avatar (the Polybot) can reach the knee limit (`RODILLA_MAX_RAD`) before the lowered foot is back on the tread's edge (the ankle came 1.7 cm short on the
35 cm stairs). `ajustarPies` measures how far the ankle really rose and adds the shortfall to the body lift (`aj.cuerpo`), so no sole goes deeper than 0.5 cm into a surface for any of the four avatars (`test/pies-escaleras.test.ts`, Polybot test).
