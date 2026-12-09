---
"numinia-engine": patch
---

## 2026-12-08 02:55 · avatares · El servidor revisa la licencia de un avatar subido · hecho
- Qué: `PUT /a/<sha256>.vrm` ya no se fía de la página: el servidor lee el VRM (`vrm.ts`, sin three) y rechaza con 422 y el motivo (y cómo arreglarlo) lo que no es un VRM, pasa de 10.000 triángulos, no dice CC0 o CC BY dentro del fichero o no permite el uso comercial; no escribe nada en disco.
- Números: 3 pruebas nuevas en `test/subidas-avatar.test.ts` (regla, subida real con CC0, CC BY y seis casos malos, y los avatares de la casa siguen pasando); huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl1`.
- Siguiente: que `avatar.elegir` distinga un CC BY listado en el mundo de uno suelto.
