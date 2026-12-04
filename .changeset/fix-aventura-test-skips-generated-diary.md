---
"numinia-engine": patch
---

## 2026-12-04 18:58 · pruebas · La prueba de la palabra «aventura» ya no lee el diario generado · hecho
- Qué: `test/palabra-aventura.test.ts` dejaba fuera `aparato.ts` pero recorría `apps/plaza/novedades-datos.ts`, el fichero que genera `tools/novedades-generar.mjs` a partir del diario y de los fragmentos. Ese texto cuenta la historia y contiene la palabra vieja «misión», así que `npm test` fallaba en local en cuanto el generador corría. Ahora el fichero generado queda fuera del barrido; lo demás no cambia.
- Números: ver el cuerpo del PR.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/aventura-test-skips-generated-diary`.
- Siguiente: nada.
