---
"numinia-engine": minor
---

## 2026-12-08 03:30 · herramientas · muchas IAs en un mundo: receta repetible y primer número medido (M-12) · hecho
- Qué: `tools/enjambre-ia.ts` mete N IAs en un mundo por la misma puerta que cualquier IA de fuera (`PuenteMundo`, sin
  navegador ni modelo): cada una con su clave, su billete `a2` y su cerebro de eco guionizado (mirar → andar → decir, una
  acción cada 2–5 s, con semilla, así que la prueba se repite). Arranca su propio servidor en un mundo desechable (o apunta
  a uno preparado con `--preparar`) y da un JSON: tick p50/p99, bytes por IA y segundo (servidor y IAs), fallos y avisos
  de si la medida es del motor o de la máquina. Página: `docs/extender/enjambre-ia.md`.
- Números (PC de desarrollo, compartido, núcleos 6–7 para el servidor y 8–9 para las IAs, ventana de 30 s, no van a
  `limits.json`): 50 IAs → tick p50 0,83 ms, p99 2,21 ms, 3,46 kB/s por IA, 0 fallos; 200 IAs → p50 3,49 ms, p99 9,05 ms,
  4,03 kB/s por IA, 0 fallos. Dos pruebas de 200 con el servidor en un núcleo compartido dieron p99 ≈ 50 ms y salieron
  marcadas «no fiable» (espera de CPU 34 %). 5 pruebas nuevas de las partes puras (`test/enjambre-ia.test.ts`).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramienta nueva, nada que deje de funcionar). Commit: rama `ola/ia6`.
- Siguiente: repetir con más de 200 IAs partiendo la generación en procesos, y con IAs que construyen.
