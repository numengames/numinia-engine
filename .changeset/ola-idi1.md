---
"numinia-engine": patch
---

## 2026-12-08 08:30 · idiomas · la pesca, el teletransporte y los objetos hablan el idioma del mundo · hecho
- Qué: `conMundo` pasa `extras.idioma` también a `crearPesca`, `crearTeletransporte` y `crearObjetos` (antes solo a la cerradura y a los contadores). Un mundo con `idioma` en su ficha (o sin él: `main.ts` da inglés) lee ya los rechazos de pesca, viaje y construcción en ese idioma; quien llame a `conMundo` sin idioma conserva las piezas de la casa (castellano). Con idioma, la pieza se reconstruye aunque el mundo no traiga su fichero (`pesca.json`, foto de aparición, base): el resto de opciones se conserva tal cual.
- Números: `test/mundo-idioma-piezas.test.ts`, 4 pruebas (mundo en inglés, en castellano / sin idioma, idioma desconocido con `pesca.json` y `aparicionFoto`, piezas de la casa intactas); sin el cambio en `features/mundo.ts` fallan 3 de 4. Huella de la simulación sin cambios.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (el texto de los rechazos cambia de idioma solo en mundos cuya ficha no dice `idioma`).
- Siguiente: sin `entorno/` el servidor usa las piezas de la casa sin `conMundo`, así que esas piezas siguen en castellano en ese caso.
