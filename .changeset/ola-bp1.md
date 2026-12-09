---
"numinia-engine": minor
---

## 2026-12-05 20:10 · red · Un móvil con mala conexión ya no llena la memoria del servidor · hecho
- Qué: antes el servidor mandaba cada instantánea a cada conexión sin mirar si su socket la estaba vaciando; con un enlace malo, la biblioteca de WebSocket iba apilando instantáneas (10 Hz × hasta 50 vecinos) en la memoria del servidor sin límite. Ahora cada ronda se mira cuánto retiene el socket (`Transport.buffered()`, en el servidor `ws.bufferedAmount`): si pasa de 64 KiB no se le manda esa instantánea (las instantáneas no son fiables y manda la más nueva), y si pasa 10 s seguidos por encima se corta con el código nuevo 4007 (`CIERRE_LENTO`; se apunta como motivo `lento` en `cierres`). Lo que no es instantánea (bienvenida, estado, voz) nunca se retiene; la simulación y la huella (`7e630965`) no se enteran.
- Números: `/metrics` trae `snapshotsSaltados` y `cierres.lento`; `/metrics.prom` trae `numinia_snapshots_skipped_total` y `numinia_connections_closed_total{motivo="lento"}`. Los topes (64 KiB, 10 s) son estimados, no medidos; se mueven con `startServer({ bufferMax, atascoMs })`. `test/contrapresion.test.ts`: transporte falso con `buffered()` a mano y un servidor real con tope −1 (siempre por encima).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/bp1`.
- Siguiente: medir con un cliente real que no lee (túnel con límite de ancho de banda) para sustituir las cifras estimadas por medidas.
