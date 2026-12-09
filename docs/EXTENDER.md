# Añadir una función de juego

Una función de juego (gestos, chat, puertas, misiones, el QR que despierta la plaza…) vive en su propia
carpeta `features/<id>/` y entra en el motor por el enchufe, `packages/feature`. El motor no la conoce:
la ponen dos listas. Quitarla es borrar su carpeta y sus dos líneas; no se rompe nada más.

## La receta

1. **Declárala** en `features/<id>/feature.ts`. Solo datos: `id`, `version`, una línea que diga qué hace
   (`describe`), el nivel (`base`, `mejorado`, `frontera`) y tres apartados, cada campo con su esquema
   (`int`, `fixed`, `bool`, `enum`, `text`):
   - `intents`: lo que un jugador **o un agente** puede pedir (los verbos),
   - `events`: lo que el servidor cuenta,
   - `state`: lo compartido por clave (una puerta abierta, una semilla plantada).
2. **Lo que hace el servidor**, en `server.ts`:
   `api.on(intento, (quien, msg) => …)` · `api.emit(evento, msg, alcance)` con alcance `{ to }`,
   `{ near, radius }`, `"all"` o `"server"` (solo las funciones del servidor, J3) · `api.listen(función, evento, …)`
   · `api.state.set / get / delete` · `api.route("GET", "/e/:token", req => …)`
   · `api.onJoin / onLeave / onTick` · `api.position(quien)` · `api.visible(quien)`.
3. **Lo que hace la página**, en `client.ts`:
   `api.on(evento, msg => …)` · `api.send(intento, msg)` · `api.view.label / bounce` ·
   `api.action({ id, label, key, run })`: tecla en el ordenador, botón en la pantalla táctil.
4. **Enchúfala**: una línea en `features/servidor.ts` y otra en `features/cliente.ts`.
5. **Pruébala sin pantalla**: copia el patrón de `test/feature.test.ts` (un mundo en memoria con dos o
   tres clientes, `pump()`, y mira `features.log` y `features.stateOf(id)`).

## Lo que te da el motor sin escribirlo

- **Validación** de todo lo que llega: lo que no cumple el esquema no llega a tu código.
- **Límite de ritmo** por jugador e intento (por defecto 4 por segundo, ráfaga de 8; cámbialo con `rate`).
- **Orden**: los intentos esperan al siguiente tick y tu código corre dentro del bucle, en orden, sin carreras.
- **Aislamiento**: si tu función lanza un error, se apunta una vez y todo lo demás sigue.
- **Catálogo**: al entrar, cada página (y cada agente) recibe la lista de funciones con sus verbos,
  campos y descripciones. Míralo con `npm run describe -- --catalogo`.
- **Red sin bytes a mano**: el formato sale del esquema. Es aditivo: un servidor sin funciones habla
  exactamente como antes.

## Reglas

- Una función **nunca toca la simulación** (posiciones, huella). Si necesita mover algo, es trabajo del
  motor: pídelo en la cola.
- Solo importa `packages/feature` (y `core`, `schema`); ninguna librería. `tools/layers.mjs` lo comprueba.
- **Decide el servidor**; la página solo pide y muestra.
- Si cambias la forma de un mensaje o del estado, **sube `version`**.
- Los textos llevan `maxBytes` (como mucho 512). Lo que una persona escribe (chat, nombres) es material no
  fiable: nunca lo metas en las instrucciones de un agente.

## El ejemplo: gestos

`features/gestos/feature.ts` — la declaración:

```ts
export const gestos = defineFeature({
  id: "gestos", version: 1, level: "base",
  describe: "Gestos cortos (saludar, bailar) que ven quienes están cerca.",
  intents: { hacer: { describe: "Hacer un gesto. Lo ven quienes estén a menos de 30 m.",
                      fields: { gesto: { kind: "enum", values: ["saludar", "bailar"] } },
                      rate: { perSecond: 1, burst: 3 } } },
  events: { hecho: { describe: "Alguien cercano (o tú) ha hecho un gesto.",
                     fields: { quien: { kind: "int", min: 0, max: 65535 },
                               gesto: { kind: "enum", values: ["saludar", "bailar"] } } } },
});
```

`features/gestos/server.ts` — quien pide un gesto, lo oyen todos a menos de 30 m (también él):

