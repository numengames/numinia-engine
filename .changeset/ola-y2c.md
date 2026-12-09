---
"numinia-engine": minor
---

## 2026-12-08 10:00 · inventario · mover objetos de hueco en la Bolsa: arrastrar, dedo, teclado y agente (Y2, parte 3) · hecho
- Qué: cada objeto de la Bolsa tiene su hueco (0 a 41) y lo decide el servidor. La intención nueva `mover { id, hueco }` pone el objeto
  en un hueco libre o lo cambia de sitio con el que lo ocupa; lo que llevas en las manos solo va a un hueco libre; un hueco que no existe
  se rechaza diciendo el rango. Una Bolsa guardada antes se lee en el orden de siempre y los huecos duplicados se reparan. En el panel,
  cualquier objeto se puede arrastrar a cualquier hueco con el ratón o con el dedo (mantén ~0,3 s y arrastra; un dedo que se mueve antes
  solo desplaza el panel, y el tiempo lo miden las marcas de los eventos), y lo mismo con el teclado: Enter elige, Enter coge, flechas
  eligen hueco, Enter suelta, Escape lo deja donde estaba; también con el botón «Mover» de la ficha. Un agente usa el verbo `mover`
  (`spoken: "mover un objeto a otro hueco"`). Cada paso se dice por el aviso del panel. Arma y reliquia siguen yendo al equipo y de vuelta
  arrastrando. Inventario pasa a la versión 6 (campo e intención añadidos, solo aditivo).
- Números: `test/inventario-mover.test.ts` (10 pruebas) y `tools/e2e-piernas/bolsa-mover.mjs` (27 comprobaciones: ratón, dedo y teclado en
  una página, la otra no ve nada; recarga conserva los huecos). Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/y2c`.
- Siguiente: Y4.
