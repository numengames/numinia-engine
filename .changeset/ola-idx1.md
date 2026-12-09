---
"numinia-engine": patch
---

## 2026-12-08 12:00 · funciones · Índice de funciones: docs/FUNCIONES.md · hecho
- Qué: `docs/FUNCIONES.md` lista cada carpeta `features/<id>/` con su `feature.ts` (para qué, verbos con su nombre hablado, eventos, si tiene interruptor y su página de `docs/extender/`). Lo escribe `npm run indice:funciones` (`tools/indice-funciones.ts`, lee las mismas declaraciones que `npm run describe -- --catalogo`); una línea en `docs/MAPA.md` apunta a él. `test/indice-funciones.test.ts` falla, con el comando a ejecutar, si una función falta o el fichero está viejo.
- Números: 44 carpetas, 45 filas (misiones declara dos funciones); sin cambios en la simulación ni en la huella.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/idx1`.
- Siguiente: README por función (fuera de este corte).
