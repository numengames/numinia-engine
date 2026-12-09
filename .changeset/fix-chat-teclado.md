---
"numinia-engine": patch
---

## 2026-12-05 17:50 · chat-movil · Un toque en el chat abre el teclado · hecho
- Qué: en el móvil, tocar la pastilla del chat abría la caja pero el cursor no entraba en ella: había que tocar otra vez el campo para que saliera el teclado. Ahora el mismo toque enfoca la caja (dentro del gesto, que es lo único que hace subir el teclado en Android) y sale el teclado a la primera. Pasar de icono a una línea no abre el teclado. Enter, «/» y los nombres para lectores de pantalla no cambian.
- Números: `test/movil.test.ts` +1 prueba (`tocarPastilla`: muestra y enfoca en la misma llamada). Emulación de móvil (412×869, táctil): antes del cambio, tras tocar la pastilla el foco seguía en la pastilla; después, en `#chat-texto`. El teclado real de un teléfono no se puede comprobar sin cabeza.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `qa/chat-teclado`.
- Siguiente: probar en el Samsung S10+ que el teclado sube al primer toque.
