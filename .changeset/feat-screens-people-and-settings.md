---
"numinia-engine": minor
---

## 2026-12-07 14:34 · pantallas · «Gente» y «Ajustes» con el diseño de la casa · hecho
- Qué: por dentro, «Gente» (Tab) es una columna de 384×560: buscador, pestañas Amigos / Aquí ahora, grupos con su cuenta, una fila por persona (marca cerca / en el mundo / fuera, nombre, dónde, etiquetas, distancia); la fila elegida abre sus acciones debajo y las delicadas van aparte. «Ajustes» (O) es de 704×560: categorías a la izquierda, filas con nombre y ayuda a un lado y el control al otro, pie de 56 px con los reinicios y la versión, tabla de teclas con botón de 96 px. No cambia ningún ajuste, tecla, id ni lectura de agente; el marco no se toca. El estilo va en dos trozos que cargan tras el primer dibujo (`gente.css`, `ajustes.css`); una ventana pedida antes de que lleguen espera a su estilo.
- Números: pruebas 3484 bien, 0 mal; puertas en verde; primera carga sin cambios (672,6 kB gz). Pierna `gente` actualizada al diseño nuevo (una columna, sin vista de ficha aparte): E2E GENTE OK.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (diseño nuevo de dos paneles, sin cambio de formato). Commit: rama `feat/screens-people-and-settings`.
- Siguiente: ajustar con el carril «marco» el tamaño de la ventana y el hueco de la cabecera.
