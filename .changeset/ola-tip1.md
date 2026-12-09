---
"numinia-engine": patch
---

## 2026-12-08 00:46 · D1 tipos · Trinquete estricto: los 8 archivos de dibujo peores a 0 errores · hecho
- Qué: ocho archivos de dibujo de `packages/render` (agua, cielo analítico, entorno, partículas, multitud, material del espacio base, árboles y terreno) quedan sin errores de tipos estrictos; solo tipos, el dibujo no cambia.
- Números: errores de tsc estricto 286 → 208 (−78) en 127 → 114 archivos; `tools/tipos-permitidos.json` bajado con `npm run tipos -- --fijar`. Tipos nuevos en `packages/render/src/nodos-tipos.ts` (borrados al ejecutar: sin coste en el paquete).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/tip1`.
- Siguiente: el resto de `packages/render` (15 archivos) y `apps/plaza`, `test`.
