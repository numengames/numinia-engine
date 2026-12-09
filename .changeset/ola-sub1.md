---
"numinia-engine": minor
---

## 2026-12-08 08:30 · subidas · Cupo de subidas por identidad · hecho
- Qué: una identidad de invitado ya no puede llenar el tope de todo el servidor. `SUBIDAS_POR_PERSONA_MB` (128 MB, `packages/net/src/ficheros.ts`): un PUT que lo pasaría recibe 507 con el tope y lo usado (en español e inglés). La suma por identidad se rehace de `subidas.jsonl` al arrancar (solo ficheros que siguen en disco, cada uno una vez) y un trazo barrido por no colocarse devuelve sus bytes. Lo repetido no cuenta para quien lo repite. Primer trozo de H9b; falta borrar lo que nadie usa (necesita el estado de los objetos) y el cupo por rol (H3).
- Números: `limits.json` `upload_per_person_max` = 128 MB, medido por `test/subidas.test.ts` (3 pruebas nuevas o ampliadas). Huella de la simulación y formato sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `ola/sub1`.
- Siguiente: H9b: borrar los ficheros subidos que ninguna cosa usa; cupo por rol cuando llegue H3.
