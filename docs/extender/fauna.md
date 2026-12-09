# Fauna (F1): quién hay en el mundo, sin red y sin reloj

Para repartir bichos (o cualquier cosa «viva» que salga y se vaya) sin mandar ni un mensaje, copia `packages/relieve/src/fauna.ts`: una **tabla**
de razas con `rareza` y `peso` (como `features/pesca/peces.json`, más una `epica`) y una función pura
`habitantes(semilla, celda, ventana, tabla, ctx)` que dice quién vive en una celda de 32 m durante 120 s del reloj del mundo; servidor y páginas
dan el mismo resultado. La tabla de la casa es `features/naturaleza/fauna.json` (36 razas: mariposas, luciérnagas por color, pájaros, todos
electrónicos); un mundo trae el suyo con `fauna.json` y lo enciende o recorta con `naturaleza.json` → `fauna: { activa, densidad, especies }`.
`probabilidad()` y `pVerRareza()` dan la tabla de probabilidades para documentos y diarios. Detalle, números y objetivo de rareza: `docs/NATURALEZA.md` sección F1.

## From llms.txt: Fauna (F1), summary (moved verbatim)

Fauna (F1): `packages/relieve/src/fauna.ts` (pure: `habitantes(semilla, celda{cx,cz}, ventana, tabla, ctx)`, `probabilidad`, `validarTabla`) + `features/naturaleza/fauna.json` (fauna@1: 36 electronic breeds, 12 butterflies by day / 12 fireflies by night told apart by colour / 12 birds, rareza comun|rara|epica|legendaria + peso) — naturaleza.json gains `fauna: {activa, densidad, especies}`; a world's own fauna.json replaces the table; no rendering yet (F2/F3). docs/NATURALEZA.md F1.

## From llms.txt: Fauna sound (F5) (moved verbatim)

Fauna sound (F5): `packages/render/src/naturaleza/sonido.ts` `crearSonidoFauna({nucleo,nivel,camara,tabla,fauna})` — synthesised, no audio files: bird chirps per breed (40 m), firefly pings per light pulse pitched by colour (12 m), faint butterfly whir (4 m); voice pool A 6 · B 4 · C 3 · D 0, closed-form schedule from id+world clock (same sounds for everyone), plays on the audio core's `ambiente` bus only after the shared gesture. docs/NATURALEZA.md F5.
