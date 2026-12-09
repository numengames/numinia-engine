# Cerradura (v1, D-042): a lock that opens with a code or a key

`features/cerradura` is a lock in the world. The server decides everything: the code never leaves it and a key is
checked against what that person was given. Declaration `features/cerradura/feature.ts:cerradura`, server
`features/cerradura/server.ts:crearCerradura`, page controller `features/cerradura/client.ts:crearCliente`.

## Turning it on
- The piece is always plugged in (`features/servidor.ts`, import `cerradura`) and **on by default**. It costs nothing until a
  lock exists (no tick work, no state). A world can turn it off with the Entorno switch (next section).
- A lock exists when it is **placed** (verb `poner`, below) or when the world folder carries its saved state:
  `datos/cerradura.json` (format of `packages/server/src/datos.ts:FileStorage`: `state` = locks, `store` = secrets).
- The code of a code lock lives in `store` as a seal under `h:<id>` (see «The code is never in clear»). A hand-written file
  may still carry a clear code under `c:<id>`: it is sealed once when the world loads (see «Worlds saved before the seal»).
  The file is part of the world's `datos/` folder and travels in its zip: treat it as a secret anyway.
- Example (both examples were loaded through the real `FileStorage` and server part when this page was written; the clear
  `c:puerta1` is sealed on load):
```json
{ "schema": "numinia-engine/datos@1", "feature": "cerradura", "version": 1,
  "state": [["puerta1", { "value": { "metodo": "codigo", "llave": "", "abierta": false, "nombre": "Sótano",
    "x": 4, "y": 0, "z": -3, "evento": "sotano-abre" }, "at": { "x": 4, "z": -3 } }]],
  "store": [["c:puerta1", "4821"]] }
```

## The switch (SW1, R-1)
A world turns locks on or off without touching code: **Entorno › «Funciones de este mundo» › «Cerraduras»** (the VR menu's
«Este mundo» block has the same row), or the verb `poner {funcion: "cerradura", activa}` of `funciones`
(`features/funciones/feature.ts:FUNCIONES`), or `funciones.json`:
```json
{ "schema": "numinia-engine/funciones@1", "cerradura": false }
```
- **On by default.** No `funciones.json`, or a file that never names `cerradura`, behaves exactly as before
  (`features/funciones/feature.ts:encendida`).
- **Off:** the server (`features/cerradura/server.ts:crearCerradura`) refuses `abrir`, `poner`, `quitar` and `dar` with «Las cerraduras están
  apagadas en este mundo. Quien construye las enciende en Entorno › Funciones de este mundo › Cerraduras.» (event `rechazado`; Spanish only,
  it is not in `textos.ts` yet), and a page's `cerraduras()` is empty, so the keypad and «E: abrir» are not offered. The locks already placed
  are **kept**: turning the switch on again brings them back, no reload.
- Flipped live by whoever may build (same rule as the other switches); written to `funciones.json` atomically; the fingerprint of the
  simulation is untouched. Tests: `test/funciones-sw1.test.ts` (cerradura case).

## Verbs (intents, all rate limited per person)
- `abrir {id, codigo}` (2/s, burst 5; spoken «abrir la cerradura»): a code lock compares `codigo` (3-8 digits,
  `CODIGO_MIN`/`CODIGO_MAX`); a key lock needs no field, it checks the key you were given. Refusals:
  `No hay ninguna cerradura «<id>».` · `Ya está abierta.` · `El código es de 3 a 8 cifras.` · `Ese código no es.` ·
  `No tienes la llave que abre esto.` · after `INTENTOS_MAX` (5) wrong tries in a row, per lock and per person,
  `Has fallado varias veces: espera un poco…` for `ESPERA_MS` (10 s; the wait is memory only, the counter `i:<id>:<quien>` is stored).
  It never says the code nor which key was missing.
- `poner {id, metodo, codigo, llave, nombre, x, y, z, evento}` (2/s, burst 4; «poner una cerradura»): places or
  replaces (and re-closes) the lock `id` (1-16 of `a-z 0-9 -`). `metodo` = `codigo` | `llave`; `codigo` 3-8 digits
  (code locks), `llave` = a key id (key locks); `nombre` ≤ 60 bytes; `evento` (≤ 32, `a-z 0-9 _ -`) is the signal
  the cable hears on opening (`features/disparadores`, type `senal`), empty = none.
- `quitar {id}` («quitar una cerradura») removes it and its code. `dar {llave}` («dar una llave») gives the caller a
  key, stored by guest id (`k:<quien>:<llave>`, never by connection), valid for every lock with that key id.
