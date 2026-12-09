---
"numinia-engine": patch
---

## 2026-12-06 00:50 · realidad virtual · La dirección de la palanca en VR, en una función pura con pruebas · hecho
- Qué: el ajuste «Dirección al andar en VR» (`controles.modoMovimientoVR`: mirada por defecto, mando, cuerpo) ya existía y funcionaba (MVL1); lo que faltaba era una prueba. La cuenta que convierte el empuje de la palanca en movimiento del mundo sale de `vr.ts` a `packages/render/src/vr-direccion.ts` (`rumboDeYaw`, `aplanar`, `rumboVR`, `empujeEnMundo`), sin three.js. «Según la mirada» hace la misma cuenta de antes; si falta la posición del mando (o del cuerpo) se cae a la mirada, y si la mirada apunta recta arriba o abajo, al cuerpo (antes se quedaba quieto). No se añade un segundo ajuste.
- Números: `test/vr-direccion.test.ts` (6 pruebas: palanca adelante con yaw 0/90/180/-90, derecha, la cuenta de «mirada» igual a la de antes, cada modo con su rumbo, caídas por falta de pose, mando mirando al techo). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (misma conducta; una función pura y su prueba).
- Siguiente: una prueba con un visor real de la dirección «según el mando».
