---
"numinia-engine": patch
---

## 2026-12-08 05:20 · e2e · La pierna de cámara lee del código la distancia inicial y la velocidad de andar · hecho
- Qué: `tools/e2e-piernas/camara.mjs` tenía escrito a mano el 10,4 de la distancia inicial de la cámara (el motor da 6 desde «QA Pablo 11-11») y los 1,5 m/s de andar (el motor da 3). Ahora lee `CAMARA.inicio.dist` (`camara-orbita.ts`) y `SPEED` (`sim`) del propio código, así que no se queda anticuada otra vez. La cámara no se toca. Además `V` ya es el micrófono (pulsar para hablar), así que la comprobación de «primera persona y vuelta» usa `=` hasta el fondo y `Inicio`.
- Números: la pierna `camara` arrancada una vez con puertos propios; resultado en el informe de la ola. Solo cambian herramientas de prueba.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/leg2`.
- Siguiente: la pierna `foto` (la segunda pestaña con `#foto=` agota los 60 s al abrir).
