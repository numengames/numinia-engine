---
"numinia-engine": minor
---

## 2026-12-04 21:30 · puente MCP · la IA acompaña a una persona: «seguir» y «parar» · hecho
- Qué: el puente MCP del mundo gana dos herramientas, `seguir` {persona, distancia 1–5 m, por defecto 2} y `parar`. `seguir`
  hace que el cuerpo de la IA ande detrás de una persona (la que «mirar» nombra, a menos de 20 m) y se quede a esa
  distancia hasta `parar` o `ir_a`; seguir a alguien que no está da un error que dice qué hacer («mira los nombres con
  «mirar»»). `parar` deja a la IA quieta. Se apoyan en `Cuerpo.seguir/parar`, que ya existían: sin atajos de servidor, el
  mundo trata a la IA como a una persona, y el nombre de quien se sigue no se repite fuera del material.
- Números: 2 herramientas nuevas al final de la lista, 1 prueba nueva (`test/mcp-seguir.test.ts`: dos cuerpos en memoria, la
  persona anda 12 m y la IA queda a menos de 3 m; `parar` la deja quieta; seguir a quien no está falla con consejo).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramientas nuevas, nada que deje de funcionar). Commit: rama `feat/mcp-follow-tool`.
- Siguiente: que las recetas del puente (`prompts`) cuenten cuándo acompañar.
