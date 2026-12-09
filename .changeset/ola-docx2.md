---
"numinia-engine": patch
---

## 2026-12-07 23:41 · docs · Páginas de extender para frases, ficha-mundo y avatar · hecho
- Qué: tres páginas nuevas en `docs/extender/` (`frases.md`, `ficha-mundo.md`, `avatar.md`), cada una con cómo se enciende, verbos, eventos, estado, límites, mensajes de rechazo, permisos, camino accesible y tests, con citas `fichero:símbolo`; una línea de índice por página en `docs/EXTENDER.md`. Nueva guarda `test/docs-extender-citas.test.ts`: toda ruta entre comillas invertidas en `docs/extender/*.md` existe y todo `ruta:símbolo` está en su fichero.
- Números: sin cambios de código; la guarda revisa 51 páginas.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/docx2`.
- Siguiente: las demás piezas sin página (ver DOCX1).
