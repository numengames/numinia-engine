---
"numinia-engine": minor
---

## 2026-12-07 23:10 · ia · Construir hablando: la IA coloca lo que pides, con tu permiso y deshacible por ti · hecho
- Qué: una persona pide en el chat «una mesa aquí» y la IA habitante la coloca con el permiso de ESA persona; queda firmado por ella y entra en su pila de deshacer. Apagado por defecto (nuevo `cerebro.obraPorPersona` en `habitante@1`, tope por persona y día).
- Cambio: minor, aditivo: intent `encargo` en `objetos` (campo nuevo, sin tocar la huella ni el formato); `cerebro.obraPorPersona` opcional. Sin el campo, nada cambia. Pruebas con el cerebro eco (`test/ia-construir.test.ts`); doc `docs/extender/construir-hablando.md`.
- Siguiente: que la IA diga la hora de renovación del cupo y que el dueño vea el gasto por persona (el cupo ya se guarda en el almacén del mundo y sobrevive a reinicios).
