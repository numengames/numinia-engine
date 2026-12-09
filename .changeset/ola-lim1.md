---
"numinia-engine": patch
---

## 2026-12-05 20:06 · límites · limits.json y el código dicen lo mismo, comprobado · hecho
- Qué: una prueba nueva (`test/limites-codigo.test.ts`) lee 75 constantes del código (tick, snapshots, sólidos, aforo, topes de apps y de misiones, voz, chat, luces, partículas, fps y resolución por clase de aparato…) y las compara con su fila de `limits.json`; si una cambia sola, la prueba falla y dice cuál. 27 filas que decían `estimated` pero son una constante pasan a `config`, con su fichero al principio de `source`.
- Números: 75 filas comprobadas contra el código (0 valores corregidos: ya coincidían); 27 filas `estimated` → `config`; ningún número cambia. El servidor exporta `SNAPSHOT_EVERY` y `SAMPLE_MS` (antes eran literales 2 y 1000).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/lim1`.
- Siguiente: las filas `estimated` que quedan necesitan un aparato o una medida (no hay constante): se miden aparte.
