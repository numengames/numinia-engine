---
"numinia-engine": minor
---

## 2026-12-04 21:45 · puente MCP · dos recetas listas para la IA (prompts) · hecho
- Qué: el servidor MCP del puente anuncia la capacidad `prompts` y contesta `prompts/list` y `prompts/get` con dos recetas: «visita_guiada»
  (mira, recorre las cosas al alcance, cuenta qué hay y para con quien le hable) y «construir_segun_el_dueno» (lee `leeme_ia` primero,
  propone antes de colocar y deshace si se lo piden). Son texto fijo, iguales en todos los mundos; solo sugieren un orden de trabajo y
  más cuidado, no dan permisos (los decide el servidor). Un nombre que no existe da el error -32602; un servidor sin recetas no
  anuncia la capacidad. Los `instructions` del puente las nombran.
- Números: 1 fichero nuevo (`packages/agent/src/recetas-ia.ts`), `ServidorMcp` gana la opción `recetas`; 1 prueba nueva
  (`test/mcp-recetas.test.ts`: lista dos, cada una se lee, un nombre desconocido da -32602) y 3 líneas en la prueba del puente real.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (capacidad nueva, nada que deje de funcionar). Commit: rama `feat/mcp-prompts`.
- Siguiente: que las recetas hablen de `seguir` y `parar` cuando estas herramientas estén en el puente.
