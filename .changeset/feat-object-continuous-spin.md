---
"numinia-engine": minor
---

## 2026-12-04 09:35 · objetos · Un objeto puede girar solo: `giraEje` + `giraVpm` · hecho
- Qué: un objeto de `objetos` admite dos campos opcionales, `giraEje` (`ninguno`, `x`, `y`, `z`) y `giraVpm` (−120…120 vueltas por minuto), que lo hacen girar en la página cuadro a cuadro (portales, tubos, hélices). Solo cliente: nada por la red, la simulación y la huella no cambian. Quieto con «Reducir movimiento», a más de 40 m o a tu espalda, y no despierta el bucle de dibujo si no se ve. Sin los campos, el objeto se dibuja igual que antes.
- Números: ver el cuerpo del PR (pruebas de `test/giro-objeto.test.ts`, puertas y compilación).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/object-continuous-spin`.
- Siguiente: poner el giro desde el constructor (hoy se escribe en `datos/objetos.json`); medir el calor de un móvil con muchos objetos girando.
