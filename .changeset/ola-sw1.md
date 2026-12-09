---
"numinia-engine": minor
---

## 2026-12-07 23:53 · funciones · Interruptores de Entorno para cerraduras, ir junto a otros y frases fijas (SW1) · hecho
- Qué: «Funciones de este mundo» (panel de Entorno, menú VR, `/funciones` y `funciones.json`) suma tres interruptores: `cerradura`, `teletransporte` y `frases`. Encendidos por defecto: un mundo sin `funciones.json` se comporta igual que ayer. Apagados, el servidor rechaza cada verbo con una frase que dice dónde volver a encenderlos; las cerraduras no se dibujan ni se ofrecen (se conservan), la lista de frases sale del estado y su tecla se oculta, y ir junto a otros exige además el interruptor propio del mundo. Docs nuevas: `docs/extender/cerradura.md`, `teletransporte.md`, `frases.md`.
- Números: pruebas nuevas en `test/funciones-sw1.test.ts` (6); las de funciones-http e interruptores amplían su lista de seis interruptores. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/sw1`.
- Siguiente: ninguno; las piezas siguientes (dados, sucesos) ya tienen su interruptor propio.
