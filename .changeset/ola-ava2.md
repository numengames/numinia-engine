---
"numinia-engine": patch
---

## 2026-12-08 15:29 · cliente · Una página que se atasca ya no pierde a la gente que ve (AVA2) · hecho
- Qué: la pata `avatares.mjs` fallaba a ratos (sobre todo la mitad de Firefox). Dos causas, con evidencia: (1) producto: `remotePositions` olvidaba a un remoto cuando el reloj de pared pasaba de 2 s sin su último paquete, aunque la página llevara ese tiempo atascada con los paquetes sin leer; el cuerpo y el VRM se quitaban y se volvían a vestir un momento después. Ahora solo se olvida si llegó algún paquete posterior que ya no lo lista. (2) pata: dos pestañas nacen hasta ~113 m una de otra y el VRM se lleva solo a menos de 45 m; la mitad «otro motor» no andaba y se quedaba sin ver el VRM del otro. Ahora las dos mitades usan la misma aproximación (a la carrera, tope de 20 s sin cambios), y la pata nombra el paso que falla.
- Números: pata antes, 3 de 9 pasadas OK bajo carga 10-23; después, ver el informe de la ola. Pruebas nuevas en `test/olvido-remotos.test.ts` (rojo antes del arreglo, verde después).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/ava2`.
- Siguiente: ninguno.
