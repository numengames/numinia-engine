---
"numinia-engine": minor
---

## 2026-12-08 10:00 · multitud · Página de prueba de la multitud: robots completos contra horneados · hecho
- Qué: `apps/plaza/crowd.html` (solo en desarrollo, no entra en la compilación) dibuja N robots andando en tres modos: `full` (modelos con esqueleto, como mucho 200), `vat` (animación horneada en textura, una sola llamada de dibujo) y `mix` (20 completos y el resto horneados). Parámetros `n`, `modo`, `backend`, `calentar`, `medida`; un valor malo se corrige y lo dice en pantalla. HUD en español con fps, cuadro p50/p99, CPU, llamadas de dibujo, triángulos y backend; medida automática en `globalThis.__crowd.result`, que avisa cuando el render es por software («no es una cifra de GPU»).
- Números: en chromium y firefox sin pantalla, n=50 carga en los tres modos sin errores de consola ni de shader; `vat` con 1.000 robots usa 3 llamadas de dibujo (tope 10), 50 completos usan 952. Los cuadros por segundo salen de un render por software: no valen como cifra de GPU.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/a1`.
- Siguiente: medir en una GPU real (WebGPU y WebGL2) y anotar los números en `limits.json`.
