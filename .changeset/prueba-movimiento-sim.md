---
"numinia-engine": minor
---

## 2026-12-04 19:00 · movimiento · El cuerpo acelera y frena: andar en 0,15 s, correr en 0,3 s, parar en 0,1-0,15 s · en curso
- Qué: el personaje ya no pasa de quieto a 3 o 6 m/s en un tic. Acelera (andar en 0,15 s, correr en 0,30 s), frena (parar un correr en 0,15 s y 0,3 m) y da la vuelta más rápido de lo que arranca; en el aire controla la mitad.
- Cómo: `packages/sim`: el cuerpo guarda su velocidad horizontal (`vx`, `vz`) y la acerca a la de la palanca con `GROUND_ACCEL`, `GROUND_BRAKE` y `AIR_CONTROL`; un muro le quita la velocidad que lo frena. El estado propio del SNAPSHOT lleva 10 bytes más.
- Tiempo de coyote (150 ms para saltar tras salir de un borde, conservando el salto en el aire) y el búfer de salto de 150 ms (ya existía; ahora con prueba).
- Formato: CAMBIO DE FORMATO (sim 5, wire 3): la huella de referencia pasa de `a4cd99ce` a `e6b3a1ce`. Falta la línea de `AGENTS.md` (fichero protegido).
- Cambio: minor. Rama local `prueba/movimiento-sim`, sin PR.
- Salto variable (paso 3): un botón nuevo `BTN_JUMP_RELEASED` (bit 16, aditivo; sin él nada cambia): al soltar la tecla o el botón de saltar mientras subes, la gravedad es x3 y el salto se queda en un saltito (~0,5 m); mantenido llega a 1,5 m. La página lo manda con `apps/plaza/salto-sostenido.ts`; VR, mando y agentes siguen saltando completo. No cambia la huella.
- Doble salto más amable (paso 4): el salto en el aire vale el 75 % del impulso del suelo (`AIR_JUMP_V`): dos saltos llegan a ~2,3 m (antes 3 m). La huella de referencia final del paso 4 es `e6b3a1ce`.
- Impulso (paso 5): una función nueva, `impulso` (`features/impulso/`): 4,5 m hacia donde vas, una vez por segundo, en el suelo y una vez más en el aire. Tecla T, botón «Impulso» en pantalla, verbo `impulso` (`dar un impulso`) para agentes. Lo decide el servidor (`api.enSuelo` nuevo en el enchufe; el empuje es una orden grabada, `empujar`): no cambia la huella.
