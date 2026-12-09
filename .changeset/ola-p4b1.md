---
"numinia-engine": minor
---

## 2026-12-08 05:20 · agentes · Habitantes IA: leen las fichas de las cosas y reciben verbos por escalón (P4b, parte 1) · hecho
- Qué: un habitante con cerebro (escalón 2 o 4) ya percibe las fichas (V1) de las cosas cercanas dentro de su único bloque `<material>` (nombre, papel, descripción, acciones, distancia y si la tiene al alcance), y sus verbos salen de una tabla por escalón (`packages/agent/src/verbos.ts`): el 2 se mueve, gesticula y usa cosas con `usar`; el 4 además construye si el mundo le deja. `habitante@1` admite `verbos` (opcional) para recortar los de su escalón; lo que no le toca se rechaza con una frase clara. Sin el campo, todo igual que antes salvo que ahora también puede usar cosas.
- Números: 9 pruebas nuevas (`test/habitante-verbos.test.ts`, cerebro eco, sin modelo real); huella de la sim sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/p4b1`.
- Siguiente: P4b parte 2 (permiso por rol, H3) y parte 3 (la guía determinista de Alma con su árbol de diálogo).
