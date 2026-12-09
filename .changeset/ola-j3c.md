---
"numinia-engine": minor
---

## 2026-12-08 05:55 · vr · Escribir en VR: teclado del sistema o dictado para el chat · hecho
- Qué: en una sesión de VR, la sección «Chat» del menú ofrece una fila con «Teclado» (abre la caja del chat con el foco y pide el teclado del sistema; Intro envía) y «Dictar» (escucha una vez; lo oído se muestra y solo sale al pulsar «Enviar», o se repite). Cada botón aparece según lo que el navegador puede, nunca por su nombre; si no hay ninguno, una línea dice que se toque una frase rápida. Las seis frases rápidas siguen igual.
- Números: `test/escribir-vr.test.ts` (elección por capacidad, estados del dictado, control con reconocedor y caja falsos, disposición y pulsaciones del panel); pierna `tools/e2e-piernas/menu-vr.mjs` con IWER: teclado y dictado llegan a la otra página por el chat de siempre.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (un botón nuevo en el menú de VR; el chat, el servidor y la huella no cambian). Commit: rama `ola/j3c`.
- Siguiente: probarlo en un Quest de verdad (X1): si el navegador no enseña teclado con el foco, la línea «El teclado no se abrió» lo dirá y habrá que mirar otro camino.
