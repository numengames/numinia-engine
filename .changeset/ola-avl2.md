---
"numinia-engine": patch
---

## 2026-12-08 03:31 · avatares · El avatar propio tiene que ser CC0: un CC BY suelto se rechaza, uno del mundo no · hecho
- Qué: `avatar.elegir` (tipo `subido`) pregunta ahora al servidor con el gancho nuevo `api.avatarPropio(sha256, ext)`. El servidor lee la licencia del fichero (`motivoAvatarPropio` en `vrm.ts`): un `.vrm` CC0 vale; un CC BY que el mundo lista en `entorno/avatares.json` vale; un CC BY subido por su cuenta se rechaza con un motivo corto que se anuncia (y no se guarda nada). Sin gancho (otros anfitriones, pruebas) todo queda como antes.
- Números: 3 pruebas nuevas en `test/avatar-propio-cc0.test.ts` (regla, función con y sin gancho, y el gancho real de un servidor con un mundo que lista un CC BY); huella de la simulación sin cambios, sin formato nuevo.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl2` (sobre `ola/avl1`).
- Siguiente: que la página avise antes de subir un CC BY como avatar propio, en vez de esperar al rechazo del servidor.
