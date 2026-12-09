---
"numinia-engine": minor
---

## 2026-12-08 17:00 · accesibilidad · V7b: ajuste de altura en modo sentado (± 5 cm), guardado, con teclado y dicho en voz alta · hecho
- Qué: el modo sentado en VR (V7) gana un ajuste fino: «Ajuste de altura sentado en VR» (`controles.alturaSentadoVR`, −20…20 cm de 5 en 5, 0 por defecto, solo donde hay VR), justo bajo el interruptor en Ajustes y en el menú de la muñeca (botones − / +). Suma a lo medido (`elevacionSentado`: nunca por debajo de 0, nunca por encima del tope + 20 cm, nada hasta que la medición esté lista) y cambia solo el desfase local de la vista (`view.vr.ajusteSentadoM`): el avatar que guarda el servidor no se toca; la vista de escritorio, tampoco. Se guarda por aparato como cualquier ajuste. Se alcanza con teclado (O, Enter, la categoría Controles, flechas ← →) con su etiqueta, y la página lo dice (zona `#avisos`): «Modo sentado encendido…», «Altura sentado: +5 centímetros.» (solo cuando el valor cambia de verdad, no al arrancar; en inglés y castellano, `apps/plaza/sentado-voz.ts`).
- Números: 8 pruebas nuevas en `test/sentado-ajuste.test.ts` (suma, tope inferior y superior, sin medir no sube, rango del ajuste igual al de la vista, posición en el menú, frases en los dos idiomas). `tools/e2e-vr.mjs` (emulador Quest 3): con la cabeza a 1,2 m el ojo sube a 1,6 m con el interruptor, 1,649 con +5 cm, 1,5 con −10 cm y vuelve a 1,2 al apagarlo; el avatar no se mueve; con teclado, +5 y vuelta a 0 con aviso hablado. Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (ajuste nuevo, sin formato nuevo). Commit: rama `ola/v7b`.
- Siguiente: probarlo con unas gafas de verdad (el emulador da la altura de la cabeza que le decimos); un modo sentado para el menú de la muñeca con voz propia (hoy usa los avisos de la página).
