---
"numinia-engine": patch
---

## 2026-12-05 18:44 · pruebas · Las cuatro piernas de navegador viejas (ajustes, ajustes-pestanas, mapa, salto-movil) vuelven a ponerse verdes: eran pruebas desfasadas, no fallos del juego · hecho

- Qué: las cuatro pruebas de navegador fallaban también en `origin/main`. Ninguna era un fallo que vea el jugador: (1) `ajustes` pulsaba «B» para el modo batería, pero desde el mapa de teclas «B» es «Construir»; ahora llega a la casilla «Modo batería» con el teclado. (2) `ajustes-pestanas` buscaba las teclas de «Ajustes» y «Densidad» como filas sueltas; ahora son filas de la tabla de teclas y la prueba lo comprueba ahí. (3) `mapa`: los objetos están apagados por defecto en el mapa v2 (la prueba espera ahora eso, los enciende y los vuelve a apagar), los dos pilares de referencia son otros (dorado al este, rojo al sur), y la página nunca está «quieta» si hay gente viva cerca. (4) `salto-movil` fallaba a veces porque el aparecer es al azar y, con una criatura cerca, el botón grande es «Golpear» y no «Saltar»: la prueba ahora entra otra vez hasta que el botón sea «Saltar».
- Cambio: patch. Solo `tools/e2e-piernas/*.mjs` (4 ficheros, un commit por prueba); sin código del juego. Ninguna comprobación se rebajó: donde el juego cambió a propósito, la prueba afirma el comportamiento nuevo; las esperas más largas son solo para máquinas cargadas.
- Números: las 4 en verde en `prueba/mov-i` (ajustes y mapa en chromium y firefox; salto-movil con 4 CPU ocupadas, 5 de 6 pasadas antes del arreglo del botón, 5 de 5 después). Con las pruebas nuevas sobre `origin/main`: ajustes y mapa en chromium pasan, ajustes-pestanas y salto-movil pasan. `npm run gates` rc 0.
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: estas cuatro pruebas también estaban rotas en `origin/main`: hará falta su propio PR desde main (no abierto; todo local). Aviso: la prueba `mapa` necesita ~1 minuto por motor y el aparecer al azar la hace sensible a la carga de la máquina.
