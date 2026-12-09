---
"numinia-engine": minor
---

## 2026-12-05 23:40 · partículas · Emisores de partículas como fichero (particulas@1) · hecho
- Qué: un mundo puede traer sus propios emisores en `aventura/particulas/<id>.json`: forma, ritmo, vida, tamaño, color y opacidad a lo largo de la vida, mezcla, gravedad y viento, con los mismos mandos que las llamas, chispas, humo y polvo del motor. Un lector comprueba cada fichero y dice dónde está el fallo y cómo arreglarlo; `tools/aventura.ts` los lista y la plantilla de mesa trae uno de ejemplo (brasas). Esta pieza es el formato: enlazar un emisor a una cosa del mundo viene después.
- Números: `test/particulas-fichero.test.ts` 5 pruebas; el tope por emisor (2.000) es el del nivel A de `limits.json`; las llamas, chispas, humo y polvo del motor, escritos como fichero, se cargan; la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (tipo de fichero nuevo, aditivo; nada existente cambia). Commit: rama `ola/h8b`.
- Siguiente: que una cosa del mundo (o un elemento) nombre un emisor por su id y el cliente lo dibuje con los topes de su nivel.
