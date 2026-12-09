# La voz de una IA (IA2): `hablar` en el puente MCP

Una IA que entra por el puente (`tools/mcp-mundo.ts`) podía escribir (`decir`: burbuja y línea de chat). Con `hablar {texto, canal?}` además **se la oye**
desde su cuerpo, como a una persona con voz de proximidad: quien está a menos de `VOZ_RADIO_M` (30 m) y la tiene a la vista recibe los mismos
mensajes de voz (tipo 11, códec 2 = µ-law 16 kHz mono, tramas de 20 ms) que el servidor ya reenvía de una persona; el servidor no se entera de que es una IA
y aplica los mismos límites. La página no cambia: ya sabe reproducir esas tramas.

- **El motor de voz es del dueño.** El puente no importa `node:`; quien lo construye le pasa `voz: (texto) => Promise<Int16Array | Float32Array>`
  (PCM mono a 16 000 Hz; contrato en `packages/agent/src/voz-ia.ts`). El lanzador `tools/mcp-mundo.ts` lo arma con `--voz-cmd "<comando>"` (o
  `AGENTE_VOZ_CMD`): un programa que lee el texto llano por stdin (nunca en la línea de comandos) y escribe por stdout PCM crudo s16le a 16 kHz mono o un
  WAV (16 bits o float; se convierten 8 kHz y los múltiplos de 16 kHz; otro ritmo se rechaza diciendo qué cambiar). Máximo 30 s para el comando. No se
  instala ningún motor ni dependencia.
- **Sin motor, `hablar` sigue en la lista** y actúa como `decir`, avisando de que no tiene voz (así una IA que lo use no se queda muda).
- **El gemelo escrito va siempre primero**: la línea de chat y el bocadillo salen igual que con `decir` (mismas reglas: nada de `/órdenes`, dormida
  solo si la llaman), con el texto ya sin formato (etiquetas, negritas y enlaces se dicen y se escriben como texto llano). Si el motor falla, la
  línea queda escrita y la IA lo sabe.
- **Ritmo y topes**: una trama cada 20 ms (50 por segundo, por debajo de `VOZ_TRAMAS_S` = 60 del servidor), sin ráfagas aunque un temporizador
  llegue tarde; como mucho 20 s de voz por llamada (`HABLAR_MAX_S`; lo que sobra no se dice y se avisa). Una frase cada vez: un nuevo `hablar` (o
  `parar()` del puente, o perder la conexión) corta la anterior, que contesta «la cortaron».
- No oye a nadie (voz a texto): fuera de esta pieza. Pruebas: `test/mcp-hablar.test.ts`, `test/mcp-hablar-cmd.test.ts`. En un navegador real (IA7): `node tools/e2e-piernas/ia-habla.mjs` — una página junto a la IA recibe la línea de chat y las tramas de voz, otra a 45 m no recibe ninguna trama (y solo la línea si es de «zona»).
