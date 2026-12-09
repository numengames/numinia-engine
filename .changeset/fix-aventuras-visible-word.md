---
"numinia-engine": patch
---

## 2026-12-04 17:30 · textos · la palabra visible es «aventura» · hecho
- Qué: lo que una persona ve u oye dice «aventura» / «adventure», ya no las palabras antiguas (decisión de Pablo, 2026-12-04): botón y libro (J), aviso y mapa, ficha, bolsa, VR, nombres hablados y avisos de la pieza `misiones`, frases del cable, mensajes del servidor y textos de las plantillas de mundo y del mundo de ejemplo. Los ids, nombres de fichero, claves, formatos (`mision@1`) y el campo `mision` no cambian.
- Cambio: patch. Prueba nueva `test/palabra-aventura.test.ts` (etiquetas, nombres hablados, avisos y ninguna cadena de la página con las palabras antiguas).
- Siguiente: los PR abiertos sobre `features/misiones` pueden chocar en los textos; los mensajes de validación de `formato.ts` para quien programa se quedan como están.
