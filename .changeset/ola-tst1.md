---
"numinia-engine": patch
---

## 2026-12-08 08:00 · tests · Sondas muertas de asiento y báculo · hecho
- Qué: `test/asiento.test.ts` y `test/baculo.test.ts` llamaban a `stateKeys?.()`, `stateOf?.()` y `storeOf?.()` sobre runtimes que no los tienen, así que siempre daban `undefined` y no comprobaban nada. Ahora usan la API real: `ClientRuntime.stateOf(feature)` para el espejo de la página y un `FeatureStorage` de prueba para lo que el servidor guarda. Se quita la ayuda `portadores` (nadie la usaba; el portador ya se lee con `portador()` desde la página).
- Números: 37/37 pruebas de los dos ficheros en verde; sin código del motor tocado.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/tst1`.
- Siguiente: nada.
