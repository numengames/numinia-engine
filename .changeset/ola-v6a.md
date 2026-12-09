---
"numinia-engine": minor
---

## 2026-12-08 10:00 · sonido · La página dice qué ganancias tiene el audio (avisos aparte y modo mono, comprobados en navegador) · hecho
- Qué: el volumen de «Avisos» aparte de «Efectos» y el «Sonido mono» ya existían en Ajustes › Sonido; ahora la página los deja leer: `__numinia.audio.ganancias()` devuelve la ganancia de cada bus y si la salida está plegada a mono, leídas de los nodos de Web Audio (no de lo pedido); `estado()` y `preparar()` completan la puerta. No cambia nada para quien no la usa.
- Cómo: `ganancias()` en el núcleo de audio (no construye el grafo). Pierna de navegador nueva `tools/e2e-piernas/sonido-mezcla.mjs` (chromium y firefox): solo con teclado, «Avisos» baja sin mover «Efectos», «Sonido mono» pliega el máster a un canal, el aviso del lector lo dice, se guardan al recargar, un aviso a 0 no baja del suelo de accesibilidad y «Restablecer» lo devuelve todo.
- Números: 2 pruebas nuevas en `test/audio-mezcla.test.ts`; la pierna pasa en chromium y firefox sin errores de página. Huella de la simulación sin tocar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/v6a`.
- Siguiente: V6 parte 2 (audio que sigue a la cabeza con tope y prioridad de fuentes; guiado con la baliza).
