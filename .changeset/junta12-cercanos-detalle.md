---
"numinia-engine": patch
---

## 2026-12-08 07:40 · accesibilidad · La fila de una IA en «Lo cercano» dice lo que dice su marcador (junta) · hecho
- Qué: la lista «Lo cercano» (V4) copia ahora el detalle del marcador del mapa en cada fila (`Fila.detalle`), de modo que la fila de una IA lee su ficha («Es una IA, no una persona. …») justo después de su nombre y distancia. Una fila sin detalle queda como estaba. El detalle entra en la firma de la lista: si la ficha cambia (la IA se duerme) la fila se reescribe; si no cambia, no se toca nada.
- Números: 2 pruebas nuevas (`test/cercanos-detalle.test.ts`); huella de la sim sin cambios; sin mensajes nuevos.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `qa/junta-ola`.
- Siguiente: ninguno.
