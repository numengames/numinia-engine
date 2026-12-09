---
"numinia-engine": minor
---

## 2026-12-05 17:46 · plantillas · el campo de pruebas, un tipo de mundo para hacer QA · hecho
- Qué: plantilla nueva `qa-range` («QA Range», en castellano «Campo de pruebas», CC0), elegida con
  `MOTOR_PLANTILLA=qa-range`. Es una regla de medir, no un juego: al oeste una pista de movimiento (escaleras de 10, 18, 25
  y 35 cm, rampas de 15 a 45°, muros de 0,5 a 3 m, huecos de 1 a 5 m, techos bajos de 1,4 a 2,3 m), al noroeste un circuito
  de parkour (pilares que suben, una viga, un hueco a la carrera, un muro de doble salto, pilares pequeños, un hueco largo
  y escaleras de vuelta), al norte una pared de 24 colores y una escala de grises, al este esferas de plástico y de metal de
  pulidas a mates con un cubo que brilla, un cristal y farolillos, al sur suelos de contraste, y postes cada 10 m hasta 100 m.
  Todo lo escribe `tools/plantilla-qa-range.mjs` (obra propia, siempre los mismos bytes); el suelo lleva la rejilla de 1 m.
- Números: 6 modelos propios (1.004 triángulos en la pista y el parkour, 6.390 en todo; 271 kB) y 9 piezas de la biblioteca; 15 cosas
  fijadas. Con la simulación real: todas las escaleras y rampas se suben (lo fija la prueba nueva
  `test/mundo-nuevo-qa-range.test.ts`, 8 casos) y los 13 saltos del parkour se alcanzan a la carrera de 6 m/s, uno con doble
  salto (medido con un guion aparte, no en la prueba).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor (un tipo de mundo nuevo). Necesita `qa/malla-sin-caja`: sin ella la pista y el parkour no se pueden subir.
- Siguiente: las esferas de metal más pulidas salen negras porque no hay nada que reflejar; falta un entorno para reflejos.
