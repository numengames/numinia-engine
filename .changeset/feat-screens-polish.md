---
"numinia-engine": patch
---

## 2026-12-07 21:00 · pantallas · Pulido de la interfaz: un solo mapa, viajar cierra la ventana, libro de papel, HUD y avatar de la casa · hecho
- Qué: una sola familia visual en el HUD (variables `--hud-*` en `tema.css`; «Frases» es icono como sus vecinos, mochila para la bolsa, reloj Phosphor; la barra de abajo ya no se corta a 1600×900 y crece hacia arriba; pila de abajo alineada; rejilla de 4 px). Un solo mapa: M, el botón del minimapa y los verbos abren el libro en «Mapa» (`#mapa-grande` queda como proveedor oculto); «Ir de golpe», «Ir» y «Volver» cierran el libro para ver el viaje; `__numinia.libro.cerrar()`. Minimapa con el marco de la casa y tres botones de 44 px. El libro parece un libro: doble página de papel con lomo, canto de hojas y marcapáginas de colores que salen al pasar el ratón o con el foco. «Cambiar avatar» es un panel de la casa con rejilla de tarjetas, crédito, el actual marcado y «Subir tu .vrm» con su regla; repaso de foco y estados en la ficha «Tú».
- Números: `npm test` y puertas en el commit de juntado; piernas nuevas `hud-escritorio` y `avatar-selector`; primera carga ~675 kB gz.
- Consumo: sin medir · Sonnet 5.5 (carriles) + Opus (juntado).
