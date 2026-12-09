---
"numinia-engine": patch
---

## 2026-12-08 17:55 · pruebas de navegador · Tres pruebas de navegador dejan de fallar o de agotar su tiempo · hecho
- Qué: la prueba del mapa (`mapa.mjs`) fallaba porque ella misma encendía la capa «Objetos» una línea antes de comprobar que viene apagada: era la prueba, no el producto (la capa sale apagada por defecto). La de lo cercano (`cercanos.mjs`) fallaba con un TypeError porque esperaba 3,5 s fijos a ver a B, y pasaba de los 120 s. La de gente (`gente.mjs`) tardaba 103 s de 120. La de VR (`e2e-vr.mjs`) pulsaba «Salir de VR» con pausas fijas y la segunda pulsación podía llegar con la pregunta ya caducada (3 s) cuando el visor iba a 1–2 fotogramas por segundo.
- Cómo: sin tocar ningún tiempo máximo. Las esperas fijas pasan a esperar la condición que luego se lee (B a la vista, fila de desconectados, efecto de cada pulsación); las páginas de apoyo usan ventanas pequeñas; la pulsación de VR mantiene el gatillo hasta que la página ve su efecto y repite si la pregunta caducó. Los tiempos se escriben en el error estándar de cada prueba.
- Números: mapa 3/3 en chromium y 1/1 en firefox (33–49 s); cercanos (chromium + firefox) 3/3 en 75–79 s (antes: tope de 120 s, dos veces); gente 3/3 en 83–90 s (antes 103 s, y 96–105 s con solo las ventanas pequeñas); VR 3/3. No se reprodujo el fallo de VR en 4 pasadas de la versión antigua, así que el arreglo de VR no está probado contra el fallo, solo contra la prueba nueva.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Solo pruebas, sin código de producto.
