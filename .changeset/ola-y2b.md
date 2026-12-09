---
"numinia-engine": minor
---

## 2026-12-08 06:36 · inventario · la reliquia que se lleva es una ficha que se lee (Y2, parte 2) · hecho
- Qué: la reliquia que una persona lleva puesta se ve como cosa del mundo con ficha V1 (`r:<entidad>:<id>` en el estado compartido): rol
  objeto, su nombre y una línea con Competencia, propiedad y Factor de Riesgo, en español e inglés a la vez; la leen las personas cercanas, los
  lectores de pantalla y los agentes (`cards()`). El arma portada lleva la misma línea. Un `objeto@1` de reliquia puede decir `"visible": false`
  y entonces solo lo ve su dueño. En el panel de la Bolsa, la ficha del objeto muestra ahora descripción, Competencia, propiedad y Factor de
  Riesgo (con su consecuencia) como lista, y se lee con el teclado: Enter en el hueco, Tab a la ficha (región con nombre), Tab al botón.
  El texto sale de un solo sitio (`features/inventario/ficha.ts`). Inventario pasa a la versión 5 (campos añadidos al final, solo aditivo).
- Números: `test/inventario-reliquia.test.ts` (6 pruebas) y `tools/e2e-piernas/reliquia-ficha.mjs` (18 comprobaciones, dos páginas, solo teclado).
  Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/y2b`.
- Siguiente: Y2 parte 3 (arrastrar y soltar en el panel); luego Y4.
