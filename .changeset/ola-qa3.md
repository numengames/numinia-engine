---
"numinia-engine": patch
---

## 2026-12-05 23:50 · plaza · La consola de la página en el registro de sesión: modo completo con ?qa=consola (QA3) · hecho
- Qué: el informe de errores de la página (5 errores de 160 caracteres, sin pila ni avisos) sale del `main.ts` a `apps/plaza/consola-informe.ts`, con pruebas. Por defecto envía exactamente lo mismo que antes. Con `?qa=consola`: 50 errores y 50 avisos (`console.warn`) de 600 caracteres, con la pila (8 líneas, 800 caracteres); sin caracteres de control, y cada informe se recorta (primero la pila) para caber en un marco de 1000 bytes. El servidor acepta los campos nuevos (`pila`, `completo`, clase `aviso`) con presupuesto propio (50 por clase y sesión) sin quitar sitio a los 10 errores normales, y una clase desconocida se rechaza diciendo una vez en el log cuáles acepta. `npm run sesiones` enseña la pila y los avisos.
- Números: `test/consola-informe.test.ts` 15 pruebas; el informe más grande con caracteres de 4 bytes ocupa ≤ 1000 bytes. Huella de referencia sin cambios. Pierna `tools/e2e-piernas/consola.mjs`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (aditivo: campos opcionales y una clase nueva de informe, `sesiones.ts`). Commit: rama `ola/qa3`.
- Siguiente: QA1 puede unificar la lectura de `?qa=` (aquí una lectura local de la lista).
