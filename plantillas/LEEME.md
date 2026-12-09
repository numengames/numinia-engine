# plantillas/

Con qué nace un mundo. Cada carpeta es una plantilla que el motor copia **una sola vez**, cuando la carpeta del mundo
(`MOTOR_MUNDO`) está recién creada: sin `aventura/`, `entorno/`, `datos/` ni `mundo.json`
(`esMundoNuevo` en `packages/server/src/mundo-carpeta.ts`; el instalador `instalar-motor.sh` hace lo mismo con
`/var/lib/numinia-motor`). Desde entonces los ficheros son del mundo y editables: el motor nunca los vuelve a tocar.
Un mundo que ya existe no cambia.

## taller/

El onboarding de quien llega a un mundo nuevo, y nada más:

- `aventura/` — `ficha.json` («Learn to Build» (antes «Taller»; id interno `taller`)), `pnj/lumen.json` (la guía) y las 11 misiones encadenadas de «cómo se
  construye un mundo» (`misiones/01-abre-el-taller.json` … `11-tu-mini-mision.json`; usan los pasos `hace` y `senala`).
  Recompensa final: la insignia «Constructor». Sin misiones de ejemplo, sin otras personas, sin habitantes.
- `aventura/LEEME-IA.md` — la nota del mundo para las IAs que entran (qué pueden construir, estilo, qué no tocar): el modelo de todo
  LEEME-IA (`## What you may build`, `## Style`, `## What you must not touch`). Pública, hasta 12 KiB; el dueño la reescribe.
  El puente MCP se la entrega a la IA (`leeme_ia`); lo comprueba `node tools/aventura.ts`.
- Idioma: todo el texto está en **inglés** (por defecto); el castellano vive en `aventura/idiomas/es.*` (también el del cable de muestra: `es.entorno.disparadores.json`) y se enciende con `"idioma": "es"` en `ficha.json` (`docs/extender/idiomas-del-mundo.md`).
- `aventura/LICENSE.md` — la licencia del mundo: **CC0**, salvo el logo y los nombres de Numen/Numinia (marca, `TRADEMARKS.md`). `docs/FICHA-MUNDO-TALLER.md` — la ficha del mundo (formato de `DECISIONES-MUNDOS`).
- `entorno/` — `espacio-base.json` (nace en el espacio base, de noche), `naturaleza.json` apagada, `disparadores.json`
  con el cable de muestra «Botón rojo» (que enseña el farolillo que pone la misión 2), `dardos` con **una diana apagada**
  (`funciones.json` `"dardos": false`; quien construye la enciende en Ajustes → Este mundo en VR o Construir → Entorno: en VR
  se tira con la mano desde su línea, con gafas de AR se cuelga en tu pared; sin enlace de AR a la Torre; 01-12: «no es
  que nazcan con una diana, es que lo puedes activar»), `pesca` con **un estanque apagado** (igual: los
  minijuegos se activan, no nacen puestos), y `lucha` y `ancestros` **vacíos**: sin ellos el motor pondría la criatura y el
  Salón de los Ancestros de la casa. Para tenerlos, el dueño los rellena o los enciende en Construir → Entorno.

Comprobación: `node tools/aventura.ts plantillas/taller/aventura`; pruebas: `test/mundo-nuevo-taller.test.ts`
(archivos y misiones de un mundo recién nacido, un mundo existente intacto) y `tools/e2e-piernas/mundo-nuevo-taller.mjs`
(las 11 misiones jugadas en el navegador hasta la insignia, sobre un mundo recién nacido).

## hermes/

Un **tipo de mundo** cerrado: el mundo que representa la aplicación de escritorio de Hermes (no una función que otros mundos
enciendan). Se elige con `MOTOR_PLANTILLA=hermes` al crear un mundo nuevo (sin la variable, `taller`; un nombre que no existe
detiene el arranque y dice cuáles hay). Hoy es el esqueleto: `aventura/ficha.json` («Hermes»), `aventura/LEEME-IA.md` (una IA
solo mira y habla) y un `entorno/` con espacio base, naturaleza, pesca, dardos, lucha y ancestros apagados o vacíos. Las zonas, el
espejo (`entorno/espejo.json`) y el enlace con el plugin llegan en las historias siguientes. Pruebas:
`test/mundo-nuevo-hermes.test.ts`.

La aventura de ejemplo (`aventuras/ejemplo`) sigue en el motor para quien la pida (`AVENTURA_DIR=aventuras/ejemplo`) y
para un mundo antiguo con datos pero sin `aventura/`.

## art-gallery/

