---
"numinia-engine": patch
---

## 2026-12-04 21:00 · luz · La luz de la noche sale de la luna que se ve; Lumen y quien llega se miran · hecho
- Qué: en el espacio base la luna se dibujaba a 8° y con el rumbo del sol, pero la luz de la noche salía de otra parte (40° y rumbo opuesto): el avatar, visto desde atrás, recibía la luz de la espalda mientras la luna estaba delante. Ahora hay UN sitio para la luna por cielo (`LUNA_BASE` 24° al rumbo del sol; `LUNA_CRECIENTE` 40° al opuesto): el cielo la dibuja ahí y `entorno.ts` ilumina desde ahí. En la plantilla del Taller, `entorno.json` pone la medianoche con más luz clave y de relleno, y la llegada de la gente a un paso de Lumen mirándola; el `giro` de Lumen (-27) la hace mirar de vuelta.
- Cómo: sin llamada de dibujo nueva; una lectura más de una constante. Prueba `night light = the drawn moon` (falla con el código anterior).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch.
- Siguiente: que Lumen gire hacia quien se acerca (hoy solo mira de vuelta al punto de llegada).
