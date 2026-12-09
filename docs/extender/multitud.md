# The far crowd, baked (A4 part 1)

In the plaza, people beyond a distance are drawn as **baked figures**: the walk of the house robot is baked once into a texture (A1 `crowd.ts`, normals from A3) and all of them are **one instanced draw call**. Near people keep their full avatar. Off by default: add `?multitud` to the plaza URL.

| Piece | File | What it does |
|---|---|---|
| Policy (pure, tested without a GPU) | `packages/render/src/multitud-politica.ts` | `MULTITUD` numbers per device class, `frenarCambios` (dwell), `repartirHorneados` (who is baked), `hayQueCargar` |
| Full side | `packages/render/src/avatares.ts` (`multitud` option) | the cap and the distance of full avatars are lowered to the class numbers; a person enters or leaves the full set at most once per second |
| Baked side | `packages/render/src/multitud.ts` | lazy: loads and bakes the model only when enough people are not full; one instance per person |
| Wiring | `packages/render/src/index.ts` (`multitud` option of `createView`, `view.multitud()` to read the state) | capsules of the baked people are hidden, nobody is drawn twice |

## Rules

- **The device class decides**, never the browser's name: `claseMultitud({ mobile, xr })` → `escritorio` / `visor` / `movil` (the same three as `cupoVRM` / `distanciaVRM`). Numbers are in `MULTITUD` and are *estimated* until the GPU bench (A2) re-sets them. They only ever lower what the J1 / J14 caps allow.
- **Nobody disappears.** Each person is exactly one of: full avatar, baked figure, capsule. Until the baked crowd is ready (or if its load fails) the far people stay capsules; past `horneadosMax` the farthest stay capsules.
- **No popping.** A person changes between full and not-full at most once per `PERMANENCIA_MS` (1 s); someone met for the first time enters at once (an arrival, not a pop). A person who leaves the world frees their place at once.
- **A quiet plaza pays nothing.** The switch is one boolean; the model, the bake and the shader load (lazy `import()`) only when `hayQueCargar` says enough people are not full avatars.
- A baked figure stands still (the walk is frozen) when its person does not move; its feet follow the person's height.

## Accessible path

The baked figures are a drawing of people the accessible layer already knows (state card, `spoken` names, chat, the agent's view): nothing is added to the world, so there is no new verb or event. The text a screen reader or an agent gets is the same as with capsules.

## Check

- Unit: `node --test --experimental-strip-types test/multitud.test.ts` (policy, dwell, a 60 s simulation of 300 walking people: no one pops twice within a second, no one vanishes or is drawn twice, caps hold).
- Browser: `BASE='http://127.0.0.1:5174/?webgl2&server=ws://127.0.0.1:8792' node tools/e2e-piernas/multitud.mjs` (60 people beyond the full distance → baked, census does not grow with them; without `?multitud` the crowd stays asleep).
- Numbers: `docs/FICHA-TECNICA.md`, section «Multitud horneada (A4)».
