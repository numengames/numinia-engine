---
"numinia-engine": patch
---

## 2026-12-08 04:50 · e2e · Las piernas aparato, camara, foto y condiciones-version esperan a la pantalla de carga · hecho
- Qué: `aparato`, `camara`, `foto` y `condiciones-version` esperaban a `__numinia.carga?.estado`, pero `carga` es la Carga del combate (no tiene `estado`), así que la condición era siempre cierta y nunca esperaban a la pantalla de carga (`#carga`, que se come los toques ~1,2 s). Ahora esperan a que `#carga` se haya ido (no existe o está `hidden`). Solo cambian herramientas de prueba; el motor no se toca.
- Números: las cuatro piernas arrancadas una vez con puertos propios. `aparato` y `condiciones-version` verdes. `camara` sigue rojo por otra causa (ya lo estaba): espera la distancia inicial de cámara 10,4 y el motor da 6 (cambio de la cámara «más cerca», sin actualizar la pierna). `foto` falla igual con y sin el cambio: su segunda pestaña (el enlace `#foto=`) agota los 60 s de apertura.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/leg1`.
- Siguiente: actualizar en `camara.mjs` la distancia inicial esperada (10,4 → 6).
