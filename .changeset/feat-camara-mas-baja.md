---
"numinia-engine": patch
---

## 2026-12-05 13:30 · cámara · La cámara de juego mira menos desde arriba: 18° en vez de 30° · hecho
- Qué: al entrar, la cámara de tercera persona baja de 30° a 18° de inclinación, a la misma distancia (6 m). Se ven los pies del avatar y más horizonte. Se puede seguir girando y subiendo como antes.
- Cómo: `CAMARA.inicio.pitch` en `packages/render/src/camara-orbita.ts`; las pruebas de la cámara leen ahora la inclinación de esa constante en vez de suponer 30°.
