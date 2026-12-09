---
"numinia-engine": patch
---

## 2026-12-07 21:35 · accesibilidad · Prueba de navegador: todo control tiene nombre para un lector de pantalla · hecho
- Qué: nueva prueba `tools/e2e-piernas/accesibilidad-nombres.mjs`. Recorre el árbol de accesibilidad del propio Chromium en escritorio (1280x720) y móvil táctil (390x844), recién cargada, con los ajustes abiertos y con cada panel de la barra (construir, bolsa, aventuras, personaje, menús «Cámara» y «Menú», mapa), y falla si un botón, enlace, casilla, deslizador, selector, campo o pestaña visible no tiene nombre, si hay `tabindex` mayor que 0, un `id` repetido o una imagen sin `alt`. No añade dependencias.
- Números: 13 pasadas, 0 controles sin nombre, 0 `id` repetidos, 0 `tabindex` positivos, 0 imágenes sin `alt` (el árbol revisado va de 6 a 47 controles por pasada).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (solo una prueba nueva). Commit: rama `ola/a11y1`.
