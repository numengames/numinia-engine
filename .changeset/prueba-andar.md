---
"numinia-engine": minor
---

## 2026-12-05 06:30 · movimiento · Andar de verdad: 1,6 m/s, y andar y correr se ven distintos · hecho
- Qué: antes el cuerpo «andaba» a 3 m/s y el cliente dibujaba el trote en cámara lenta (con fase de vuelo): Pablo lo vio igual que correr pero más despacio. Ahora anda a 1,6 m/s con el bucle de andar (un pie siempre en el suelo, torso recto, brazos pegados), corre a 6 m/s con el de correr, y entre medias (arranque, parada, media palanca) mezcla los tres bucles por velocidad sobre una sola fase, sin saltos. El cuerpo se inclina unos grados al arrancar, al parar y al girar (nada con movimiento reducido).
- Cómo: `packages/render/src/marcha-mezcla.ts` (pesos y ritmo por velocidad, puro y probado en `test/marcha-mezcla.test.ts`), `avatares.ts`/`avatares-vrm.ts`/`avatares-politica.ts` (acciones con fase común, inclinación del tronco). `SPEED` 3 → 1,6 m/s en `packages/sim`.
- FORMATO (simulación 6, el cable no cambia): la huella de referencia pasa de `e6b3a1ce` a `fa118f02` (la ejecución de referencia anda la mitad del tiempo). Tests que suponían 3 m/s usan el paso real; `limits.json` y `docs/SABER.md` dicen andar 1,6 y correr 6 m/s (SABER decía 8).
- Medido (`tools/vrma/medir-paso.mjs`, `medir-ual.mjs`): el bucle de andar de la casa es un paseo de 0,72 m/s; ni la UAL1 ni la UAL2 (CC0) traen otro andar más largo, y andarlo más de ~1,3× parece un trote. Por eso 1,6 y no 1,8–2,0 (se probó 1,8: se lee como trote). Receta: `docs/extender/andar.md`.
- Consumo: n/d (subagente).