```ts
export default serverPart(gestos, (api) => {
  api.on("hacer", (from, msg) => api.emit("hecho", { quien: from, gesto: msg.gesto }, { near: from, radius: 30 }));
});
```

`features/gestos/client.ts` — dos acciones (G saluda, H baila) y cómo se ve:

```ts
export default clientPart(gestos, (api) => {
  api.on("hecho", (msg) => {
    api.view.label(Number(msg.quien), msg.gesto === "saludar" ? "¡Hola!" : "♪ ♪ ♪", 2000);
    if (msg.gesto === "bailar") api.view.bounce(Number(msg.quien), 2000);
  });
  api.action({ id: "saludar", label: "Saludar", key: "KeyG", run: () => api.send("hacer", { gesto: "saludar" }) });
  api.action({ id: "bailar", label: "Bailar", key: "KeyR", run: () => api.send("hacer", { gesto: "bailar" }) });
});
```

## Comprobar

`npm test` · `npm run gates` · `tools/auto.sh e2e` (incluye los gestos: la pestaña B camina hasta A,
A pulsa G, las dos ven el texto).

## Las demás piezas (una por fichero)

Cada pieza se documenta en su propio fichero `docs/extender/<pieza>.md` y añade UNA línea a esta lista (así dos
PR que añaden piezas no chocan).

