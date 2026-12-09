---
"numinia-engine": minor
---

## 2026-12-05 20:50 · lucha · Las habilidades enseñan su enfriamiento · hecho
- Qué: las tres casillas de habilidad (teclas 1-3) se oscurecen cuando el servidor confirma que usaste una, y una sombra baja de arriba abajo durante su enfriamiento con los segundos que faltan en grande. Si pulsas antes, no se envía nada y la página dice «X se está recargando (N s)», como mucho una vez por segundo; la etiqueta para lector de pantalla dice «Recargando, N s». Con «Reducir movimiento» la sombra no se mueve y solo cuentan los números.
- Números: una transición CSS por uso, nada por cuadro; los números se refrescan como mucho 10 veces por segundo y solo mientras algo se enfría. Sin evento nuevo, sin cambio de formato ni de huella. Pruebas: `test/lucha.test.ts` y `test/hud-personaje.test.ts`.
- Consumo: sin medir · Opus 5.5.
- Cambio: minor. Commit: rama `feat/lucha-cooldown-sweep`.
- Siguiente: el golpe simple (E, 0,6 s) aún no enseña su enfriamiento; barra de vida propia en el HUD (hoy `jugadorHerido` solo da un aviso).
