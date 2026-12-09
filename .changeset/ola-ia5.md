---
"numinia-engine": minor
---

## 2026-12-08 03:25 · habitantes · Vecino IA con tope diario de turnos (IA5) · hecho
- Qué: `habitante@1` gana `cerebro.topeDiario` (opcional, 0–10000): turnos de modelo por día UTC, contados en disco (`habitantes-turnos.json` en `<mundo>/estado/` o `/var/lib/numinia-habitantes`), sobreviven a un reinicio y vuelven a cero a las 00:00 UTC. Gastados, dice una sola vez una línea fija y honesta (es/en) y calla hasta el día siguiente; con 0 nunca llama a un modelo; siempre empieza diciendo que es una IA. Sin el campo, todo igual. Página `docs/extender/habitante-tope-diario.md`.
- Números: `test/habitante-tope-diario.test.ts` (cerebro eco, sin modelo ni clave); la huella de la simulación no cambia.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/ia5`.
- Siguiente: aviso al dueño cuando se gasta el tope, y un reparto del día entre personas.
