---
"numinia-engine": patch
---

## 2026-12-05 09:00 · movimiento · El nombre de la marcha ya no parpadea · hecho
- Qué: al arrancar a correr, el nombre del paso (andar, trotar, correr) saltaba de correr a trotar y otra vez a correr en unos 30 ms, por un salto de velocidad al terminar el arranque. Lo mismo al pasar por el empate entre dos pasos. La mezcla dibujada no cambia; solo el nombre y lo que depende de él.
- Cómo: `mezclaMarcha(..., previo)` mantiene el nombre anterior hasta que otro lo supera en 0,15 (`DOMINANTE_HISTERESIS`); la ventaja del arranque (`ARRANQUE_MS`) se apaga poco a poco en vez de cortarse. Pruebas en `test/marcha-mezcla.test.ts`.
- Consumo: n/d (subagente).
