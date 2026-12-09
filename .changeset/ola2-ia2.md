---
"numinia-engine": minor
---

## 2026-12-07 22:56 · puente MCP · la IA habla con voz: «hablar» · hecho
- Qué: el puente MCP gana la herramienta `hablar` {texto, canal?}. Hace lo mismo que `decir` (bocadillo y línea de chat: el
  gemelo escrito, siempre primero) y, si el puente tiene motor de voz, dice la frase en voz alta: el audio del motor (PCM mono a
  16 kHz) se parte en tramas µ-law de 20 ms y se envía como mensajes de voz (tipo 11, códec 2), una trama cada 20 ms (50 por
  segundo, por debajo del tope de 60 del servidor), como el micrófono de una persona. Los oye quien está a menos de 30 m y la tiene
  a la vista; el servidor no cambia ni distingue a la IA. Como mucho 20 s por llamada; una frase cada vez (un `hablar` nuevo corta
  el anterior, que contesta «la cortaron»); el texto va sin formato. Sin motor de voz sigue en la lista, actúa como `decir` y lo dice.
- Cambio: el motor de voz se enchufa desde fuera (el puente no importa `node:`): opción `voz` de `PuenteMundo` y, en el
  lanzador, `--voz-cmd "<comando>"` / `AGENTE_VOZ_CMD` (un programa que lee el texto por stdin y escribe PCM s16le 16 kHz o un WAV;
  se convierten 8 kHz y múltiplos de 16 kHz). Nada nuevo en npm, ningún motor incluido, la página no cambia, huella y formato
  de red intactos.
- Números: 1 herramienta nueva (16 en total), 2 ficheros nuevos de código (`voz-ia.ts`, `voz-cmd.ts`), 2 de prueba
  (`test/mcp-hablar.test.ts` con reloj falso y un mundo en memoria; `test/mcp-hablar-cmd.test.ts` con el lanzador real y un
  servidor real). Pruebas: el listener a 8 m recibe las 25 tramas en orden y el de 60 m ninguna; el servidor no descarta ninguna.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (herramienta nueva, nada que deje de funcionar). Commit: rama `ola2/ia2`.
- Siguiente: oír a la gente (voz a texto) espera una decisión del dueño; códec Opus fuera de esta pieza.
