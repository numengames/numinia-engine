---
"numinia-engine": minor
---

## 2026-12-07 15:12 · pantallas · El marco de la casa para todos los paneles · hecho
- Qué: `apps/plaza/marco-casa.ts` (+ `.css`) viste cada panel con el mismo marco: cristal, velo holográfico quieto, doble filete de latón, esquinas escalonadas, abanico con el emblema de cada pieza y cabecera con título y «Esc» + X en la misma línea. `crearDialogo` lo aplica solo; `vestirPaneles()` lo aplica al libro (`#libro`) y a Ajustes. Tamaños fijos del contrato (libro 1024×608, bolsa 416×560, ficha 448×592, gente 384×560, ajustes 704×560), recortados al visor; en móvil, pantalla completa sin adornos. Alegreya (OFL) entra en `public/fuentes/` y se declara perezosa (`ponerFuentesLibro`): no pesa en la primera carga.
- Números: `test/marco-casa.test.ts` (10 pruebas: idempotencia, emblema por pieza, cabecera, tamaños = CSS, sin sombras ni colores fuera de paleta, fuentes perezosas); `npm test` 3494 bien; puertas en verde (primera carga 675,5 kB gz · 570,5 kB br).
- Consumo: sin medir · Sonnet 5.5.
