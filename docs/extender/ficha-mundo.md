# World settings (ficha-mundo v1): the sheet of a world, edited live by who rules it

`features/ficha-mundo` is the live editor of the world's own sheet, `aventura/ficha.json` (`ficha@1`, file over app). Four settings:
title, picture, everyone's default avatar and how many people fit. The owner changes them in the page; the **server** checks who,
validates, writes the file and tells every page. Source: `features/ficha-mundo/feature.ts:fichaMundo` (declaration),
`features/ficha-mundo/server.ts:crearFichaMundo` (who may), `packages/server/src/ficha-viva.ts:crearFichaViva` (validates and writes),
`packages/feature/src/enlace-ficha.ts:EnlaceFicha` (the seam: a feature cannot import `packages/server`), `features/ficha-mundo/client.ts:crearCliente`,
`apps/plaza/ficha-mundo.ts:montarFichaMundo` (the form).

## Turn it on
Always on (`level: "base"`, no Entorno switch: it is the sheet itself). Without the seam (a test server, a bench) the piece publishes
nothing and answers «Este servidor no guarda los ajustes del mundo.». With no world folder (`aventura` null) a change lasts until restart
and the state says `guardado: false` (`ficha-viva.ts:cambiar`).

## The file (`aventura/ficha.json`, ficha@1)
Validated by `packages/server/src/aventura.ts:validarFicha`. What the form edits: `nombre` (1–60 characters, no `<` `>` or line breaks:
`FICHA_NOMBRE_MAX`), `portada` (`<sha256>.png|jpg|webp`, `FICHA_PORTADA`, the image must already be on the server), `avatar` (an id of
`AVATARES_CASA`, the house catalogue) and `aforo` (integer 1–1000, `AFORO_MAX`). Everything else in the file is kept verbatim on save
(`descripcion`, `tema`, `audio`, `idioma`, `carga`, `mapa`, `notas`…): only the four keys are rewritten, atomically (`packages/server/src/mundo.ts:escribirMundo`).
An empty `portada`/`avatar` or `aforo` 0 removes the key. If the world has a translated sheet, the new name is written there too.

## Verb, events, state
- Intent `ajustar {nombre, portada, avatar, aforo}` (spoken «cambiar los ajustes del mundo»): the whole form each time; rate 1/s, burst 3.
- **Permission**: `api.puede(e, "mandar")` = the administrator or an owner (`features/interruptor.ts` explains the permission names).
  Everyone else gets «Cambiar los ajustes del mundo … es cosa de quien manda en él: el administrador o el dueño.» (`server.ts:NO_PUEDE`).
- Event `permiso {ajustar}` only to that person, on join, identify and role change (`announce: "silent"`; the form is hidden unless true).
- Event `cambiado {nombre}` to all («Ajustes del mundo guardados: {nombre}», sound `suave`). Event `rechazado {motivo}` to the author
  (≤ 150 bytes, sound `error`).
- Refusals (`ficha-viva.ts:cambiar`): no name; picture not `<sha256>.ext`; «Esa imagen no está en este servidor…»; the first issue of
  `validarFicha`; `ficha.json` not a JSON object or invalid JSON (**never overwritten**: fix it by hand); «No he podido guardar ficha.json…».
- State: one key, `ajustes`: `nombre`, `portada`, `avatar`, `aforo`, `capacidad` (the engine's maximum), `guardado`. No card: it puts nothing in the world.

## What the world does with it
- Title: `apps/plaza/main.ts` sets `document.title` on every change, in every open tab; `GET /status` and the page's og:image follow
  (`packages/server/src/server.ts:fichaPublica`).
- Limit: the door refuses the next person with close code 4004 «lleno n/aforo» (`packages/net/src/index.ts:CIERRE_LLENO`,
  `packages/server/src/server.ts`); the effective limit is `min(aforo, capacidad)` (`ficha-viva.ts`). Lowering it below who is inside puts nobody out.
- Default avatar: the page's house catalogue shrinks to that one model (`apps/plaza/catalogo-avatares.ts:modelosDelMundo`), so everyone
  who loads the page wears it; an uploaded .vrm still works; an id the page does not know leaves the whole house mix. See `docs/extender/avatar.md`.

## Accessible path
Spoken verb, announced events, a labelled form (inputs with labels, status line); agents use `ajustar` if they hold `mandar`.

## Tests
`test/ficha-mundo.test.ts` (guest refused, owner saves and keeps other keys, aforo rules, bad settings, broken file, no folder, real server).

## Out of scope
`descripcion`, `tema`, `audio`, `carga` and `mapa` are file-only; the roles that grant `mandar` belong to numinia.com.
