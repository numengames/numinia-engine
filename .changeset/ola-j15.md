---
"numinia-engine": minor
---

## 2026-12-05 21:10 · misiones · Marca «?» sobre quien espera que le entregues algo · hecho
- Qué: además del «!» (algo para ti) y el «✓» (ya hecho), el servidor marca con «?» a las personas a quienes te toca entregarles algo ahora (paso `entrega` del bloque en curso). Va por jugador, igual que las otras: A ve el «?» sobre Leonardo y B, que no ha llegado ahí, no. El rótulo, el minimapa y el mapa grande lo dibujan (en el mapa, tipo nuevo «Algo que entregar», dentro de la capa de aventuras).
- Números: `test/misiones-marcas.test.ts` pasa de 5 a 6 pruebas (la regla pura, el cable y los rótulos de dos pestañas y de otro invitado); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: campo `entrega` al final del evento `marcas`; `misiones` v13; las personas con «?» siguen también en `tiene`, así que un cliente viejo las ve con «!»). Commit: rama `ola/j15`.
- Siguiente: marca «?» también en la lista del libro («a quién llevar») si Pablo lo pide.
