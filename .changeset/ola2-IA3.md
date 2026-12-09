---
"numinia-engine": minor
---

## 2026-12-07 23:26 · esquemas · Esquemas JSON públicos de los ficheros de un mundo · hecho
- Qué: catorce esquemas JSON (draft 2020-12) en `schemas/` (habitante, pnj, mision, cosa, secuencia, ficha, agente, objeto, evento, y ahora entorno, naturaleza, espacio-base, confianza y condiciones) para que una IA o una herramienta de fuera compruebe un fichero del mundo antes de enviarlo, con el mismo veredicto que el motor en la forma del fichero. Los largos del motor son bytes; el esquema cuenta caracteres y guarda el tope exacto en `x-maxBytes`.
- Cambio: `test/esquemas-publicos.test.ts` (comprobador mínimo propio, sin dependencias nuevas) valida cada fichero real de las plantillas contra esquema y motor, rechaza ~400 ejemplos rotos por ambos en la misma ruta, vigila que las listas cerradas y los rangos copiados sean los del motor y que todo formato nombrado en el código tenga esquema o esté en la lista «aún no». Donde el esquema es más estricto que el motor (un bloque de `entorno@1` que no es un objeto, una lista de textos en `confianza@1`) queda fijado fila a fila. `node tools/aventura.ts --esquemas` dice dónde están; el LEEME-IA del Taller (y su traducción) lo apunta en una línea; `docs/extender/esquemas.md`.
- Siguiente: solo `marco@1` (lista `AUN_NO` del test): está diseñado pero no tiene lector ni validador, su esquema llegará con él. Cambio: minor, aditivo; ningún validador cambia.
