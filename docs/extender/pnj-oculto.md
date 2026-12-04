# Mostrar y ocultar una persona del mundo (`pnj@1` `oculto` + el cable)

Una persona (`pnj@1`, ver [misiones-y-personas-pnj.md](misiones-y-personas-pnj.md)) puede empezar **oculta** y un botón o una zona del
cable puede **mostrarla** o **ocultarla** después, sin código: con datos, como un objeto.

```json
// aventura/pnj/hada.json
{ "formato": "pnj@1", "id": "hada", "nombre": "Hada", "posicion": { "x": 5, "z": 0 }, "oculto": true, "dialogo": { "...": "..." } }
// disparadores.json
{ "disparadores": [{ "id": "rojo", "nombre": "Botón rojo", "tipo": "boton", "x": 12, "z": 0,
  "receptores": [{ "accion": "muestra", "objeto": "Hada" }] }] }
```

Aceptación: un mundo con esa persona (`oculto: true`) y ese botón: al entrar no hay nadie en (5, 0); al pulsar el botón aparece y se
le puede hablar; con un receptor `{ "accion": "oculta", "objeto": "hada" }` desaparece otra vez.

## Qué hace

- **`oculto`** (opcional, `false` por defecto) en el fichero `pnj@1`; el estado `pnj` lo lleva (`pnj` pasa a la versión 7, aditivo).
- **Receptores `muestra` / `oculta`**: `objeto` es el **id** o el **nombre exacto** de la persona (como con un objeto del constructor).
  La pieza de misiones lo oye junto a `features/objetos`; cada una contesta solo a lo suyo, y si nadie tiene ese nombre el registro lo dice
  una vez (`no hay tal objeto`). Si una persona y un objeto se llaman igual, se mueven los dos.
- **Oculta quiere decir**: sin cuerpo ni rótulo en la página (tampoco si una secuencia la mueve), sin ficha (`cards()`: ni lector de
  pantalla ni agentes), sin «E: hablar» ni apuntable con la mano, sin marca en el mapa, y no ancla la tarjeta de misión. El servidor no
  la deja hablar (`hablar` y `elegir` dicen «No hay nadie así por aquí», lo mismo que si no existiera), no cuenta como quien da una misión
  (`aceptar`) y al ocultarla se **cierran las conversaciones abiertas** con ella. Su ronda y sus `posiciones` no la mueven a la vista.
- **Qué se guarda**: el estado es compartido (todos la ven igual). No se guarda al reiniciar el servidor: vuelve a empezar como dice el
  fichero (`oculto`). Un cambio de suelo no la muestra ni la oculta.
- **Lo que debe cuidar quien escribe el mundo**: un paso de misión que apunta a una persona oculta (`habla_con`, la flecha, el mapa)
  no se puede cumplir hasta que se muestre; muéstrala antes (un receptor `muestra` o una zona).

## La pieza genérica (para otras funciones): `card.hiddenWhen`

`state.card` admite `hiddenWhen: "<campo bool del estado>"` (`packages/feature/src/index.ts`). Mientras ese campo sea `true` en una
entrada, esa entrada **no sale en `cards()`, no sale en `reachable()` y `api.within` dice que no**; el estado sigue ahí (el cable y la
página la encuentran para volver a mostrarla). `defineFeature` rechaza un `hiddenWhen` que no sea un campo `bool` del estado. Sin él,
nada cambia. Lo usa `pnj` con `oculto`; cualquier otra función con una ficha puede ocultar sus cosas igual.

Pruebas: `test/pnj-oculto.test.ts`.
