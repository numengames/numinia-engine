---
"numinia-engine": minor
---

## 2026-12-08 15:50 · vr · J13b · el minimapa en el panel de la muñeca (parte 2) · hecho
- Qué: la primera fila de «Lo cercano» en el menú de la muñeca es «Minimapa». Su «Ver» enseña el mismo minimapa que el ordenador (mismos marcadores, formas y colores): tú en el centro, norte arriba o girando con la cámara según el ajuste del ordenador, y el radio del zoom de la página. «Anterior» y «Siguiente» recorren la lista de lo cercano y la cosa elegida se marca con un aro en el mapa (pegada al borde si queda más lejos de lo que alcanza el mapa), con la misma frase que la lista. Sin gesto: `__numinia.menuVR.cerca.mini() / .mapa(si) / .paso(±1)`. El lienzo del panel sigue en 1440×972 y solo se repinta cuando cambia lo que dice.
- Números: `test/mini-vr.test.ts` (8 pruebas de la proyección: norte arriba, girando, borde, elegido, formas, cifras enteras, tope de marcadores, texto) y una más en `test/vr-menu.test.ts`; la pierna `tools/e2e-piernas/menu-vr.mjs` abre el minimapa, pulsa «Siguiente»/«Anterior»/«Volver» con el rayo, prueba el giro y que un mapa quieto no se repinta (emulador, no un casco real).
- Consumo: sin medir · Sonnet 5.5.
