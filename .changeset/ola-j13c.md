---
"numinia-engine": patch
---

## 2026-12-08 16:30 · mapa · «Lo cercano» y el minimapa de la muñeca en VR siguen al mundo en vez de quedarse con lo que el mapa sabía al entrar · hecho
- Qué: el reloj del mapa (`apps/plaza/mapa.ts`) se paraba entero mientras la VR estaba encendida, así que las filas de «Lo cercano» y el minimapa del panel de la muñeca (J13a/J13b) leían los últimos marcadores de antes de entrar y no se movían nunca. Ahora el reloj separa los datos del dibujo (`vueltaDelMapa`, `packages/client/src/mapa.ts`): en VR/AR sigue leyendo dónde estás, los marcadores y el destino (barato, sin dibujar nada) y el dibujo en 2D sigue parado; con la pestaña oculta no hace ninguna de las dos cosas, como antes.
- Cómo: el panel de la muñeca no cambia: ya solo lee y repinta mientras está abierto en esa sección (≤ 10 Hz) y solo cuando cambian sus números redondeados (distancias en metros, píxeles y grados enteros), así que un mundo quieto sigue sin repintar. Un destino marcado también se limpia al llegar estando en VR.
- Números: prueba unitaria `test/mapa-reloj-xr.test.ts` (5): con el dibujo parado los marcadores siguen cambiando, la frase de la fila y el punto del minimapa cambian solo cuando alguien se mueve. Pierna `menu-vr-cerca` ampliada: B anda mientras A está en VR y la fila, el punto del minimapa y el panel pintado de A cambian, y la cuenta de dibujos del minimapa 2D no se mueve; sin el arreglo la pierna falla.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/j13c`.
- Siguiente: el giro del minimapa de la muñeca usa la guiñada de la cámara que da `mirar()`; en un casco real conviene comprobar que sigue a la cabeza (aquí solo se probó con el emulador).
