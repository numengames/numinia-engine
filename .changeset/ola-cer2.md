---
"numinia-engine": patch
---

## 2026-12-08 05:06 · cerradura · la cerradura y los contadores hablan el idioma del mundo · hecho
- Qué: `conMundo` acepta `extras.idioma` y se lo pasa a `crearCerradura` y a `crearContadores`; `packages/server/src/main.ts` lo saca de `idioma` en `aventura/ficha.json` (inglés si falta, como el resto de piezas del mundo). Antes los rechazos de la cerradura y los avisos de los contadores salían siempre en castellano. Un mundo sin `idioma` en su ficha pasa a leerlos en inglés; quien llame a `conMundo` sin idioma conserva las piezas de la casa (castellano).
- Números: `test/mundo-idioma.test.ts`, 3 pruebas (mundo en inglés, en castellano / sin idioma, idioma desconocido y piezas de la casa intactas); sin el cambio en `features/mundo.ts` fallan 2 de 3. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (el texto de los rechazos cambia de idioma solo en mundos cuya ficha no dice `idioma`).
- Siguiente: la pesca, el teletransporte y los objetos también aceptan `idioma` y `conMundo` aún no se lo pasa.
