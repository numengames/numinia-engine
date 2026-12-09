---
"numinia-engine": patch
---

## 2026-12-07 10:10 · agentes · Un agente puesto a mano en aventura/agentes/ entra sin reiniciar · hecho
- Qué: la puerta de las IA de fuera solo leía `aventura/agentes/` al arrancar y tras `/agente añadir|quitar`; un fichero puesto a mano (lo que la propia herramienta `agente.ts nuevo` ofrece) no valía hasta reiniciar el mundo. Ahora un billete de un id que no está en la lista vuelve a leer la carpeta, como mucho una vez cada 5 s (`RELEER_MS`), así una ráfaga de billetes desconocidos no lee el disco cada vez. Sale de la QA: meter a una IA en el mundo de QA sin echar a quien ya está dentro.
- Números: `test/puerta.test.ts` 6/6 (uno nuevo: no entra, se pone el fichero, a los 4,999 s sigue fuera, a los 5 s entra).
- Consumo: sin medir · claude-opus-5-5.
- Cambio: patch. Commit: branch `fix/agent-file-by-hand`.
- Siguiente: nada.
