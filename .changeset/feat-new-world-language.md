---
"numinia-engine": minor
---

## 2026-12-07 09:56 · idiomas · Un mundo nuevo puede nacer en otro idioma (MOTOR_IDIOMA) · hecho
- Qué: `MOTOR_IDIOMA=es` hace que un mundo NUEVO nazca en ese idioma: se escribe `"idioma"` en su `aventura/ficha.json` y desde entonces lo dice su fichero (los nombres de su ficha, sus personas y misiones salen en ese idioma si tienen traducción; en modo QA, los jueces). Un mundo que ya existe no cambia; un código que no es de idioma no arranca y dice qué poner. Sale de la QA: los jueces del Campo de pruebas hablaban inglés con la página en castellano.
- Números: `test/idioma-nacimiento.test.ts` 4/4 (incluye el servidor real: nace en es, no se re-idioma al volver a arrancar, «castellano» no arranca).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor. Commit: branch `feat/new-world-language`.
- Siguiente: un idioma por jugador (la página dice cuál lee).
