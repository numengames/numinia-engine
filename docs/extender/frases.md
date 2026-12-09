# Fixed phrases (frases v1): a closed list, picked with one touch, read in your own language

`features/frases` lets anyone say «hello», «thank you», «help», «follow me»… without typing and without sharing a language. The page
sends only a phrase **id**; the server checks it and tells whoever is near; every page translates the id when it paints.
Source: `features/frases/feature.ts:frases` (declaration), `features/frases/server.ts` (decides), `features/frases/client.ts` (light door),
`features/frases/pagina.ts:crearFrases` (logic, loaded on first use), `apps/plaza/frases.ts:montarFrases` (the panel).

## Turn it on
Nothing to do: `level: "base"`, composed in `features/servidor.ts` and `features/cliente.ts`; **on by default**. A world can turn it off
with the Entorno switch (next section). `ficha.json` `interfaz.ocultar` still only knows `gestos` and `recoger-soltar`
(`packages/server/src/aventura.ts:INTERFAZ_OCULTABLES`).

## The switch (SW1, R-1)
A world turns the phrases on or off without touching code: **Entorno › «Funciones de este mundo» › «Frases fijas»**, the verb
`poner {funcion: "frases", activa}` of `funciones` (`features/funciones/feature.ts:FUNCIONES`), or `funciones.json`:
```json
{ "schema": "numinia-engine/funciones@1", "frases": false }
```
- **On by default.** No `funciones.json`, or a file that never names `frases`, behaves exactly as before
  (`features/funciones/feature.ts:encendida`).
- **Off:** the server (`features/frases/server.ts`) refuses `frase` with «Fixed phrases are switched off in this world. Whoever builds here
  turns them on in Entorno › Features of this world › Fixed phrases.» (event `rechazado`); the list of cards leaves the state (so the panel
  and the agents see none); the page's «Phrases» key/button is hidden. On again, the list is published again, no reload. The phrases' ids and
  the pinned id list (`test/frases-ids.json`) are untouched.
- The light client (`features/frases/client.ts`) only imports the tiny switch list from `features/funciones/feature.ts`; the first-load
  budget is unchanged. Tests: `test/funciones-sw1.test.ts` (frases case).

## The file a world edits (the list)
`features/frases/frases.json` (`numinia-engine/frases@1`) is the engine's list, **not** a per-world file: a world cannot add phrases
(the only reader is the bundled import `features/frases/frases.ts:frasesCrudo`; nothing reads a world folder). It is parsed by `features/frases/frases.ts:leerFrases`,
which leaves each wrong line out **with its path and reason** and never throws. Rules (all in that function):
- file: `{ schema, grupos[], frases[], retiradas[] }`; groups `{ id, en, es }`; phrases `{ id, grupo, en, es }`.
- id: `^[a-z][a-z0-9-]{0,23}$` (`ID_RE`), unique, never renamed or reused; a retired id goes to `retiradas` and stays reserved.
- text: 1–60 characters in **every** language (`en`, `es`; `TEXTO_FRASE_MAX`, `IDIOMAS`); at most 24 phrases (`FRASES_MAX`); today 20.
- new phrases go at the END of both `features/frases/frases.json` and `test/frases-ids.json` (pinned ids; the test fails otherwise).

## Verb, events, state
- Intent `frase {id}` (spoken «say a fixed phrase»). Engine flood guard 4/s burst 8 (`ANTIRRIADA`), then the feature's own bucket:
  one a second, three in a row (`RITMO`, `server.ts:tomar`).
- Event `dicha {quien, nombre, frase}` to everyone within 20 m, the speaker included (`CERCA_M`), minus those who blocked the speaker
  (`roles.bloqueo`). `nombre` is cleaned and cut to 48 bytes (`NOMBRE_MAX`); a name set with /nombre wins (`roles.nombreCambiado`).
  Announce: «{nombre} says: {frase}», sound `suave`. The wire never carries text, so nothing untrusted reaches an agent.
- Event `rechazado {motivo}` to the speaker only, announced with sound `aviso`. Messages (`features/frases/server.ts`):
  «Unknown phrase «…». Pick one of the 20 ids on the cards of «frases» …», «You are silenced for now: nobody reads you.»
  (`roles.silencio`), «Too fast: wait a second and try again.»
- State: one entry per phrase, key = id; fields `orden`, `grupo`, `en`, `es`. Card: role `cartel`, action `frase`, importance 0.

## What a page shows
- Light door `client.ts`: button/key action `frases`, key Backquote (`` ` ``, `apps/plaza/teclas.ts`), label «Phrases»/«Frases». `cargar()` fetches
  `pagina.ts` the first time a phrase is heard or the panel opens (size cap: `limits.json` `first_load_br_bytes`).
- `pagina.ts:crearFrases`: `decir(id)` checks id and pace before sending («Unknown phrase «…»: pick one from the list.», «Too fast: wait
  a second.»); a bubble over the speaker (6 s, `BOCADILLO_MS`) marked « … » (not colour only); a line for screen readers (`LINEAS_MAX` 20);
  `repintar()` redraws bubbles when the language changes. Language: `idiomaDe` (`es-ES` → `es`; anything else → `en`).
- Panel `apps/plaza/frases.ts:montarFrases`: grouped real buttons, focus on the first phrase. Not drawn in VR: use the bubble, the verb or an agent.

## Accessible path
Spoken name on the verb, `announce` on both events, a card per phrase, a key, an HTML button, and the verb for agents.

## Tests
`test/frases.test.ts` (list, pinned ids, reader errors, language, near/far, pace, state cards, light door, accessibility),
`test/docs-extender-citas.test.ts` (this page's citations). (`test/cable-frases.test.ts` is another thing: a cable said as a sentence.)

## Out of scope
Free text, per-world phrases, more than two languages (add one to `IDIOMAS`, `feature.ts` and the JSON together), voice.
