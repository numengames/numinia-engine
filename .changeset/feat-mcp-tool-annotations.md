---
"numinia-engine": patch
---

## 2026-12-04 21:30 · agente · Las herramientas del puente MCP dicen si solo leen o si cambian el mundo · hecho
- Qué: `tools/list` del puente MCP de un mundo lleva ahora `annotations` en las 13 herramientas. `leeme_ia`, `mirar`, `oir`, `llamadas` y `esperar_llamada` van con `readOnlyHint: true`; las que cambian el mundo (`decir`, `ir_a`, `usar`, `colocar`, `mover`, `borrar`, `deshacer`, `gesto`) con `readOnlyHint: false`; `borrar` y `deshacer` con `destructiveHint: true`; `ir_a`, `mover` y `borrar` con `idempotentHint: true`; todas con `openWorldHint: false`. Un cliente de IA puede dejar mirar sin pedir un clic a la persona cada vez. Son pistas: el servidor del mundo sigue comprobando cada acción. `ServidorMcp` pasa el campo tal cual y lo omite en una herramienta que no lo tiene.
- Números: `test/mcp-anotaciones.test.ts` (3 pruebas: marca de las 13, tabla sin sobras, herramienta sin marcas); el resto de pruebas del puente siguen en verde.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `feat/mcp-tool-annotations`.
- Siguiente: `mirar` y `oir` con datos estructurados (`structuredContent` y `outputSchema`).
