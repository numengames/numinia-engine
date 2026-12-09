---
"numinia-engine": minor
---

## 2026-12-08 11:00 · agentes · el verbo de la Bolsa se llama `ordenar`, no `mover` (VERB1) · hecho
- Qué: la intención de la Bolsa `mover { id, hueco }` compartía nombre con el verbo `mover` del constructor (escalón 4, un objeto del
  mundo), y la tabla de verbos de los habitantes solo conocía el segundo. Ahora el verbo del agente es `ordenar { id, hueco }`
  (escalón 2: toda IA con cerebro tiene cuerpo de jugador y Bolsa, y solo cambia el orden de SUS huecos; el servidor decide, no toca el
  mundo ni pide permiso de construir). El cerebro recibe la herramienta y, dentro del único bloque `<material>`, su Bolsa («hueco · id ·
  nombre · tipo · cuántos», limpia), solo en mundos que tienen la función `inventario` y solo si su escalón y su `verbos` lo dejan. El
  hueco que ve la IA va de 1 a 42 y se manda 0-based. `habitante@1` (código y `schemas/habitante@1.schema.json`) acepta `ordenar`.
  La intención de la función no cambia (sin cambio de protocolo ni de huella); el puente MCP no ofrece verbos de inventario, así que
  no tiene `ordenar`.
- Números: `test/habitante-ordenar.test.ts` (7 pruebas con el cerebro eco, sin modelo), más `habitante-verbos`, `cerebro`,
  `esquemas-publicos`, `inventario-mover`: todo verde.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/verb1`.
- Siguiente: si el puente MCP llega a ofrecer verbos de inventario, que use el mismo nombre `ordenar`.
