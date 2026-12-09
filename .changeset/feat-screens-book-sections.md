---
"numinia-engine": minor
---

## 2026-12-07 14:25 · libro · Tres secciones del libro con datos reales: Saber hacer, Mapa y Códice · hecho
- Qué: el libro del viajero gana tres secciones hechas con datos del mundo: «Saber hacer» (teclas y piezas del catálogo, con cómo se hace cada cosa), «Mapa» (el mapa grande prestado a la página, con su lista de capas) y «Códice» (láminas desde las fichas del mundo, veladas hasta que estás cerca).
- Cómo: contrato `libro-seccion.ts`; el mapa grande gana `prestar`/`soltar`/`grupos` y la tecla M sigue igual; el Códice guarda en el navegador lo ya visto (a ≤ 20 m).
- Números: `npm test` 3498 en verde, `npm run gates` en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/screens-book-sections`.
- Siguiente: que el carril «libro» las monte en su cajón.
