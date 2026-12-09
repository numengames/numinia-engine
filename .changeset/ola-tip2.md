---
"numinia-engine": patch
---

## 2026-12-08 01:24 · tipos · Tope estricto de tipos: las pruebas pasan de 131 errores permitidos a 0 · hecho
- Qué: las 68 pruebas de `test/` que el tope de `tsc` estricto (D1) dejaba con errores quedan sin ninguno. Solo cambian tipos: dobles tipados en lugar de `{}`, `as const`/`as never` en los dobles incompletos, estrechamiento antes de leer un campo, y seis ficheros `tools/*.d.mts` que tipan las herramientas `.mjs` que las pruebas importan. Ninguna prueba se borra, se salta ni se debilita; el único añadido de comprobación es un `assert.ok(d)` en `engine.test.ts` que antes era un acceso a `null` posible. `tools/tipos-permitidos.json` baja de 131 a 0 en `test/` (`npm run tipos -- --fijar`).
- Números: `npm test` 3484 pasan / 0 fallan antes y después. `npm run tipos`: 0 errores en `test/`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas, tipos y ficheros de declaración). Commit: rama `ola/tip2`.
- Siguiente: bajar el tope de los ficheros que no son pruebas (`apps/`, `packages/`, `features/`).
