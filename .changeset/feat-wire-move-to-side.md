---
"numinia-engine": minor
---

## 2026-12-04 09:30 · cable · El receptor «mueve» del cable lleva un movedor a un lado concreto (`lado`) · hecho
- Qué: `{ "accion": "mueve", "objeto": "<id>", "lado": "a" | "b" }` lleva el movedor `interruptor` a ese lado y no hace nada si ya está allí; si va hacia el otro lado, lo hace al llegar (gana el último pedido). Sin `lado` alterna como siempre. La frase del cable, el editor de huecos y la herramienta de «Decirlo» lo conocen. El evento `accion` gana un campo `lado` al final (aditivo). Doc: `docs/extender/cable-mueve-a-un-lado.md`.
- Números: `test/cable-mueve-lado.test.ts` 5 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/wire-move-to-side`.
- Siguiente: el movedor «paso» (giro o traslación acumulados) sigue sin pieza.