- `poner`, `quitar` and `dar` need `api.puede(e, "construir")` = role permission `build-in-worlds`
  (`packages/server/src/roles.ts:ACCION_PERMISO`); else `No puedes construir aquí: el mundo está cerrado a construir…`.
  Other refusals: `El método es codigo o llave.` · `La llave es de 1 a 16 letras minúsculas, cifras o guiones.` ·
  `Esos datos no caben en una cerradura.` The texts above are the Spanish ones; see «Words» for the language.

## The code is never in clear
`datos/cerradura.json(l)` travels in the world zip, so the digits are never written there. `poner` stores a salted, iterated
SHA-256 (a new salt per placement, `features/cerradura/sello.ts:RONDAS` rounds, made by `features/cerradura/sello.ts:sellar`);
`abrir` recomputes it with `features/cerradura/sello.ts:coincide` and compares the whole hash with no early exit. Features cannot
import `node:crypto`, so SHA-256 is written in `features/cerradura/sello.ts:sha256` (checked against `node:crypto` in
`test/cerradura-sello.test.ts`). What is kept (store, never sent to a page):

| Key | Value |
|---|---|
| `h:<id>` | the seal of lock `<id>`'s code: `s1$<rounds>$<salt hex>$<sha-256 hex>` (`features/cerradura/server.ts:CLAVE_SELLO`) |
| `i:<id>:<quienId>` | wrong tries in a row of guest `<quienId>` on lock `<id>`; at `INTENTOS_MAX` the lock makes that guest wait `ESPERA_MS` (`features/cerradura/server.ts:CLAVE_FALLOS`) |
| `k:<quienId>:<llave>` | `true` when that guest was given key `<llave>` |

**Limit, said plainly:** a code of 3 to 8 digits has at most 10^8 values, so whoever holds the zip can still try them all offline
(each try costs `RONDAS` hashes). The seal keeps the code out of plain sight; the real guard against guessing is the online wait.

### Worlds saved before the seal
A world saved by the first version kept the code in clear under `c:<id>`. On load each is sealed once, the `c:` key is deleted and
`api.store.purge()` makes the data folder fold its journal into a fresh snapshot at the next flush, so the old digits are not left in
`cerradura.jsonl` either. Nothing for the world's owner to do.

## Words
Refusals come from `features/cerradura/textos.ts:textoCerradura` (English and Spanish, the world's `idioma`; omitted = Spanish;
unknown = English), same convention as `contadores/textos.ts`. `crearCerradura({ idioma })` takes the language;
`conMundo(…, { idioma })` (called by `packages/server/src/main.ts` with the `idioma` of the world's `aventura/ficha.json`, English when absent) hands it to the lock and to the counters. A caller that gives no language keeps the house parts (Spanish).

## Events and state
- `abierta {id, evento}` only to who opened it (announce «Se abre.», sound `exito`; English in `packages/feature/src/avisos-en.ts`).
  Everyone else sees `abierta: true` in the state. `permiso {construir}` to each person on join, identify and role change (silent).
  `tuLlave {llave}` (silent), `hecho {id, accion}` (silent), `rechazado {motivo}` (announce `{motivo}`, sound `error`).
- State: one entry per lock, key = id, `persist: true` (survives restarts, open locks stay open). Fields `metodo, llave,
  abierta, nombre, x, y, z, evento`; never the code. Card: role `puerta`, `interact {intent: abrir, radius 2.5}` and
  action `abrir` (`feature.ts:cerradura.state.card`). `store` holds only secrets and counters; no page receives it.

## Accessible path
- Spoken names above; each event has an announce or is `silent`; the lock has a card (agents read the same one). Keyboard: the nearest lock offers «E: abrir <nombre>» (key `usar`); a code lock opens a real HTML keypad
  (`apps/plaza/cerradura.ts`, buttons 0-9, `aria-label` set), a key lock sends `abrir` at once.
- Agents and tests: `cerraduras.abrir / poner / quitar / dar / cerraduras()` from `features/cerradura/client.ts`.

## Out of scope
Closing an open lock again (only `poner` over it), a lock that gives keys (`dar` is for builders; an object that
hands them out is a later piece), a lock per person, a world file that is not `datos/`.

## Tests
`test/cerradura.test.ts`, `test/cerradura-teclado-oculto.test.ts`, `test/cerradura-sello.test.ts`, `test/funciones-sw1.test.ts`; the cable's `senal` in `test/disparadores.test.ts`;
the lock in the object card in `test/ficha-objeto.test.ts`, `test/objetos-mundo.test.ts`.
Citations guarded by `test/docs-extender-citas.test.ts`.
