---
"numinia-engine": minor
---

## 2026-12-07 14:15 · pantallas · el libro del viajero con raíl de secciones · hecho
- Qué: el libro de aventuras (tecla J) pasa a ser el libro del viajero: una caja fija de 1024 × 608 con un raíl de secciones (Aventuras, Saber hacer, Mapa, Códice, Insignias). Aventuras sigue con los datos reales de misiones (lista en cristal con anillo n/m, página de papel con relato, pasos hecho/ahora/bloqueado con cuenta atrás, Seguir, Abandonar con confirmación, recompensa y tarjeta de evaluación) y gana «Escuchar» dentro de la página (voz del aparato; sin voces, el botón se desactiva y dice por qué). Insignias enseña las del libro como medallones. Saber hacer, Mapa y Códice quedan vacíos hasta que lleguen sus piezas (`apps/plaza/libro-seccion.ts` es el contrato).
- Números: el libro es un trozo aparte que carga la primera vez (`libro-vista.ts`, con su CSS y las fuentes Alegreya, OFL, en `public/fuentes/`); 1 prueba nueva (`test/libro-logica.test.ts`); misma caja en las 5 secciones a 1600 × 900 y 1280 × 720.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/screens-traveller-book`.
- Siguiente: enchufar Saber hacer, Mapa y Códice en `libro-vista.ts` (línea `INTEGRATION`).
