# Crowd test page (`apps/plaza/crowd.html`)

A dev-only page (not in the build, like `materia.html`) that draws N walking robots two ways, so their cost can be compared:

- `full`: every robot is a real skinned model with its own skeleton (what a near avatar costs). Capped at 200.
- `vat`: the walk is baked once into a texture and all robots are ONE instanced draw call.
- `mix`: the first 20 are full, the rest baked (near and far people together).

```
npm run dev   →   http://127.0.0.1:5173/crowd.html?n=1000&modo=vat&backend=webgl2
```

| Parameter | Values | Default |
|---|---|---|
| `n` | 1–5000 (meant for 50 / 200 / 1000 / 2000) | 200 |
| `modo` | `full` `vat` `mix` | `vat` |
| `backend` | `webgl2` `webgpu` | auto |
| `calentar`, `medida` | seconds of warm-up and of measurement | 2, 5 |

A bad value is corrected and the correction is written on the HUD, never silent. The HUD (Spanish) shows fps, frame time p50/p99, CPU ms (move the robots + `render()`), draw calls, triangles and backend.

The automatic measurement (warm-up, then the measured seconds) ends in `globalThis.__crowd.result` (`cuadroMs`, `cpuMs`, `drawCalls`, `triangulos`, `backend`, `gpu`, `software`, `nota`); `globalThis.__crowd.errores` holds every console, page or shader error. When the GL renderer is a CPU rasteriser, `software` is true and the numbers are **not a GPU number**; a masked renderer string cannot be told apart, so only a run on a real device counts.

Pure parts (parameters, split between kinds, percentiles, HUD text): `apps/plaza/crowd-logica.ts`, tested by `test/crowd-pagina.test.ts`. Browser check: `E2E_VITE_PORT=5174 node tools/e2e-crowd.mjs` (own vite, chromium + firefox, n=50 in all modes without errors, `vat` with 1,000 robots ≤ 10 draw calls). No gate: it needs a GPU to mean anything.
