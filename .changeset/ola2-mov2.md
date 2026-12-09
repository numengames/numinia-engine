---
"numinia-engine": patch
---

## 2026-12-07 22:59 · avatares · En las rampas empinadas ya no queda ningún pie bajo la superficie · hecho
- Qué: tras el arreglo por pie, una rampa de 45° aún hundía un pie hasta 5,7 cm (Nomad) y 6,9 cm (Polybot). Tres causas: la subida del tobillo iba suavizada (un pie que se adelanta cuesta arriba llegaba tarde), el tope de 40 cm se agotaba en el paso largo, y con la rodilla ya en su límite (piernas cortas) el tobillo no podía subir más. Ahora la subida es inmediata y lo que el tobillo no alcanza lo sube el cuerpo entero (las caderas suben, como quien trepa), tras volver a mirar la postura ya con la pierna movida. Solo cliente: ni la simulación ni la huella cambian.
- Números (cm del punto de suela más hundido, peor de los 4 avatares de la casa, antes → después; `tools/medir-pies-cuestas.ts`, `test/pies-cuestas.test.ts`): 45° andando cuesta arriba −6,9 → −0,1; 45° corriendo cuesta arriba −4,8 → −0,2; 35° andando cuesta abajo −1,9 → −0,1; el peor caso de las 16 combinaciones (ángulo × subir/bajar × andar/correr) queda en −0,7. El banco mide ahora también cuánto flota el pie más bajo (sin cambio: 39,6 cm en la fase aérea de la carrera, 7–8 cm andando).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola2/mov2`.
- Siguiente: inclinar el pie a la pendiente (hoy sigue plano: en 45° queda cuña de aire bajo el talón o la punta); mirar la hoja de fotogramas de la rampa de 35° en el navegador.
