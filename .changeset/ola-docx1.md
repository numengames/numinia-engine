---
"numinia-engine": patch
---

## 2026-12-07 23:39 · docs · Páginas de extender para cerradura y teletransporte · hecho
- Qué: `docs/extender/cerradura.md` y `docs/extender/teletransporte.md` (inglés, ≤ 60 líneas): qué es cada pieza, cómo se enciende (ninguna tiene interruptor en Entorno; `datos/<pieza>.json` y `aparicionFoto`), cada verbo con sus campos, límites y rechazos, eventos y quién los recibe, estado y ficha, camino accesible, permisos, lo que no hacen y las pruebas que las cubren. Cada afirmación cita `fichero:símbolo`. Dos líneas en el índice de `docs/EXTENDER.md`.
- Números: `test/docs-extender-citas.test.ts` (3 pruebas): todo fichero citado entre comillas invertidas en `docs/extender/*.md` existe, y las dos páginas nuevas existen, son cortas y están en el índice. Los dos ejemplos JSON se cargaron con el `FileStorage` y la parte de servidor reales.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (documentación y una prueba; ningún comportamiento cambia). Commit: rama `ola/docx1`.
- Siguiente: lo mismo para las piezas que sigan sin página (`docs/extender/` frente a `features/`).
