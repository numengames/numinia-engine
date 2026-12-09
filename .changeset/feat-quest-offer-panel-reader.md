---
"numinia-engine": minor
---

## 2026-12-07 11:17 · aventuras · Escuchar en las conversaciones y la ficha de aventura al lado de quien la ofrece · hecho
- Qué: toda conversación trae «Escuchar»: la voz del propio aparato lee la caja, una luz con estela corre sobre la palabra que se dice y lo leído se apaga; la barra del lector (pausa, tiempo, regla, velocidad, X) sube dentro de la caja, donde estaba el botón. Cuando una persona ofrece una aventura, la caja pasa a ser una ficha alta y ordenada a su lado: «Aventura nueva» y el título, Escuchar, lo que te dice, «Lo que tienes que hacer», «Lo que recibirás» y Aceptar (E) / Ahora no (Q) al pie. En el móvil sube desde abajo. El lector va en su propio trozo: solo se descarga al primer «Escuchar».
- Cambio de formato (aditivo): `pnj` v8, el evento `dialogo` puede traer la ficha de la aventura que ofrece (`mision`, `titulo`, `resumen`, `objetivos`, `premios`; vacíos si no ofrece ninguna). `anclar.ts` desliza una caja grande por su lado hasta un hueco libre y cuenta la barra de habilidades como panel.
- Números: `npm run gates` en verde (3490 pruebas; página 675,9 kB gz, +0,2 kB). Navegador de pruebas con voz simulada, en PC 1280×720 y móvil 390×844: la ficha no tapa ningún panel; la barra marca 0:08 / 0:20 a los 2,6 s.
- Cambio: minor. Commit: rama `feat/quest-offer-panel-reader`.
- Siguiente: VR (la ficha y la voz dentro del casco); probar la voz real en Firefox y en Safari del iPhone.
