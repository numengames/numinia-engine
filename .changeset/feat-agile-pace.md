---
"numinia-engine": minor
---

## 2026-12-04 11:12 · movimiento · El mundo se mueve ágil: andar 3 m/s, correr 6 m/s, y un ajuste «Ritmo al moverte» · hecho
- Qué: en pantalla (teclado, palanca táctil, mando) la palanca a tope anda a 3 m/s y correr va a 6 m/s; antes 1,5 y 4, que se sentía lento. Un ajuste nuevo en Ajustes › Controles, «Ritmo al moverte», deja elegir Pasear (la mitad del andar del mundo), Normal (su andar, por defecto), Trotar (a medio camino de su correr) o Correr (su correr); Mayúsculas y el borde de la palanca táctil siguen corriendo. En VR no cambia nada: 1,5 m/s al 100 %, 4 m/s al borde de la palanca, «Velocidad al andar en VR» hasta 200 %, y nunca por encima del paso del mundo. Los mundos que fijan su `movimiento` en `entorno.json` siguen con el suyo.
- Cómo: `SPEED`/`RUN_SPEED` del sim pasan a 3/6 m/s (6 m/s = 0,3 m por tic, menos que el radio del cuerpo, el tope ya publicado para los mundos). Los ritmos más lentos se piden con un empujón más corto y, por encima del andar, con el botón de correr: el servidor no ve ninguna velocidad que no permitiera ya. La VR pide su ritmo humano dentro del paso del mundo (`vr-paso.ts`, `ANDAR_VR`/`CORRER_VR`).
- Formato: CAMBIO DE FORMATO de la simulación (formato 4): la huella de referencia pasa de `7e630965` a `a4cd99ce`, fijada en las pruebas. Falta actualizar la línea de la huella en `AGENTS.md` (fichero protegido; lo hace Pablo).
- Números: `npm run gates` en verde (3425 pruebas; plaza de 1.000 p99 7,5 ms; 26,7 kbit/s por persona; página 673 kB gz). `test/ritmo.test.ts` mide los cuatro ritmos en el sim real, en la casa y en mundos con su propio paso; `test/vr-velocidad.test.ts` comprueba que la VR sigue a 1,5/4 m/s.
- Consumo: sin medir · Opus 5.5.
- Cambio: minor. Commit: rama `feat/agile-pace`, PR #394.
- Siguiente: probarlo en el navegador, el móvil y las gafas (las pruebas de navegador no arrancan en esta máquina).
