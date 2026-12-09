---
"numinia-engine": patch
---

## 2026-12-08 11:45 · movimiento · Polybot corriendo por las escaleras: la suela ya no se queda en el canto del peldaño · hecho
- Qué: con las piernas más cortas de la casa, la rodilla del Polybot llega a su tope (2,2 rad) antes de subir el pie lo que pide el peldaño: bajando el pie de apoyo al peldaño inferior y volviendo a subirlo 16,6 cm por el canto, el tobillo subía 14,9 y la suela quedaba 1,8 cm dentro (8 cm en la rama de la carrera sola, antes de la corrección por pie). Medido con `tools/medir-pies-cuestas.ts` en los cuatro avatares, todo el curso de QA (rampas, escaleras, andando y corriendo, subiendo y bajando, 13 puntos de salida de 0 a 1,2 m juntados): peor suela Nomad −0,2 / Skelly −0,4 / Astrodisco −0,4 (sin cambio) y Polybot −1,8 → −0,5 cm (en la rama de la carrera sola −8).
- Cambio: solo cliente (`ajustarPies`), sin tocar la simulación ni la huella. Tras subir el tobillo se mide cuánto subió de verdad y lo que falta lo sube el cuerpo. Solo cambian dos casos del Polybot corriendo (escalera de 25 y 35 cm subiendo): el pie más bajo está a más de 3 cm en el 57 % de los fotogramas en vez del 55 %. Test nuevo en `test/pies-escaleras.test.ts`.
- Consumo: sin medir · claude-sonnet-5-5.
- Siguiente: juzgar a pie en el Campo de pruebas (hoja de fotogramas con GPU real) que el cuerpo no «salte» 2 cm en el peldaño.
