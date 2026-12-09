---
"numinia-engine": minor
---

## 2026-12-07 22:56 · banco de IA · una prueba repetible de si una IA puede jugar en un mundo · hecho
- Qué: `tools/banco-ia.ts` (módulo y línea de órdenes) mide si una IA sabe jugar. Levanta en memoria un mundo fijo y pequeño
  (un sitio marcado, un botón, una persona del mundo), mete UN agente por el puente MCP de verdad (se llaman las herramientas por
  nombre con argumentos JSON, como hace cualquier cliente MCP) y le da tres tareas: llegar al sitio, pulsar el botón y hablar con
  la persona hasta que conteste. Cada tarea la juzga el servidor (posición, contador del botón, la línea que la persona mandó), nunca
  lo que el agente diga haber hecho. Devuelve un JSON con ok, ticks y llamadas por tarea, `n/3` y cuántas veces dijo «hecho» sin
  que fuera verdad. Un jugador de referencia con guion saca 3/3; hay también uno que no hace nada (0/3) y uno que miente (0/3).
  Se puede enchufar el jugador de un modelo con `--player <fichero>` (documentado; apagado por defecto, no se lee ninguna clave).
  `PuenteMundo` gana la opción `manual` (sin su reloj de 20 Hz: quien llama da los pasos), apagada por defecto.
- Números: mismo `seed` y mismo jugador dan el mismo JSON byte a byte (el reloj del mundo es virtual: cada llamada cuesta 10
  ticks); la ejecución entera dura menos de 1 s; 10 pruebas nuevas en `test/banco-ia.test.ts`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (pieza nueva, nada que deje de funcionar; la simulación y la huella no cambian). Commit: rama `ola2/ia1`.
- Siguiente: más tareas (construir con `colocar`, seguir a una persona, ser llamada) y ejecutar un jugador con modelo cuando Pablo decida el gasto.
