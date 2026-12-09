---
"numinia-engine": patch
---

## 2026-12-06 00:30 · vr · Ajuste «Altura del suelo en VR»: corrige el suelo que da el visor, ojos y manos a la vez (J19B) · hecho
- Qué: nuevo ajuste del motor `controles.alturaPieVR` (centímetros, −60…60, de 1 en 1, 0 por defecto, solo VR). Se aplica sobre el espacio de referencia de la sesión (`getOffsetReferenceSpace`), no sobre el avatar, así que los ojos y las manos/mandos suben o bajan juntos; se aplica al entrar y en vivo al cambiarlo, y se devuelve el suelo propio al volver a 0 o al salir. Con 0 el camino es exactamente el de antes (ninguna llamada nueva). La parte pura (`vr-altura.ts`: límite, signo, 0 = sin transformación) tiene pruebas. No sustituye a «Altura en VR» (mueve el rig, para jugar sentado): se suman.
- Números: `test/vr-altura.test.ts` 9 pruebas; pierna IWER en `tools/e2e-vr.mjs` (10 cm sube la cámara 0,10 m). Huella de referencia sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (ajuste nuevo con valor por defecto 0; sin formato nuevo). Commit: rama `ola/j19b`.
- Siguiente: probar en el Quest 3S de Pablo (suelo a 1,11 m); una fila en el menú de dentro de VR si se quiere (hoy solo en el menú de ajustes).
