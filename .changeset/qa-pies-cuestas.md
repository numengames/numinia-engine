---
"numinia-engine": patch
---

## 2026-12-07 10:12 · avatares · Los pies ya no se hunden en cuestas y rampas · hecho
- Qué: la elevación de suela solo conocía un suelo plano a la altura de la raíz, así que en una rampa el pie que se adelanta cuesta arriba quedaba bajo la superficie (alcance × tan(pendiente)). Ahora cada punto de la suela se compara con la superficie que tiene debajo; el tobillo sube lo que haga falta (hasta 40 cm) y la rodilla se dobla con las caderas quietas (`ajustarPies`, mismo solver que `bajarCadera`). Solo cliente: ni la simulación ni la huella cambian.
- Números (Nomad, cm del punto de suela más hundido por pie, andar/correr, subiendo y bajando, `tools/medir-pies-cuestas.ts`): rampa 25°: −17,1 → −0,8; rampa 35°: −29,6 → −1,0; rampa 45°: −45,7 → −5,7. Polybot 45°: −22,2 → −6,9. Llano idéntico.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa/pies-cuestas`.
- Siguiente: inclinar el pie a la pendiente (hoy queda plano: en 45° la punta o el talón quedan en el aire).
