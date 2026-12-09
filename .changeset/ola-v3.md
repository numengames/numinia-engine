---
"numinia-engine": minor
---

## 2026-12-05 23:55 · accesibilidad · Voz propia del motor: cola con prioridades · hecho
- Qué: los avisos de la página (los `announce` de las funciones y lo que dice `anunciar`) pueden leerse en voz alta con la voz del aparato. Una cola decide el orden por importancia: lo urgente corta lo que está sonando, lo normal espera su turno y se descarta si llega tarde, lo repetido se dice una vez, y mientras habla bajan la música, el ambiente y los efectos. Ajuste nuevo en Accesibilidad, «Avisos hablados», apagado por defecto (un lector de pantalla ya los lee) y solo donde el aparato tiene voz; la tecla Control la corta.
- Números: `test/voz-cola.test.ts` 9 pruebas (cola, cortes, caducidad, repetidos, tope, bajada del resto) y `test/voz-motor.test.ts` 2 (la página con una boca falsa); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (ajuste y módulo nuevos, aditivo; apagado no hace nada). Commit: rama `ola/v3`.
- Siguiente: probar la voz en las gafas y en iPhone (V2), y que V5 (¿dónde estoy?) y V10 (avisos de personas) hablen por esta cola.
