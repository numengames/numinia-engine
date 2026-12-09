---
"numinia-engine": patch
---

## 2026-12-09 05:50 · pruebas · Las piernas «foto» y «bolsa-mover» caben en su tope de 120 s · hecho
- Qué: las dos piernas del navegador dibujaban cada fotograma al máximo de píxeles en un renderizador por software, y ahí se iba casi todo el tiempo. Ahora piden al motor la resolución mínima para el fotograma en vivo (`power.setResolucion`) y la de «foto» guarda la preferencia de resolución al 50 % antes de cargar la página de PC. La imagen de la foto no cambia: `capturar()` la vuelve a dibujar a 2× por su cuenta y la pierna sigue comprobando 2560×1440 y sus píxeles. Cada comprobación y cada espera se queda como estaba; no se sube ningún tope.
- Números: foto 191 s → ~43 s; bolsa-mover 203 s → ~76-89 s (a solas, con otras ~10 tareas cargando el equipo; el tope sigue en 120 s).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo dos piernas de prueba; ningún código del producto cambia). Commit: rama `ola/leg10`.
- Siguiente: si bolsa-mover vuelve a rozar el tope, recortar el paseo hasta Alma y la recogida de los tres objetos (unos 40 s).
