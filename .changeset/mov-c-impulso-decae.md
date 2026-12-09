---
"numinia-engine": patch
---

## 2026-12-05 08:30 · movimiento · El empujón se apaga del todo · hecho
- Qué: tras un impulso (dash), el servidor dejaba un resto de velocidad que nunca llegaba a cero (solo hacia un lado), el avatar seguía derivando una pizca y el cliente corregía su posición una y otra vez aunque estuviera quieto.
- Cómo: `decaer()` en `packages/sim/src/index.ts` baja el empujón un octavo redondeando hacia arriba; llega a exactamente 0 con cualquier signo. Test: `test/impulso-decae.test.ts`.
- FORMATO (simulación 7, el cable no cambia): la huella de referencia no se mueve (`fa118f02`, la ejecución de referencia no empuja), pero una grabación con empujones se reproduce distinta.
- Consumo: n/d (subagente).
