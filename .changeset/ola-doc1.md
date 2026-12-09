---
"numinia-engine": patch
---

## 2026-12-05 12:30 · docs · Notas de ajustes de sonido que decían que nada suena, índice de EXTENDER completo y una prueba que lo vigila · hecho
- Qué: el menú de ajustes decía «Llega con H5: todavía no suena nada en el mundo» en volumen general, música y efectos, y «Llega con H5 y la voz por cercanía» en voz, aunque el mundo suena y la voz por cercanía existe: se quitan esas notas (inglés y castellano). `docs/EXTENDER.md` lista ahora `aventuras-con-llm.md` y `caminos.md`. Nueva `test/docs-deriva.test.ts`: ninguna nota de ajuste (del motor, en castellano o en una función) promete lo que aún no ha llegado, y cada fichero de `docs/extender/` está en el índice.
- Números: la prueba nueva falla en el árbol anterior (2 fallos) y pasa en este; `test/menu-idiomas.test.ts` sigue en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/doc1`.
- Siguiente: ninguno.
