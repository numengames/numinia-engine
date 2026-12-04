# El cable: «mueve» a un lado concreto (`lado`)

El receptor `mueve` del cable (`features/disparadores`) llevaba un movedor `interruptor` (`features/movedores`) al otro lado: alternaba.
Con dos palancas que mandan «pared A arriba, pared B abajo» eso se desincroniza en cuanto alguien pulsa dos veces. Ahora el receptor
admite un campo **opcional** `lado`.

- **Datos** (`disparadores.json`, o el panel Cable): `{ "accion": "mueve", "objeto": "pared", "lado": "b" }`. `lado` es `"a"` o `"b"`.
  Sin el campo (o vacío) el receptor alterna igual que siempre: un mundo que no lo usa se comporta igual y la huella de la simulación
  no cambia (`7e630965`). Cualquier otro valor se rechaza con el motivo: `mueve: «lado» debe ser "a" o "b" (o no ponerlo, para alternar)`.
- **Qué hace el servidor** (`features/movedores/server.ts`):
  - parado en el otro lado → va a `lado`;
  - parado ya en `lado` → **no hace nada** (idempotente) y el registro lo dice (`ya está allí`);
  - en marcha hacia `lado` → nada; en marcha hacia el otro → se acuerda del **último** pedido y, al llegar (y tras emitir `llegada`),
    sale hacia `lado`. Una orden posterior que coincide con el destino actual borra el pedido pendiente;
  - un `vaiven` se mueve solo y no obedece (el registro lo dice), con o sin `lado`.
- **Accesible:** el cable dice la frase («Cuando alguien pulse “Palanca”, lleva “pared” al lado B.» / «…it takes “pared” to side B.»,
  claves `accion.mueve_lado`); el editor de huecos trae un hueco `lado` con tres opciones (alterna / al lado A / al lado B, con
  `aria-label`); la herramienta de «Decirlo» lo ofrece como `lado: "a" | "b"` opcional. El movedor sigue anunciando su `llegada`.
- **Evento `accion`:** gana un campo al final, `lado` (texto de hasta 4 bytes, `""` por defecto); cambio aditivo.
- **Cómo se enciende (sin código):** en un mundo con un movedor `interruptor` (`entorno/movedores.json`), dos botones en
  `disparadores.json`: uno con `{ "accion": "mueve", "objeto": "<id>", "lado": "b" }` y otro con `"lado": "a"`.
- **Tests:** `test/cable-mueve-lado.test.ts`.
