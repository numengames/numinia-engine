# Solid things over the cap (SOL1)

The simulation honours at most `SOLIDS_MAX = 512` solid things (`packages/sim/src/index.ts`). They are the first 512 **in key order**
(`solidsFrom`), not the nearest ones. A world with 600 solid things used to have 88 walls people walk through, and nothing said so. Nothing
about which boxes are kept changed: this piece only makes the loss visible. The cap itself (and choosing the nearest solids) waits for
the solids grid and an owner decision.

## Where it shows

| Surface | What | Where |
|---|---|---|
| Sim | `contarSolidos(values)`, `solidosFueraDeTope(values)`: pure counts over the shared state (same rule as `solidsFrom`) | `packages/sim` |
| Instance | `solidosTotales`, `solidosPerdidos`: recounted only when a solid changed (the same moment the boxes are rebuilt) | `packages/instance` |
| `GET /status` | `solidos`, `solidosPerdidos` (public, additive) | `packages/server/src/server.ts` |
| `GET /metrics` | `solidos: { total, perdidos, tope }` (schema stays `metrics@1`, additive) | `metrics.ts` |
| `GET /metrics.prom` | gauges `numinia_solids`, `numinia_solids_lost`, `numinia_solids_cap` | `metrics.ts` |
| Server log | ONE line `[solidos] N solid things are beyond the 512 …` per change of the number, at most one per 10 s; one more when it is back to 0 | `solidos-aviso.ts` |
| A builder (`objetos`) | event `aviso { motivo }` after an `ajustar` that makes a thing solid, or a `duplicar` of a solid thing, when the world's things now exceed the cap. The change still lands (nothing is refused); the text is in the world's language | `features/objetos` |
| World check | `node tools/aventura.ts <world>/aventura` prints `⚠ …` when `<world>/datos` saves more solids than the cap (a warning, exit code unchanged) | `packages/server/src/solidos-mundo.ts` |

The sentence is the same everywhere: «N solid things are beyond the 512 the simulation honours; people walk through them. Remove solids or
mark decorations `colision: ninguna`.»

## What is not done

- `deshacer`/`rehacer` can bring a solid back without a notice (the log line and `/status` still tell).
- The `objetos` notice counts that feature's things; the server counts every feature's solids.
- The page's own prediction uses the same `solidsFrom`, so it also drops the same solids (it agrees with the server).
