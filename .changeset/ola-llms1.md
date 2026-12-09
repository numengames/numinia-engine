---
"numinia-engine": patch
---

## 2026-12-08 09:00 · documentación · llms.txt vuelve a ser un mapa de una página · hecho
- Qué: las 29 líneas largas de la sección «More» de `llms.txt` (hasta 4.433 caracteres) pasan, textuales, a `docs/extender/<pieza>.md` (nueve páginas nuevas, una línea cada una en `docs/EXTENDER.md`; el resto se añade al final de la página que ya existía bajo «From llms.txt: …»). En `llms.txt` queda una viñeta de ≤ 300 caracteres por tema: qué es, carpeta y enlace. Nada se pierde, nada se inventa.
- Números: `llms.txt` de 28.695 a unos 10.900 caracteres, línea más larga 293. Nueva guarda `test/llms-txt.test.ts` (4 pruebas): ninguna línea de más de 400 caracteres, cada ruta `docs/`, `features/`, `packages/`, `apps/`, `tools/`, `test/`, `skills/` que nombra existe, y las secciones Layers, Packages, Commands, Contracts you must not break y Limits and numbers siguen en su orden.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo documentación y una prueba; ningún comportamiento ni formato cambia).
- Siguiente: que cada pieza nueva documente en su propio `docs/extender/<pieza>.md` y no en `llms.txt`.
