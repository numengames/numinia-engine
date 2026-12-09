---
"numinia-engine": patch
---

## 2026-12-05 17:48 · medidor · el medidor de cuadros ya no tapa los mandos y dice cuándo está en reposo · hecho
- Qué: el medidor de cuadros (`?medidor`) estaba abajo a la izquierda, encima de la palanca y del chat, y en el móvil
  ocupaba varias líneas con el censo de llamadas. Ahora va arriba a la izquierda, más pequeño y medio transparente; en una
  pantalla estrecha (menos de 600 px, un móvil de pie) solo enseña su primera línea. Y cuando nada se mueve la página dibuja
  a su ritmo de reposo a propósito (12 cuadros por segundo en el móvil, para que no se caliente): la línea empieza entonces
  por «en reposo (nada se mueve: tope 12 fps)», para que ese número no se lea como un aparato lento.
- Números: sin cambio de coste (el mismo texto una vez por segundo; en el móvil, sin el paseo del censo). Prueba nueva en
  `test/medidor-vivo.test.ts`.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch. Commit: rama `qa/medidor-no-tapa`.
- Siguiente: nada.
