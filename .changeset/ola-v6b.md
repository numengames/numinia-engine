---
"numinia-engine": minor
---

## 2026-12-08 12:00 · sonido · Tope de fuentes por aparato con la accesibilidad primero, el oído sigue a la cabeza y callado con la pestaña oculta · hecho
- Qué: hay UN solo conjunto de voces por página (antes cada quien podía crear el suyo y el aparato aguantaba la suma de los topes). Su tope sale del nivel del aparato (A 32 · B 16 · C 8 · D 4). Un sonido de accesibilidad (los avisos, las voces de gente y del lector, y la baliza sonora) nunca se aparta antes que uno que no lo es, y la música y las camas no pueden ocupar los últimos sitios (A4 · B3 · C2 · D1). La prioridad por distancia y el reparto del HRTF cuentan desde la cabeza (en VR, la pose del visor), no desde el origen. Con la pestaña oculta no se empieza ningún sonido y la baliza no late.
- Cómo: `nucleo.aparato()`/`oculto()`; `voces()` único y `cabeza()` (se rehace el reparto solo si la cabeza se movió 25 cm, sin reservas por fotograma); `accesible` en `reproducir`, `sonar` y `sonidos`; `oyente.ts` avisa con `alMoverCabeza`. `__numinia.audio` suma `voces()`, `fuente()` y `silenciar()`. Pierna de navegador `tools/e2e-piernas/sonido-fuentes.mjs` (chromium y firefox, con la baliza encendida).
- Números: `test/audio-tope-accesible.test.ts` (9 pruebas: tope por nivel, accesible primero, reserva, cabeza, pestaña oculta, un solo conjunto, baliza). La pierna pasa en chromium y firefox sin errores de página. Los topes de `limits.json` siguen en `estimated`. Huella de la simulación sin tocar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/v6b`.
- Siguiente: V6 parte 3, si se quiere (guiado de la baliza paso a paso es V9); medir el coste del HRTF en un móvil real (S12).
