---
"numinia-engine": patch
---

## 2026-12-05 10:10 · movimiento · La cabeza va tranquila al andar y correr · hecho
- Qué: la cabeza botaba 8,8 cm andando y 16 cm corriendo (la cámara va detrás y se notaba). Ahora ~4 cm y ~5 cm.
- Cómo: la cadera se aplana hacia su punto más bajo y los tobillos se quedan donde el clip los puso, doblando las rodillas (`pierna-ik.ts`, dos huesos, sin reservas por fotograma). Antes la cadera bajaba sola y las suelas se hundían; el levantamiento de suelas (`levantarSuela`) subía todo el cuerpo y devolvía el bote. Ahora, mientras suena una marcha, ese levantamiento se relaja despacio (`SUELA_BAJA_MARCHA`) y no sigue cada paso.
- Consumo: n/d (subagente).
