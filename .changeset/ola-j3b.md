---
"numinia-engine": minor
---

## 2026-12-05 12:00 · chat · Chat cercano en multitudes: tope por oyente y primero los más cercanos · hecho
- Qué: cada oyente recibe como mucho 4 líneas de chat cercano por segundo (`CERCA_TOPE`, ventana de 20 ticks). Si lo que espera cabe en el tope sale al siguiente tick; si no, espera al final de la ventana y entran las de quienes hablan más cerca. La línea propia vuelve al momento y no cuenta; las funciones del servidor oyen cada línea una vez. `api.emit` admite el alcance `{ only: number[], silent?: true }`. Lo decide el servidor; la huella no cambia.
- Números: con 200 hablando a la vez a menos de 20 m, el peor cliente recibe 495 B de chat (sin tope, 20.200 B); `limits.json` `chat_near_cap_per_listener` = 4, medido en `test/chat.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j3b`.
- Siguiente: decidir si un oyente debe ver un aviso («hay más gente hablando») cuando se descartan líneas.