A **world type**: the Art Gallery («Art Gallery», public, CC0; formerly the «Galería Stoa»). Chosen with `MOTOR_PLANTILLA=art-gallery` when a new
world is created. Unlike the others it also ships `datos/`: the built gallery (a Mediterranean stoa with a courtyard and fountain, 21 empty
frame slots that a builder fills by clicking them, two pedestals, the facade sign) and its 30 files in `datos/activos/` (named by their sha256);
a new world gets them copied whole. `aventura/` has the curator, the critic, three standing visitors (Ana, Teo, Iris), three missions, five postcards, three scenes and the
guide and three visiting AIs (Lía, Pau and Nora); every word is English, the Spanish translation is in `aventura/idiomas/es.*`.
`aventura/ficha.json` carries the name, the semantic `version`, the creator (Numen Games) and the owner (`pending`); `aventura/LICENSE.md`
is the CC0 licence file (marks excluded, see `TRADEMARKS.md`); the world sheet is `docs/FICHA-MUNDO-ART-GALLERY.md`.
Tests: `test/mundo-nuevo-art-gallery.test.ts`.

## tabletop-rpg-room/

A **world type**: the Tabletop RPG Room («Tabletop RPG Room», public, CC0; formerly «Sala de rol para 5», the tholos). Chosen with
`MOTOR_PLANTILLA=tabletop-rpg-room` when a new world is created. Like `art-gallery` it ships `datos/`: the built hall (a round Greek-style
hall of 20 m, an olive-wood table with a hole for the director's map, 74 invisible colliders) and its 3 files in `datos/activos/` (named by
their sha256). `entorno/` switches on four engine pieces: `asientos.json` (six seats, the director's to the north), `baculos.json` (one
staff), `burbujas.json` (a voice bubble that only the table hears) and `dados.json` (a gear dice tower rolled by the server); `espacios.json` is an example (two private corners, `"activa": false`: whoever directs turns it on with «Spaces» in Entorno); `sucesos.json` is an example (one event, `"activa": false`: whoever directs turns it on with «Events» in Entorno); `pesca`, `dardos`,
`lucha` and `ancestros` are empty. `aventura/` has Senet (the house game director), two missions, two things and six scenes; every word is English,
the Spanish translation is in `aventura/idiomas/es.*`. `aventura/ficha.json` carries the name, the semantic `version` (1.0.0), the creator
(Numen Games) and the owner (`pending`); `aventura/LICENSE.md` is the CC0 licence file (marks excluded, see `TRADEMARKS.md`); the world sheet is
`docs/FICHA-MUNDO-TABLETOP-RPG-ROOM.md`. Tests: `test/mundo-nuevo-tabletop-rpg-room.test.ts`.

## blank-world/

A **world type**: the empty world («Blank World», public, CC0). Chosen with `MOTOR_PLANTILLA=blank-world` when a new world is created.
Flat ground, a daytime sky with a flat gradient (cheaper than the atmosphere), and nothing else: no objects, people, missions or cables;
`entorno/` holds fishing, darts, combat and ancestors files **empty** (without them the engine would put the house pond, dartboard,
creature and Hall of the Ancestors) and the base space off (so no Khepri logo is planted). Everyone who enters may build.
`aventura/ficha.json` carries the name, the semantic `version`, the creator (Numen Games) and the owner (`pending`); `aventura/LICENSE.md`
is the CC0 licence file (marks excluded, see `TRADEMARKS.md`); the world sheet is `docs/FICHA-MUNDO-BLANK-WORLD.md`.
Tests: `test/mundo-nuevo-blank-world.test.ts`.

## qa-range/

A **world type**: the QA Range («QA Range», public, CC0), a ruler to check how the engine looks and moves on every device.
Chosen with `MOTOR_PLANTILLA=qa-range` when a new world is created. It ships `datos/`: six pieces written by
`tools/plantilla-qa-range.mjs` (own work, deterministic; edit the script and run it again, never the files) and named by
their sha256 in `datos/activos/`, plus six round figures and three lanterns of the house library. Around the entry point: the
movement course to the west (stairs of 10/18/25/35 cm, ramps of 15/25/35/45 degrees, ledges of 0.5-3 m, gaps of 1-5 m, low
ceilings of 1.4-2.3 m) and the parkour circuit to the north-west, both colliding by their triangles; the colour wall (24
patches and a grey ramp) to the north; plastic and metal spheres from mirror to matte, a glowing cube and a glass pane to the
east; contrast floors to the south; distance posts every 10 m up to 100 m far to the east. `entorno/` is the blank world's,
with the 1 m grid on. Every piece is pinned. Tests: `test/mundo-nuevo-qa-range.test.ts` (it also walks the stairs, ramps
and a ledge with the real sim).
