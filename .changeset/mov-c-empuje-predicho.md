---
"numinia-engine": patch
---

## 2026-12-05 10:40 · movimiento · El dash se predice · hecho
- Qué: la página no sabía de la parte del empujón que seguía viva, así que en cada dash el servidor la corregía una y otra vez (35 correcciones en un dash de ~1,5 s). Ahora el dash no tiene correcciones, salvo la primera.
- Cómo: el snapshot del dueño lleva `ix`/`iz` (el empujón vivo) al final, tras la bandera 4 de `flags`, solo mientras no sea 0 (formato de cable 4; sin empuje, los bytes son los de siempre). `Body` lleva `ix?`/`iz?`; `sameBody` los compara. Pruebas: `test/impulso-prediccion.test.ts`.
- FORMATO: cable 3 → 4 (una página del 3 y un servidor del 4 no se hablan). La huella no cambia.
- Consumo: n/d (subagente).
