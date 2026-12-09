---
"numinia-engine": patch
---

## 2026-12-05 08:33 · movimiento · Manos relajadas en vez de puños · hecho
- Qué: los clips de la casa dejan los dedos cerrados en puño parados, andando y corriendo (suma de las tres falanges ~232° por dedo). Ahora la mano va suelta: dedos algo curvados, más hacia el meñique, pulgar casi recto (38–83° por dedo), con una pizca de diferencia entre la izquierda y la derecha. Se funde en ~0,3 s.
- Cómo: `mano-pose.ts` (números puros, probados) y `manosRelajadas` en `avatares-vrm.ts`, después del clip, sobre los huesos normalizados de los dedos; sin reservas por fotograma. Los clips que usan los dedos (espada, pistola, antorcha, hechizo, golpes, usar, coger, señalar…) conservan los suyos.
- Falta: manos en VR vistas por otros jugadores (no se envía ninguna pose de mano); agarre de objetos en la mano del avatar (`curvaRad` ya admite un valor de agarre 0…1, nadie lo llama).
- Consumo: n/d (subagente).
