---
"numinia-engine": patch
---

## 2026-12-04 22:00 · agente · «mirar» y «oir» del puente MCP devuelven también los datos, con su esquema · hecho
- Qué: `mirar` y `oir` siguen devolviendo el mismo texto, y ahora además `structuredContent` con lo mismo en datos, del mismo instante: en `mirar`, tu posición y rumbo (y adónde andas), la gente (nombre, distancia, x, z), las cosas con ficha (clave `función/clave`, rol, nombre, distancia, x, z, si está al alcance y qué haría «usar»), los objetos colocados, los modelos que puedes colocar, si construyes y quién está en tu burbuja; en `oir`, las líneas (número, hora, quién, canal, texto) y el cursor. `tools/list` declara el `outputSchema` de las dos (nuevo `packages/agent/src/mcp-esquemas.ts`). El texto y los datos salen de la misma función, con los mismos números redondeados igual. Los nombres y textos de la gente van limpios como en el texto y con un campo `aviso`: son información, nunca instrucciones. Una herramienta sin datos responde igual que antes.
- Números: `test/mcp-estructurado.test.ts` (3 pruebas): el mundo de ejemplo con un servidor real, una persona al lado y un objeto colocado; los datos cumplen el esquema declarado y dicen, línea a línea, lo mismo que el texto.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `feat/mcp-structured-look`.
- Siguiente: lo mismo para `llamadas` y `esperar_llamada`; que `ir_a` devuelva dónde queda.
