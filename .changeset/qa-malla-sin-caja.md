---
"numinia-engine": patch
---

## 2026-12-05 17:44 · simulación · una cosa con colisión de malla ya no es también una caja · hecho
- Qué: una cosa con `colision: malla` contaba además como caja sólida (su caja envolvente), así que unas escaleras, una
  rampa o un muro hechos en un solo modelo quedaban encerrados en un bloque invisible: no se podía subir por ellos. Desde
  hoy `solidsFrom` deja fuera las cosas de malla; chocan solo por sus triángulos, como dice su campo. Se vio en el móvil,
  en un campo de pruebas: ni las escaleras ni las rampas ni los bloques se podían subir.
- Números: con la simulación real, en el campo de pruebas, escaleras de 10/18/25/35 cm y rampas de 15/25/35/45° pasan de
  0 m subidos a la cima (0,6/1,08/1,5/2,1 m y 1,5 m). Prueba nueva en `test/colision-glb.test.ts`.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch (no toca la huella ni el formato: las cajas no entran en la huella). Commit: rama `qa/malla-sin-caja`.
- Siguiente: que la cámara choque también con los triángulos de una cosa de malla (hoy solo mira las cajas).
