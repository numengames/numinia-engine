---
"numinia-engine": minor
---

## 2026-12-04 11:10 · cable · Una persona del mundo puede empezar oculta y el cable la muestra o la oculta (`pnj@1` `oculto`, `muestra` / `oculta`) · hecho
- Qué: `pnj@1` admite `"oculto": true`; los receptores `muestra` / `oculta` del cable (`objeto` = id o nombre exacto) ahora también muestran u ocultan a una persona, igual que a un objeto. Oculta = sin cuerpo ni rótulo, sin ficha, sin «E: hablar», sin marca en el mapa, y el servidor no la deja hablar ni dar misiones; ocultarla cierra las conversaciones abiertas con ella. `pnj` pasa a la versión 7 (estado +`oculto`, aditivo). Pieza genérica: `state.card.hiddenWhen` (campo bool del estado) quita una entrada de `cards()`, de `reachable()` y de `api.within`; `defineFeature` lo valida. Sin `oculto` nada cambia. Doc: `docs/extender/pnj-oculto.md`.
- Números: `test/pnj-oculto.test.ts` 6 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/wire-show-hide-npc`.
- Siguiente: poder elegir una persona en el panel Cable (hoy se escribe su id o nombre); guardar el estado oculto al reiniciar si alguien lo pide.
