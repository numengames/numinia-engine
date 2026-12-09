---
"numinia-engine": patch
---

## 2026-12-08 10:12 · pesca · La pista de la pesca dice la tecla real y la pierna e2e vuelve a pasar · hecho
- Qué: la pierna `pesca.mjs` mantenía F para enganchar, pero desde el mapa de teclas v1 (#353) recoger es la tecla «usar» (E) y F abre una pantalla a pantalla completa: la fase se quedaba en «picada». No era un fallo del producto sino de la pierna (falla igual en origin/main). Lo que sí era del producto: la pista del HUD («Mantén F para recoger · X suelta la caña») seguía diciendo F y X; ahora se compone con las teclas en vigor (`teclas.etiqueta("usar")` / `("soltar")`, E y Q por defecto, también si la persona las reasigna). La pierna ahora mantiene E, comprueba esa pista, y se actualizan dos comprobaciones viejas: el aviso del prompt («E» + «pescar» sin dos puntos) y el título de la Bolsa («Bolsa», ya no «Bolsa galáctica»).
- Números: `pesca.mjs` 3/3 verde con la corrección (carga 14–17); antes, fallo idéntico en origin/main y en qa/junta-ola.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/pesca1`.
- Siguiente: ninguno.
