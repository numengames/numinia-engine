---
"numinia-engine": minor
---

## 2026-12-05 19:40 · accesibilidad · V4 · Lista HTML de lo cercano (el «gemelo HTML») · hecho
- Qué: `apps/plaza/cercanos.ts` + `packages/client/src/cercanos-lista.ts`. Una lista HTML (`<section id="cercanos">`, invisible a la vista pero en el orden de lectura) con las personas, IAs, personajes y cosas con ficha que hay alrededor, hechas con los mismos marcadores del mapa (los que un agente lee de `state.card`): «Ana (Persona), a 5 m, a tu izquierda», como mucho 40, lo importante (gente, personajes, aventuras) antes que los objetos y luego por distancia. Cada fila lleva botones de verdad: «Saludar» (por la misma puerta que «Gente») y «Marcar destino» (`aria-pressed`). Se abre como panel con la tecla T (acción `cercanos` del Keymap, reasignable) o con el botón «Lo cercano» de la barra; foco a la primera fila, ↑ ↓ entre filas, ← → entre botones, Escape cierra y devuelve el foco. Mientras está cerrada sus botones quedan fuera del Tab. Se mira una vez por segundo solo con la pestaña visible y fuera del visor, y solo escribe en el DOM si lo que dice cambió. Pieza nueva en `docs/extender/lista-de-cercanos.md`.
- Números: `test/cercanos-lista.test.ts` (9 pruebas, 5.000 marcadores en < 100 ms); pierna e2e `tools/e2e-piernas/cercanos.mjs` (el árbol de accesibilidad nombra a la otra pestaña, «Saludar» y «Marcar destino» con teclado, mundo quieto = 0 mutaciones en 3 s, teléfono 390×844). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (algo nuevo que no rompe nada; la sección «Lo cercano» se añade a la lista única de secciones, sin VR a propósito: el mapa de la muñeca lista los mismos marcadores). Commit: rama `ola/v4`.
- Siguiente: V5 (preguntas desde los datos) puede leer estas mismas filas; V14 (página compañera) las muestra fuera del visor; la importancia de la ficha (`card.importance`) aún no viaja en el marcador.
