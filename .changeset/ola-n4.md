---
"numinia-engine": patch
---

## 2026-12-05 20:50 · controles · N4 · Cambiar teclas, con prueba en navegador · hecho
- Qué: el cambio de teclas ya estaba hecho en la versión 1 del mapa de teclas (Ajustes → Controles: columnas «Por defecto» y «Tuya», choque con otra acción que dice quién la tiene y ofrece Cambiar/Cancelar, teclas reservadas rechazadas con motivo, guardado por aparato, «Restablecer todo»; `apps/plaza/teclas.ts`, `controles-ui.ts`, `test/teclas.test.ts`). Faltaba la prueba que pedía la fila: `tools/e2e-piernas/teclas-reasignar.mjs` — en un navegador de verdad, «Aventuras» pasa de J a L, L abre el libro y J ya no; K (ocupada) dice quién la tiene y Cancelar no cambia nada; F1 (reservada) se rechaza; sobrevive a una recarga; «Restablecer todo» devuelve J.
- Números: sin cambios de código; una pierna e2e nueva (ver el parte del turno para el resultado).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo una prueba). Commit: rama `ola/n4`.
- Siguiente: ninguna.