- [Límites de esta primera versión (y qué fila de la cola los quita)](extender/limites-de-esta-primera-version.md)
- [Quién es quién (I1)](extender/quien-es-quien.md)
- [El libro del viajero: añadir una sección](extender/libro-del-viajero.md)
- [Guardar lo que tiene que sobrevivir a un reinicio (S4)](extender/guardar-lo-que-tiene-que-sobrevivir-a-un-reinicio.md)
- [Lo que toda función declara (accesibilidad, V1: si falta, la función no se carga)](extender/lo-que-toda-funcion-declara.md)
- [Cosas colocadas en el mundo y permisos (H1)](extender/cosas-colocadas-en-el-mundo-y-permisos.md)
- [Chat, nombres y oír a otra función (J3)](extender/chat-nombres-y-oir-a-otra-funcion.md)
- [Añadir un ajuste (N2)](extender/anadir-un-ajuste.md)
- [Añadir una capacidad (N2)](extender/anadir-una-capacidad.md)
- [Cosas que se usan de cerca (J4: hablar, coger, abrir)](extender/cosas-que-se-usan-de-cerca.md)
- [Misiones y personas (PNJ): cómo escribe una aventura las suyas (J5)](extender/misiones-y-personas-pnj.md)
- [Escenas y el Director de juego (N6)](extender/escenas-y-el-director-de-juego.md)
- [El Inventario (Y1): dar objetos a una persona desde tu función](extender/el-inventario.md)
- [Espacios (v1, Y50 + Y51 + Y50b): an own private space with guests and placement by rules](extender/espacios.md)
- [Pesca (v2): un minijuego que decide el servidor](extender/pesca.md)
- [Bienes digitales: un objeto que es tuyo (N10)](extender/bienes-digitales.md)
- [Dardos (v1, con duelo en v2): una diana en la plaza, en tu móvil y en tu pared (AR)](extender/dardos.md)
- [Dados (v1): los tira el servidor y todos ven lo mismo](extender/dados.md)
- [Puertas, botones y cosas que se cogen (J4, v1): tres piezas del motor que decide el servidor](extender/puertas-botones-y-cosas-que-se-cogen.md)
- [Contadores (v1, D-044): temporizador y contador que todos ven](extender/contadores.md)
- [El cable (D-041, v1): disparadores que un mundo escribe en datos, sin código](extender/el-cable.md)
- [El cable: «mueve» a un lado concreto (`lado`), idempotente](extender/cable-mueve-a-un-lado.md)
- [El cable: receptores «al salir» de una zona (`al_salir`)](extender/cable-al-salir.md)
- [Sonido (S6): el catálogo de la casa, con ficheros de verdad y su texto](extender/sonido.md)
- [LEEME-IA: la nota de un mundo para las IAs que entran (t_06071dee)](extender/leeme-ia.md)
- [Salón de los Ancestros y el tributo a Asimov (ancestros v1)](extender/salon-de-los-ancestros-y-el-tributo-a-asimov.md)
- [Agua (N2): estilizada, de color plano, un solo draw call](extender/agua.md)
- [Particle emitters as a file (H8b): `particulas@1`](extender/particulas.md)
- [The engine's own voice (V3): a queue with priorities that cuts, ducks the rest and can be turned off](extender/voz-del-motor.md)
- [Naturaleza (N4): relieve, árboles y hierba que enciende un fichero](extender/naturaleza.md)
- [Fauna (F1): quién hay en el mundo, sin red y sin reloj](extender/fauna.md)
- [Enrutador de capas (U2, H1: la pieza, aún sin enchufar)](extender/enrutador-de-capas.md)
- [Lucha (v1, L1): criaturas con coherencia y un golpe que decide el servidor](extender/lucha.md)
- [Condiciones de entrada (condiciones/c1-c2): las normas del mundo y la puerta del servidor](extender/condiciones-de-entrada.md)
- [Báculo del Director (v1) e interruptores de pieza](extender/baculo-del-director.md)
- [Asiento (v1): sentarse de verdad](extender/asiento.md)
- [Movedor «paso»: un engranaje o una manecilla que suma un paso fijo por orden](extender/movedor-por-pasos.md)
- [Giro continuo de un objeto: `giraEje` + `giraVpm`, solo en la página](extender/giro-de-objetos.md)
- [Sólidos por encima del tope de 512: contarlos, avisar y arreglarlo](extender/solidos-tope.md)
- [Sentidos y verbos de un habitante IA (P4b, parte 1): sus fichas en el `<material>` y los verbos por escalón](extender/habitante-sentidos-y-verbos.md)
- [Escribir en VR (J3c): teclado del sistema o dictado para el chat](extender/escribir-en-vr.md)
- [La ficha de una IA (P4b, parte 2): su nombre, que es una IA, su modelo y lo que puede hacer, en es/en, en `cards()`](extender/ficha-de-una-ia.md)
- [Vuelo (v1): volar con permiso](extender/vuelo.md)
- [Impulso (v1): un lanzamiento corto de 4,5 m que decide el servidor](extender/impulso.md)
- [Burbujas de voz (v1): voz solo entre los de la mesa](extender/burbujas-de-voz.md)
- [La voz de una IA (IA2): `hablar` en el puente MCP, con un motor de voz del dueño](extender/voz-de-una-ia.md)
- [Espejo (v1): cosas de fuera dentro del mundo](extender/espejo.md)
- [Sucesos (v1, Y48 + Y48b): a world event that announces itself, advances alone and rewards everyone; Entorno switch and card](extender/sucesos.md)
- [Avatares propios del mundo (E3): CC0 o CC BY con su crédito, solo en ese mundo](extender/avatares-propios-del-mundo.md)
- [Avatar (v1): the picker, your uploaded .vrm and what the server keeps of your choice](extender/avatar.md)
- [Fixed phrases (frases v1): a closed list picked with one touch, read in each person's language; Entorno switch (SW1)](extender/frases.md)
- [World settings (ficha-mundo v1): the world's sheet (`ficha.json`) edited live by who rules it](extender/ficha-mundo.md)
- [Apps (M19 y H11 `.hyp`): una carpeta por app, que el motor lee y valida; su `main.ts` corre en una caja SES (M20)](extender/apps.md)
- [Importar un mundo (`db.sqlite` + `assets/`): ajustes, aparición, giros, avisos de tamaño y de licencia](extender/importar-mundo.md)
- [Franjas (v1, Y37): the band of the day, a hook for other features](extender/franjas.md)
- [Derribado (v1): falling is not dying](extender/derribado.md)
- [Idiomas del mundo (R-1, primer trozo): inglés por defecto, traducciones como ficheros](extender/idiomas-del-mundo.md)
- [Keymap v1 (teclas.ts): one key, one function; Default / Yours; the microphone on V](extender/teclas.md)
- [Personas ocultas (`pnj@1` `oculto`): el cable las muestra y las oculta; `card.hiddenWhen`](extender/pnj-oculto.md)
- [Writing an adventure with an LLM (J16): a closed brief and a checker to argue with](extender/aventuras-con-llm.md)
- [Caminos (v1): luz que recorre el suelo hasta cada zona](extender/caminos.md)
- [Send backpressure (BP1): snapshots skipped for a socket that does not drain, the connection cut after 10 s (4007)](extender/contrapresion.md)
- [HTTP routes: who may call what and what each can leak (SEC2)](extender/rutas-http.md)
- [Connection cap per network address (O4a): `MOTOR_MAX_CONN_IP`, close code 4006](extender/tope-por-ip.md)
- [QA mode: one switch the server allows (`MOTOR_QA=1`, `?qa=`, setting «QA mode», session marked `qa`; the Graboso's clips kept by the server, `POST /qa/clip`)](extender/modo-qa.md)
- [HUD frames that stack (`tras`, real heights, narrow screens, the phone dash button); `tools/hud-solapes.mjs`](extender/hud-marcos-apilados.md)
- [Walking: a brisk real walk (2 m/s) and a blend of the stroll, brisk walk, jog and sprint loops by speed](extender/andar.md)
- [The wrist menu in AR and changing between the flat page, AR and VR (xr-cambio.ts)](extender/menu-xr-cambio.md)
- [Compile the environment before drawing it (H12c): a tone, fog, sky or light-kind change links the world's programs first](extender/precompilar-entorno.md)
- [Floor height in VR: correct a wrong floor for eyes and hands together (J19)](extender/vr-altura-suelo.md)
- [Server in another wire format (J2b): «the world was updated, reload the page», the session never joins](extender/formato-distinto.md)
- [The page's console in the session log: errors, warnings and a stack behind ?qa=consola (QA gap 4)](extender/consola-informe.md)
- [Reconnection (U1R): the page makes a lost socket again, as the same guest; the server lets go of the old avatar](extender/reconexion.md)
- [The nearby list (V4): an HTML list of the people and things around you for screen readers and keyboards; key T](extender/lista-de-cercanos.md)
- [Sound mix (V6): notices volume apart, mono mode, reading the audio graph](extender/sonido-mezcla.md)
- [Comfort and safety (V7): the screen's flash limiter, seated mode in VR, reduced motion](extender/comodidad.md)
- [Escuchar y la ficha de aventura: el lector de un panel y la oferta de una persona (`pnj` v9)](extender/lector.md)
- [Banco de IA (M-7): a repeatable test of whether an AI can play in a world, judged from the server's state](extender/banco-ia.md)
- [Esquemas JSON públicos (IA3): `schemas/<formato>.schema.json` de los ficheros de un mundo, comprobados contra los validadores del motor](extender/esquemas.md)
- [Construir hablando (IA4, apagado por defecto): la IA coloca lo que una persona le pide, con SU permiso y deshacible por ella](extender/construir-hablando.md)
- [Cerradura (v1, D-042): a lock that opens with a code or a key; the server decides; the code is kept as a salted hash, never in clear; Entorno switch (SW1)](extender/cerradura.md)
- [Teletransporte (v1, N16): go next to someone, to a map site or to a photo's place; Entorno switch (SW1)](extender/teletransporte.md)
- [Environment variables: one generated table of every variable the code reads (`npm run variables:entorno`; a test keeps it complete)](extender/variables-de-entorno.md)
- [Movement wheel (J7b): moves as data, hold G](extender/rueda-de-movimientos.md)
- [Jump and run (J2), house avatars and animations (J1)](extender/salto-y-avatares-de-la-casa.md)
- [Density dial (U20), frames (U3), clock and notices](extender/densidad-y-marcos-de-la-interfaz.md)
- [Feature switches (funciones): turn a piece on or off in a running world](extender/funciones-de-un-mundo.md)
- [Map and player sheet (J5)](extender/mapa-y-ficha.md)
- [The Graboso (M18b): the relic that records what you see](extender/graboso.md)
- [Environment and elements (H4, H8, H12)](extender/entorno-y-elementos.md)
- [Web screens (N17): a panel of the world that shows a real web page](extender/pantallas-web.md)
- [Economy design simulator (internal tool, not wired to the engine)](extender/simulador-de-economia.md)
- [An AI neighbour with a daily budget (`habitante@1` `cerebro.topeDiario`): speaks until the cap, says so once, stays quiet; says it is an AI](extender/habitante-tope-diario.md)
- [Many AIs in one world (M-12 groundwork): `tools/enjambre-ia.ts`, a repeatable recipe that puts N agents in through the bridge and measures tick and bytes](extender/enjambre-ia.md)
- [Crowd test page (A1): `crowd.html`, N robots full vs baked, HUD and a measurement a browser check can read](extender/crowd-pagina.md)
- [The far crowd baked in the real plaza (A4 part 1): near people full, far people one instanced call, device class decides, `?multitud`](extender/multitud.md)
