---
"numinia-engine": patch
---

## 2026-12-07 10:20 · rendimiento · El tope de fps ya no baja a 37 en pantallas de 75 Hz · hecho
- Qué: `createPower().shouldDraw` (`packages/render/src/power.ts`) medía el tope como «tiempo desde el último dibujo ≥ intervalo», lo que redondea cada cuadro hacia arriba a un número entero de avisos de la pantalla: con tope 60, una pantalla de 75 Hz dibujaba a 37,5 fps (1 de cada 2 avisos), una de 90 Hz a 45, una de 144 Hz a 48 y una de 165 Hz a 55. Ahora el tope es una media: guarda la hora del siguiente dibujo, la mueve un intervalo por dibujo y arrastra el resto; tras una parada o al pasar de reposo a activo vuelve a empezar desde «ahora», sin ráfagas. Los topes de 30, 12 y 120 también se mantienen en cualquier frecuencia. Los topes y la resolución dinámica no cambian.
- Números: motor real (bucle de `apps/plaza`) en Chromium sin pantalla sobre una RTX 4080 real (ANGLE GL, WebGL2, 2560x1440, ratio 1, 41 llamadas, 48 k triángulos, 0,4–0,8 ms de CPU por cuadro) con una pantalla simulada de N Hz: 75 Hz 37,6 → 60 fps, 90 Hz 45 → 60, 144 Hz 48,1 → 56,6 (60 en la prueba unitaria; una parada de 55 ms en la medida), 165 Hz 55 → 60,1, 60 Hz 59,8 → 60. `test/power.test.ts`: 3 pruebas nuevas, 2 fallan antes y pasan después (18/18).
- Consumo: semana 3 % · Sonnet 5.5.
- Cambio: patch (un tope que se aplicaba mal; ningún formato ni la huella de la simulación cambian). Commit: rama `qa/fps-pc`.
- Además (decisión del dueño, 2026-12-07, pantalla de 144 Hz): en automático el escritorio dibuja a la tasa de su pantalla hasta 120 (`ESCRITORIO_AUTO_FPS`; antes 60): 144 Hz → ~120, 75 Hz → 75. La resolución dinámica sigue midiendo el coste contra 60 fps (`PRESUPUESTO_BASE_FPS`), así nunca se pierden píxeles por perseguir cuadros por encima de 60. El móvil, el reposo, la batería y las calidades elegidas no cambian. `limits.json` target_fps del escritorio 60 → 120. `test/power.test.ts` 20/20.
- Siguiente: la puerta de coste de los efectos (`posproceso-politica.ts`) mide el intervalo entre dibujos y no el coste real; con el fallo antiguo podía apagar bloom/AO en una pantalla de 75 o 144 Hz.
