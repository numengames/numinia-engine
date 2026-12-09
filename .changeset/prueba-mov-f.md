---
"numinia-engine": patch
---

## 2026-12-05 17:15 · movimiento · Carrera menos de patas rápidas, sin parpadeo al invertir y giro al correr más ágil · hecho
- Qué: (1) correr a 6 m/s da 2,7 pasos por segundo con zancada de 2,2 m (antes 3,6 pasos y 1,7 m: parecía de patas rápidas); (2) soltar D y pulsar A andando ya no hace parpadear la marcha (antes 2 cambios de animación a andar y de vuelta; ahora 0 en 6 de 6 pruebas); (3) al correr, un giro de 90° se completa en 0,25 s (antes 0,31 s).
- Cómo: `CADENCIA.correr` de 3,15 a 1,8 (la zancada sale de la pierna y la velocidad; más rápido deslizaba el pie apoyado más de 10 cm); el cliente aguanta la velocidad de la marcha mientras hay una tecla pulsada y el cuerpo pasa por un tic parado al invertir (`seguir(..., agarrado)`, `GIRO_RETIENE_S`); en el sim un giro de más de ~27° frena a la tasa de frenado (40 m/s²) y no a la de arranque (20 m/s²).
- Formato: CAMBIO DE FORMATO de la simulación (formato 9, el cable no cambia): la huella de referencia pasa de `a6ed6a7b` a `6b1ef57c`, fijada en las pruebas y en `docs/DETERMINISM.md`. `prueba/mov-e` (formato 8) ya está debajo de esta rama, así que no hay choque.
- Números: `npm run gates` en verde (3539 pruebas; plaza de 1.000 p99 7,1 ms; 27,4 kbit/s por persona; página 684,8 kB gz). Medido en GPU real a 60 fps; el pie apoyado al correr resbala 12 cm de mediana (antes 24), aún por encima de los 10 cm: a 3 pasos/s resbalaba ~16 cm. El giro al correr no llega a 0,18 s (0,25 s): lo limita el sim (la velocidad tarda en girar), un adelanto en el cliente a base de adivinar la tecla dejaba el cuerpo mirando hasta 25° por delante.
- Cambio: patch. Rama `prueba/mov-f`.
- Siguiente: para bajar el giro a 0,18 s hace falta que la página diga hacia qué tecla se mira (apps/plaza) o frenar más fuerte al girar (decisión de sensación, de Pablo); correr a 3 pasos/s sin resbalar pide otro clip de carrera con zancada más larga.
