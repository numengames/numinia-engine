---
"numinia-engine": minor
---

## 2026-12-08 10:34 · ia · Ver con los ojos de la IA (primer trozo) · hecho
- Qué: un panel de solo lectura, apagado de serie y que solo existe con `?veria` (herramienta de desarrollo y de QA), enseña lo que percibe una IA que tienes cerca (un habitante o un agente del puente MCP): el mismo texto y los mismos datos que le dan `mirar` y `oir`, reconstruidos solo con lo que tu página ya ve. Lo que escribe la gente va en una única caja `<material>` marcada a la vista; «Leer en voz alta» dice quién es y cuánta gente hay, nunca las palabras ajenas. Lo que solo sabe su cuerpo (a dónde va, hacia dónde mira) no se inventa.
- Cómo: `packages/agent/src/percepcion.ts` arma el texto y los datos de `mirar` y `oir` con funciones puras; `mcp-mundo.ts` las usa con salida idéntica (las pruebas del puente siguen verdes). `apps/plaza/ver-ia-logica.ts` reconstruye la vista desde la página y `apps/plaza/ver-ia.ts` es el panel, cargado perezosamente solo con `?veria` (y `?veria=abierto` lo abre).
- Números: `test/ver-ia.test.ts` y la pierna `tools/e2e-piernas/ver-ia.mjs` (cerebro eco, sin modelo real): misma gente, mismas cosas y mismos objetos que el puente sobre un mundo real.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/ia8`.
- Siguiente: la captura de imagen desde su sitio (dibujo sin pantalla); pasar `?veria` a una fila del Entorno si Pablo quiere que lo encienda el dueño del mundo.
