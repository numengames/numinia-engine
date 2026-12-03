---
"numinia-engine": minor
---

## 2026-12-03 22:40 · misiones · Resultados de la clase por pregunta, sin nombres, para quien dirige el mundo (H2) · hecho
- Qué: quien puede dirigir el mundo (el mismo permiso que el director) abre «Dirigir» → «Resultados de la clase» y ve, por cada pregunta de las misiones, cuántas veces la clase la acertó, cuántas a la primera y cuántas respuestas erróneas hubo, con las más falladas arriba. Se guardan solo esas tres cuentas por pregunta (una clave `r:<misión>` del almacén): ningún jugador, ninguna hora, ninguna sesión. Una pregunta con menos de 3 aciertos dice «pocos datos» y no envía ningún número. «Empezar de cero» (pide confirmar) borra los totales para una clase nueva. Nadie más recibe nada: el servidor rechaza con el texto del director. No hay informe por alumno (espera a la revisión legal: datos de menores).
- Cambio: minor. Plug de misiones v14: intenciones `resultadosClase` y `reiniciarClase`, eventos `clase`, `claseFila` y `claseCero`; trozo de página nuevo `resultados-clase` que se baja al pulsar el botón (no entra en el arranque). Un mundo sin preguntas no escribe nada nuevo y la huella de la simulación no cambia.
- Siguiente: H3 (`tema` y `evaluacion` en el contenido de las misiones del Cosmos); un informe por alumno solo cuando lo autorice la revisión legal.
