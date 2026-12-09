---
"numinia-engine": minor
---

## 2026-12-08 12:40 · métricas · las entradas de movimiento descartadas, en /metrics · hecho
- Qué: cuando la cola de un jugador (`MAX_QUEUE` = 8) se llena, el servidor tira la entrada más vieja; esa cuenta moría con la conexión y no salía a ningún sitio. Ahora `Instance.entradasDescartadas` es un total desde el arranque, y `/metrics` trae `entradas: { descartadas, porSegundo }` (ritmo en ~10 s, `TasaWindow`) y `/metrics.prom` trae `numinia_input_dropped_total` y `numinia_input_dropped_per_second`. Solo totales: no dice de quién. Campo nuevo y aditivo: el esquema sigue en `metrics@1`, sin cambio de formato ni de huella.
- Números: `test/entradas-descartadas.test.ts` (3 pruebas; WebSocket real: una ráfaga de 40 entradas deja ≥ 20 descartadas y el total sobrevive a la conexión); medido en banco, no en mundos reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `ola/met1`.
- Siguiente: ponerle una alerta en Grafana a un ritmo sostenido distinto de 0 (docs/MEDIDAS.md, «Entradas de movimiento descartadas»).
