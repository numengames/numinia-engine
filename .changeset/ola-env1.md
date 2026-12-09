---
"numinia-engine": patch
---

## 2026-12-07 23:41 · tools · Una tabla de todas las variables de entorno · hecho
- Qué: `docs/extender/variables-de-entorno.md` lista las 137 variables de entorno que lee el código (servidor, habitantes, herramientas, comprobaciones, despliegue): qué hace, valor por defecto, quién la lee, si es secreta y en qué fichero se lee primero. Se genera con `npm run variables:entorno` (`tools/variables-entorno.ts`) a partir del código y de `docs/variables-entorno.json` (escrito a mano). `test/variables-entorno.test.ts` falla si una variable nueva no tiene descripción, si una entrada ya no se lee o si la tabla está desactualizada, y dice el comando para arreglarlo.
- Números: 137 variables leídas; el generador tiene 92 líneas; no cambia ningún valor por defecto ni el motor.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/env1`.
- Siguiente: añadir las variables de los scripts de shell (`tools/*.sh`, instalador) si hace falta; hoy quedan fuera del escaneo.
