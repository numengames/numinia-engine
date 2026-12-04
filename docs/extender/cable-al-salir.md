# El cable: receptores «al salir» de una zona (`al_salir`)

Una zona del cable (`tipo: "zona"`, `features/disparadores`) solo disparaba al **entrar**. Ahora admite, además de `receptores`, una lista
opcional **`al_salir`** con receptores de la misma forma, para lo que debe retirarse al irse: un cartel, una puerta que se cierra detrás,
la música de la zona.

```json
{ "id": "plaza", "nombre": "Plaza", "tipo": "zona", "x": -20, "z": 0, "radio": 3,
  "receptores": [{ "accion": "muestra", "objeto": "Farola" }],
  "al_salir":   [{ "accion": "oculta",  "objeto": "Farola" }] }
```

## Qué decide el servidor (por qué «la última persona»)

- **Entrar** dispara una vez por persona y entrada (como siempre). **Salir** dispara **una sola vez, cuando la última persona sale** y
  la zona se queda vacía: lo que `al_salir` suele retirar (mostrar/ocultar un objeto, sonidos, movedores) es estado compartido, así que
  si saliera cada persona, quien se va dejaría sin cartel a quien sigue dentro.
- `quien` del disparo es **la persona que salió la última**; los receptores que actúan sobre una persona (`teletransporta`,
  `vuelve_a_seguro`, `abre_enlace`, `da_paso`) la toman a ella.
- Si la zona se vacía porque la última persona **se desconecta** (nadie salió andando), `al_salir` corre con `quien` 0 y se omiten los
  receptores que actúan sobre una persona (el registro lo dice).
- Salir **no gasta un uso, no cuenta `usos`, no espera el `cooldown` y no mira `un_solo_uso`**: es la otra mitad de entrar. Tampoco emite la
  señal que oyen las misiones (`dispara_cable` cuenta entradas).
- Si una persona entra y otra sale en el mismo tick, el orden es el de la lista de jugadores; el resultado es el mismo para todos.
- Solo vale en una `zona`: en un botón o una señal la línea entera se rechaza con el motivo («al_salir solo vale en una zona…»). Hasta 8
  receptores; un receptor malo tira el disparador entero, igual que en `receptores`.
- Sin `al_salir` el mundo se comporta igual (la huella de la simulación no cambia: nada nuevo corre en el tick si la zona no lo trae; lo
  único que hace el servidor es vigilar si el conjunto de gente de la zona se vacía, que ya se llevaba).

## Accesible

El evento `disparado` (cercanos) anuncia «<persona> sale de <zona>» o «<zona> se ha quedado vacía» (texto + sonido, como entrar). La frase
del cable la dice: «Cuando alguien entre en “Plaza”, muestra “Farola”. Cuando salga la última persona, oculta “Farola”.» (es/en,
`extra.alSalir`). El estado del disparador lleva `alSalir` (JSON, como `receptores`) para páginas y agentes; `disparadores.lista()` lo
devuelve como lista.

## Lo que no hace todavía

- El panel Cable (frase con huecos) y «Decirlo» no editan `al_salir`; **una edición en vivo del cable lo conserva** (y lo reescribe en
  `disparadores.json`), pero para cambiarlo hay que editar el fichero. Pasar una zona a botón lo quita.
- No hay modo «por persona» (que cada salida dispare): haría falta otro campo.

Tests: `test/cable-al-salir.test.ts`.
