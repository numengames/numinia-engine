---
"numinia-engine": minor
---

## 2026-12-03 22:12 · misiones · Las misiones cuentan aciertos y fallos de las preguntas y la tarjeta final dice qué repasar (P17) · hecho
- Qué: un nodo de conversación con una opción `avanzar_paso` y alguna opción para equivocarse es una pregunta; el servidor cuenta, por intento de la misión, `preguntas`, `aciertos_primera` y `respuestas_erroneas` (en `cuenta` y en `libro()[i].cuenta`, solo una vez usados; un intento nuevo los pone a cero). Campos opcionales nuevos: `tema` en un paso (materia que repasar, 1–40 bytes) y `"neutra": true` en una opción (no cuenta como fallo). La tarjeta de la evaluación (P13) suma los fallos por `tema`, enseña como mucho 3 («Para repasar: …») o «Todas a la primera», y el `resumen` de una línea lo incluye. Solo lo ve el propio alumno: ningún informe con nombres.
- Cambio: minor. Plugs de misiones v13 (`preguntas`, `aciertos`, `falladas` en `mision`; fila `repaso` en `evaluacionFila`; `resumen` hasta 320 bytes). Lo guardado: `fallos` (como mucho 24 pasos en total) y `repasar` (3 materias por tarjeta); `recortar` los quita antes de pasar los 4 KB del almacén. Sin preguntas, no cambia nada de lo que se guarda ni se envía.
- Siguiente: H2 (totales de clase sin nombres, sobre esta base) y H3 (`tema` y `evaluacion` en el contenido de las misiones del Cosmos).
