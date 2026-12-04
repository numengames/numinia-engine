---
"numinia-engine": minor
---

## 2026-12-04 11:30 · movedores · Movedor «paso»: un engranaje o una manecilla que suma un paso fijo por orden · hecho
- Qué: `features/movedores` admite `tipo: "paso"`. Cada orden (alguien cerca con «usar», el receptor `mueve` del cable, o el propio movedor con `espera` > 0) suma el mismo paso (`px,py,pz` metros; `prx,pry,prz` grados) a su postura y lo recorre en `duracion`; tras n órdenes descansa en A + n·paso (ángulos envueltos a ±180°; `ciclo` lo devuelve a A cada tantos pasos). Lo decide el servidor, la huella no cambia. `vaiven` e `interruptor` siguen igual.
- Números: ver el cuerpo del PR (pruebas de `test/movedor-paso.test.ts`, puertas y compilación).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/mover-step`.
- Siguiente: medir el coste del estado con 24 movedores en marcha; poner un movedor desde el constructor (hoy se escribe en `entorno/movedores.json`).
