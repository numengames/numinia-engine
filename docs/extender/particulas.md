# Particle emitters as a file (H8b): `particulas@1`

A world brings its own emitters in `aventura/particulas/<id>.json`, one file per emitter. The file says what an emitter
looks like and how it moves, with the same knobs as the engine's built-in flames, sparks, smoke and dust
(`packages/render/src/particulas.ts`, `EmisorDef`). **This slice is the format, its checker and an example**; the
loader returns plain data (`leerEmisores`), and wiring an emitter file to a thing in the world comes next.

- Schema and loader: `packages/schema/src/particulas.ts` (`leerParticulas` for one file, `leerEmisores` for the folder).
  Pure, never throws; every problem is a line `particulas/<file>.<field>: what to write`.
- Check a world: `node tools/aventura.ts <world>/aventura` lists the emitters and each problem.
- Travels with the world: `aventura/particulas/` goes into the world zip like every other adventure folder.
- Example: `plantillas/tabletop-rpg-room/aventura/particulas/brasas.json` (embers rising from a fire).

## The file

```json
{ "formato": "particulas@1", "id": "brasas", "nombre": "Embers",
  "forma": "cono", "radio": 0.3, "ritmo": 14, "vida": [1.2, 2.4], "velocidad": [0, 1.1, 0], "dispersion": 0.5,
  "tamano": [[0, 1], [1, 0.2]], "tamanoMax": 0.06, "giro": [0, 0],
  "color": [[0, 1, 0.8, 0.4], [1, 0.9, 0.25, 0.08]], "alfa": [[0, 1], [0.7, 0.8], [1, 0]],
  "mezcla": "aditiva", "gravedad": -0.2, "viento": 0.5, "vagar": 0.6 }
```

| Field | Meaning | Range |
|---|---|---|
| `formato`, `id` | `"particulas@1"`; the id is the file name (`brasas.json`), lowercase, digits, hyphens (1–32) | |
| `nombre` | optional label, plain text | 1–60 bytes |
| `forma` | where they are born: `punto`, `esfera`, `cono` (`radio`) or `caja` (`caja` = [w, h, d] m) | |
| `ritmo`, `rafaga.cada` | particles per second; or all together every `cada` s | 0.1–200; 0.1–60 |
| `vida` | [min, max] seconds of life | 0.05–30 |
| `velocidad`, `dispersion` | m/s at birth, plus a random spread | ±30; 0–10 |
| `tamano` + `tamanoMax` | size over life (× `tamanoMax` m) | curve 0–10; 0.005–5 |
| `giro` | spin [min, max] rad/s | ±20 |
| `color`, `alfa` | colour `[age, r, g, b]` (0–1) and opacity `[age, a]` over life, age 0 = born, 1 = dies | ≤ 8 keys, ordered by age |
| `mezcla` | `aditiva` (light that adds, fire) or `normal` (smoke, dust) | |
| `gravedad`, `viento`, `vagar`, `suave` | m/s² (up positive); 0–1 wind push; wander; soft-edge | ±20; 0–1; 0–5; 0–1 |

## Limits

- Live particles of one emitter = `ritmo × vida max`; the file is refused above `PARTICULAS_MAX` = 2000, the best tier's
  `particles_per_emitter` in `limits.json` (`test/particulas-fichero.test.ts` keeps them equal). Each device tier then
  cuts further when it draws (`calidad.ts`: phones get 300 or 120), so a file never costs a phone more than its tier.
- A file is at most 8 kB and carries numbers and words from closed lists only: no code, no urls, no models.
- Built-in flames, sparks, smoke and dust load as files (a test checks it), so nothing the engine draws is out of reach.
- Pruebas: `test/particulas-fichero.test.ts`.
