---
"numinia-engine": patch
---

## 2026-12-05 21:00 · render · El entorno se compila antes de dibujarse: cambiar la curva de tono, la niebla o el cielo en directo ya no da un tirón (H12c) · hecho
- Qué: cuando el entorno cambia una de las claves con que three identifica cada material (curva de tono, niebla sí/no/nodo, luz de entorno, sombra del sol, fondo, XR), la página ya no deja que el siguiente fotograma enlace todos los programas del mundo: `claves-escena.ts` detecta el cambio (solo tipos, nunca valores: un ciclo de día no cuesta nada), el dibujo conserva la última imagen desde ese mismo fotograma, el mundo se compila con `compileAsync` para el estado nuevo y, si cambió la curva de tono, también el pase de salida a pantalla (`salida-tono.ts`; el quad no está en la escena y `compileAsync(scene)` no lo ve). Antes del fin de la carga no se retiene nada. `luzCambiada` retiene el dibujo de forma síncrona (antes en un microtask) y `view.busy()` es cierto durante la retención.
- Números: ver `docs/extender/precompilar-entorno.md` y la hoja de resultados de la rama; banco `tools/e2e-piernas/entorno-cambio.mjs` (lenta). `test/claves-escena.test.ts`: 6 pruebas sin GPU. Huella de referencia sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (sin formato nuevo; `view.precompilarEntorno`, `view.salidasPreparadas` y `view.compiles().claves` son aditivos). Commit: rama `ola/h12c`.
- Siguiente: el primer horneado del cielo para la luz (PMREM) enlaza el material del cielo dentro de su propio pase; precompilarlo con el cambio de tipo de cielo.
