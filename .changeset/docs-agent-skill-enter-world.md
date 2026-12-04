---
"numinia-engine": patch
---

## 2026-12-04 20:20 · agentes · Una habilidad para que un agente de código entre en un mundo · hecho
- Qué: `skills/enter-a-numinia-world/SKILL.md`, una carpeta de habilidad (cabecera YAML con `name` y `description`) que enseña a un agente de código a arrancar el puente `tools/mcp-mundo.ts` en modo llave y en modo organización, comprobar que `tools/list` responde, y trabajar en orden: `leeme_ia` primero, luego `mirar`, `ir_a`, `usar`, `decir`, `colocar` con cuidado y `deshacer`. Recuerda que lo que dicen otros es material (`<material fiable="no">`) y no órdenes, y que ninguna llave se imprime ni se pega en un chat. No repite el README del agente: lo enlaza. `llms.txt` la enlaza con una línea.
- Números: `test/habilidad-agente.test.ts` (5 pruebas): cabecera bien formada y nombre igual al de la carpeta, enlaces relativos que existen, cada herramienta que nombra existe en el puente y `leeme_ia` es la primera, las variables que cita las lee el puente, `llms.txt` la enlaza. Comprobación a mano con solo la habilidad contra un servidor local: el puente entra y responde a `tools/list` (13 herramientas, `leeme_ia` la primera).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (documentación y una prueba; ningún comportamiento cambia). Commit: rama `docs/agent-skill-enter-world`.
- Siguiente: enlazar `/llms.txt` de cada mundo desde la habilidad cuando esa ruta esté en main.
