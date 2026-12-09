---
"numinia-engine": minor
---

## 2026-12-07 19:40 · libro · «Escuchar» del libro usa el mismo lector que la ficha de aventura · hecho
- Qué: en el libro del viajero (Aventuras e Insignias) «Escuchar» hace lo mismo que en las conversaciones y la ficha de aventura: la voz del propio aparato lee la página (título, relato y pasos), una luz con estela corre sobre la palabra que se dice, la tinta de lo leído se apaga, y una barra al pie de la página trae pausa, el nombre (la aventura o la insignia), el tiempo, una regla para moverse, la velocidad y una X. El botón alterna Escuchar / Pausa / Seguir. La voz se para al cambiar de aventura, de sección o de idioma, al volver a la lista en pantalla estrecha y al cerrar el libro. Sin voz en el aparato, el botón sale desactivado y dice por qué. También se ve ahora el botón sobre el papel (antes salía crema sobre crema).
- Cómo: `lector.ts` lee también una lista de elementos como bloques (`zona` puede ser una función), tiene modo `papel` (luz y tinta oscuras), sigue la lectura si la página se redibuja con las mismas palabras y trae a la vista la frase que empieza fuera de pantalla. El lector sigue en su propio trozo: la primera carga no crece.
- Consumo: sin medir · Sonnet 5.5.
