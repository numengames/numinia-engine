---
"numinia-engine": patch
---

## 2026-12-08 12:00 · docs · La tabla de mensajes de la FICHA-TECNICA ya tiene los 17 tipos · hecho
- Qué: faltaban PONG (4), CONDICIONES (13), ACEPTAR (14) y LEYENDO (15) en la tabla de mensajes de `docs/FICHA-TECNICA.md`; añadidas las filas con sentido, tope, para qué sirve, holgura y tamaño real (medido codificando ejemplos). Nuevo `test/ficha-mensajes.test.ts`: lee `MSG` como texto y exige una fila por cada id (el fallo dice «add a row for MSG.X (id)»), que ninguna fila contradiga un id, y que los tamaños citados (5, 1, 55/28/866, 4/901) sean los de los codificadores.
- Números: PONG 5 B; CONDICIONES pedir 1 B, estado 93–457 B con el texto de la casa (sin tope, el fichero del mundo lo limita a 64 KiB); ACEPTAR 55 B de ejemplo, 866 B el mayor que cabe de 900; LEYENDO 4 B un cambio, 901 B la lista llena. Ninguno contradice un límite publicado; `limits.json` sin tocar.
- Consumo: sin medir · sonnet-5-5.
- Cambio: patch. Commit: rama `ola/wire1`, sin PR.
- Siguiente: ninguno; si se añade un tipo a `MSG`, el test pide su fila.
