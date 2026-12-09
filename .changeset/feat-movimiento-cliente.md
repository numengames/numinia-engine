---
"numinia-engine": minor
---

## 2026-12-04 18:40 · movimiento · El cuerpo se siente mejor al moverse: parada, salto, combate y palanca del móvil · hecho
- Qué: solo cliente, sin tocar la simulación. La animación sigue la velocidad real del cuerpo: al soltar el mando las piernas paran enseguida (sin patinar) y no hay «quieto» de un fotograma al girar. El salto tiene despegue, aire y aterrizaje con un asentón corto; el doble salto hace una voltereta. En combate, quien golpea hace un gesto de ataque y se queda en guardia, y quien recibe un golpe se encoge; los vecinos lo ven. La palanca del móvil es analógica: zona muerta, andar proporcional y una rampa suave hasta correr, sin escalón. Con «reducir movimiento» no hay voltereta ni asentón.
- Números: ver `test/avatares.test.ts`, `test/lucha-cuerpo.test.ts`, `test/ritmo.test.ts`; fotos antes/después en la carpeta de movimiento v1.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `prueba/movimiento-cliente`.
- Siguiente: medir en un móvil real; afinar el umbral andar/trote.
