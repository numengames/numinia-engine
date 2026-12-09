---
"numinia-engine": minor
---

## 2026-12-07 14:07 · pantallas · La Bolsa y la Ficha estrenan el interior de la casa · hecho
- Qué: la Bolsa (I) se llama «Bolsa» y estrena interior: fila «Llevas contigo», pestañas Todo/Equipo/Semillas/Pesca con su cuenta, rejilla de 6 columnas, huecos usados con medidor y Prestigio, y una tira de detalle de altura fija con Llevar/Guardar/Soltar. La Ficha (C) estrena su pantalla Personaje: tu retrato sobre un plinto holográfico con arma y reliquias alrededor, Estado, Llevas contigo, Carga, aventuras en curso e insignias.
- Cómo: los datos y acciones son los de siempre (arrastrar, soltar con pregunta, teclado, Cambiar avatar, girar). Los estilos salen de index.html y tema.css a `bolsa.css` y `ficha.css` (carga perezosa); el filtro y la rareza son funciones puras en `bolsa-rejilla.ts`. El marco (esquinas, Esc + X) no se toca: es del carril del marco.
- Números: `npm test` 3486 de 3487 (la roja es un tiempo, verde repetida sola); `npm run gates` en verde; página 673 kB gz; pierna e2e bienes en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/screens-bag-and-sheet`.
- Siguiente: el integrador mueve Insignias al libro y pone el marco; la pestaña «Reserva» de la Ficha aún se llama así.
