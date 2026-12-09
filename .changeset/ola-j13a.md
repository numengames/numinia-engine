---
"numinia-engine": minor
---

## 2026-12-08 13:30 · vr · J13a · «Lo cercano» en el panel de la muñeca, con la ficha de lo que eliges (parte 1) · hecho
- Qué: el menú de la muñeca en VR tiene una novena fila, «Lo cercano», con las mismas filas que la lista del ordenador (personas, IAs con su frase «Es una IA…», cosas con ficha; `filasCercanas` sobre los mismos marcadores). Cada fila tiene «Ver»: enseña la ficha en palabras en 3D (nombre, tipo, distancia y lado, lo que dice su `state.card`) con un botón «Volver», y lo dice por los avisos de la página. Sin gesto: `__numinia.menuVR.cerca.filas() / .elegir(id|null) / .elegida()`. El panel pasa de 1440×880 a 1440×972 para que quepan las nueve filas. El minimapa en VR queda para la parte 2 (J13b).
- Números: `test/cerca-vr.test.ts` (5 pruebas) y una más en `test/vr-menu.test.ts`; paridad de menús actualizada (la excepción `cercanos` desaparece: ya está en VR). La pierna `tools/e2e-piernas/menu-vr.mjs` pulsa «Lo cercano», «Ver» y «Volver» con el rayo (emulador, no un casco real).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (una sección nueva en el panel VR; formato de la huella y del cable sin tocar). Commit: rama `ola/j13a`.
- Siguiente: J13b, el minimapa en VR.
