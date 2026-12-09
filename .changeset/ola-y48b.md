---
"numinia-engine": minor
---

## 2026-12-07 23:32 · sucesos · Interruptor «Sucesos» en Entorno, ficha del suceso en la página y suceso de ejemplo en la plantilla · hecho
- Qué: quien dirige o manda enciende y apaga los sucesos del mundo desde Entorno (fila «Sucesos», como dados o asientos; apagado no cuesta nada, no publica nada y las órdenes dicen cómo encenderlos). La primera vez, sin sucesos, el servidor pone uno de ejemplo dormido junto a quien lo enciende y lo escribe en `sucesos.json`; `"activa": false` en el fichero lo deja apagado, y un mundo con sucesos y sin `activa` sigue encendido. En la página, una ficha pequeña (trozo aparte, solo se descarga cuando el servidor publica un suceso) enseña el que corre: nombre, barra de progreso, cuánta gente ayuda, «Mirar» y, solo a quien dirige, «Lanzar». La plantilla `tabletop-rpg-room` trae un suceso de ejemplo apagado.
- Números: `test/sucesos-interruptor.test.ts` (7 pruebas), `test/sucesos-ficha.test.ts` (2) y `test/sucesos.test.ts` (12); pierna e2e `tools/e2e-piernas/sucesos.mjs`; la huella de la simulación no cambia (7e630965); tope de primera carga medido en `npm run tamano`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: intención `encender` y eventos `permiso`, `encendido` nuevos en `sucesos`, clave `activa` opcional en `sucesos.json`, la parte de página de `sucesos` entra en la primera carga). Commit: rama `ola/y48b`.
- Siguiente: Y48c hace que `inventario` y `bienes` oigan `otorga`; Y48d guarda fase y progreso entre reinicios.
