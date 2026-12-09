# Ficha técnica del motor

Para quien tenga que decidir si monta algo sobre el motor. La versión para máquinas es
[`limits.json`](../limits.json) (esquema `numinia-engine/limits@1`); un test (`test/limits.test.ts`)
comprueba que cada número tiene estado y fuente. **Medido** = lo mide una prueba del repositorio
(se nombra) y la cifra lleva fecha, versión (commit), aparato y orden. **Ajuste** = una constante del
código (no se mide; se dice dónde está). **Estimado** = viene de estudios, de lo que publican otros o
de una pasada a mano **sin informe guardado** (así se dice); se sustituye por una medida cuando exista.
Versión 1 · 15 de octubre de 2026; cifras del servidor y de la página revisadas el 18-10-2026 en
`30da0fd` (v0.10.0), en el PC de desarrollo (AMD Ryzen 9 7950X, 32 hilos, Linux 7.2.9, Node 24.21).

## Qué sale hoy en cada nivel

| Nivel | Qué es | Hoy |
|---|---|---|
| **Base** | funciona en todo navegador con WebGL2 | instancia en servidor, simulación determinista, predicción en el cliente, dibujo WebGL2, enjambre de bots, módulos de juego (medido) |
| **Mejorado** | se enciende solo donde la API existe | XR (VR y AR): hecho y probado con emulador, **sin aparato real** (X1); WebGPU (lo elige three.js; sin prueba propia); voz: **relé por WebSocket** (30 m, 8 voces por oyente, escenario; LiveKit pendiente, M17 trozo 2) |
| **Frontera** | opcional, detrás de un interruptor | WebTransport: **aún no implementado** |

Se detecta por capacidad, nunca por nombre de navegador.

## Servidor

| Dato | Valor | Estado |
|---|---|---|
| Paso de simulación / reparto | 20 Hz / 10 Hz | **ajuste** del código (`TICK_HZ` en `packages/sim`, `snapshotEvery: 2` en `server.ts`); nada lo mide |
| Tráfico por persona (K=50 a 10 Hz) | tope 70 kbit/s. Sin red: **26,6 kbit/s** (`npm run gates`, 50 robots, 18-10 15:06 UTC, `30da0fd`). Por WebSocket **depende de cuánta gente hay en la sala** (cada uno recibe a sus 50 más cercanos): 14,3 con 25 robots, 26,8 con 50, 27,3 con 100 (`tools/swarm.sh`, 18-10, builds `39a9f73` y `d76d71a`) | medido; los 27,2 kbit/s con 1.000 del 15-10, **sin informe guardado** |
| Plaza de 1.000, un hilo, sin red | tope tick p99 ≤ 25 ms. Sale **8,4–8,6 ms** (`npm run gates`, 18-10 14:41 y 15:06 UTC, `30da0fd`). Ojo: la puerta toma 80 ticks, así que su «p99» es **el peor de 80**; y no lleva piezas, sólidos, objetos ni red | medido (`tools/gates.mjs`) |
| Plaza de 1.000 por WebSocket real (robots en el mismo PC) | tick p99 16–23 ms (14-10; el RUNLOG de ese día dice 17–23) | **sin informe guardado** (`tools/swarm.sh`) |
| Memoria del servidor vacío | **161–164 MB** de RSS (`GET /metrics` a los 14–17 s de arrancar, 18-10 15:08 UTC, `30da0fd`); 160–166 MB en `39a9f73`/`d76d71a` y 146–160 MB con 100 robots (18-10) | lectura a mano de `/metrics` (la orden, en la nota de `memory_rss_1000_people` de `limits.json`) |
| Memoria con 1.000 conectados | 169 MB (15-10): **no cuadra** con lo que ya ocupa en vacío; hay que volver a medirlo | **sin informe guardado** |
| Conectar 500 bots | ~0,4 s (15-10) | **sin informe guardado** |
| Personas por instancia, un hilo | PC de desarrollo: 100 medidas el 18-10 con `tools/swarm.sh` (tick p99 3,3–4,2 ms; informes guardados fuera del repo, en la carpeta de la ola 1 de rendimiento); 1.000 el 15-10 **sin informe guardado**. VPS-1 ~500, VPS-2 ~1.000 | medido hasta 100; 1.000 sin informe; VPS estimado |
| Conexiones por dirección de red (O4a) | **20** a la vez por dirección (`connections_per_ip` en `limits.json`); `MOTOR_MAX_CONN_IP=<n>` lo cambia, `0` lo quita. Pasado el tope, la puerta se cierra con el código **4006** y el motivo «too many connections from your address (max N): close other tabs or devices, or raise MOTOR_MAX_CONN_IP»; la página lo dice en su idioma y `/metrics` cuenta `rechazadasIp` (`result="rejected_ip"` en `/metrics.prom`). Detrás de un proxy: la dirección es la última de `X-Forwarded-For` si el socket es local o si `MOTOR_PROXY_CONFIABLE=si`; un socket local sin esa cabecera (desarrollo, bots, pruebas) no cuenta; IPv6 cuenta por /64 | **ajuste** del código (`packages/server/src/tope-ip.ts`); `test/tope-ip.test.ts` prueba que se cierra, nadie ha medido cuántas personas comparten una dirección |
| Clips de QA del Graboso (`POST /qa/clip`, solo con `MOTOR_QA=1`) | **64 MB** por clip (`qa_clip_max_mb`; más = 413) y **2048 MB** entre todos los de un mundo (`qa_clips_total_mb`; más = 507); un clip a la vez por dirección de red (429) y 2 en total (503); se guardan en `<MOTOR_MUNDO>/sesiones/clips/` y no se purgan solos | **ajuste** del código (`packages/server/src/clips-qa.ts`); `test/clips-qa.test.ts` prueba los topes, ninguna prueba mide el tamaño real de un clip de 60 s |
| Voz del probador en QA (`POST /qa/voz`, solo con `MOTOR_QA=1`) | trozos de ~30 s; **8 MB** por trozo (`qa_voz_trozo_max_mb`; más = 413) y **1024 MB** entre todos los de un mundo (`qa_voz_total_mb`; más = 507); un trozo a la vez por dirección de red (429) y 4 en total (503); se guardan en `<MOTOR_MUNDO>/sesiones/voz/` con la hora UTC de inicio en el nombre y no se purgan solos | **ajuste** del código (`packages/server/src/voz-qa.ts`); `test/voz-qa.test.ts` prueba los topes, ninguna prueba mide el tamaño real de un trozo de 30 s |
| Voz por cercanía (relé WebSocket, U10 + M17 trozo 1) | 30 m y área de interés; como mucho 8 voces por oyente (`voz_tope`); el escenario llega a todos. Ancho de banda de bajada por oyente (Opus 32 kbit/s, 86 B/trama con cabecera): **34,4 kbit/s por voz**, 8 voces = **275,2 kbit/s** como máximo (12 hablantes sin tope serían 412,8); una voz de escenario, 34,4 | medido (`test/voz.test.ts`, 30-10) |
| Voz por cercanía (LiveKit, M17 trozo 2) | 230 suscripciones por núcleo | estimado (LiveKit) |

Máquinas (OVH, sin IVA; [ovhcloud.com/fr/vps](https://www.ovhcloud.com/fr/vps/), leído el 18-10-2026): VPS-1 3,81 €
(**2 vCores, 4 GB**), VPS-2 7,21 € (4 vCores, 8 GB), SYS-3 (8 núcleos dedicados) 41,99 €. La página en español
enseña otra gama (VPS-1 con 4 vCores y 8 GB por 5,52 €): mira la de tu país antes de comprar. Las estimaciones de
personas suponen un núcleo compartido porque el motor usa **un hilo por instancia**; los vCores de más no suben esa
cifra, sirven para Caddy, los robots de prueba o una segunda instancia. Hasta 1.000 en una instancia basta un hilo;
más allá habría que repartir por regiones.

## Presupuesto de tamaño de mensajes (H3b)

Tope de una trama de la página al servidor: **2048 bytes** (`maxPayload` del WebSocket, `PASE_MAX` en `net`). Solo el mensaje
PASE usa más de 1024; `wsTransport` corta cualquier otro tipo que pase de 1024, como antes. Subir `maxPayload` hasta 2048 y no más:
hace falta para que quepa el pase (medido 630–1.813 bytes; un tope de 1.536 no cubriría el peor caso de hoy). Una trama de más de
2048 la cierra la librería (abuso); un mensaje mal formado, repetido o tardío se cuenta y no cierra nada.

| Mensaje (tipo) | Sentido | Tope | Por qué | Holgura | Mayor tamaño real | Estado |
|---|---|---|---|---|---|---|
| INPUT (1) | página → servidor | 6 | fijo: secuencia, dos ejes, botones | 0 (formato fijo) | 6 | medido (`test/mensajes-tope.test.ts`) |
| PING (3) | página → servidor | 5 | fijo | 0 | 5 | medido (ídem) |
| IDENTITY (10), petición | página → servidor | 201 | token de invitado (`g1.<id>.<día>.<firma>`) o billete `a2.` de un agente de fuera (ADR-080, hasta 200 caracteres) | 823 bytes bajo el corte de 1024 | 47 (invitado) | medido (`test/mensajes-tope.test.ts`; el tope, en `test/pase-cable.test.ts`) |
| PASE (12) | página → servidor | 2048 | el pase de numinia.com | 11 % sobre el peor caso emitible | 630 (un rol), **1.813** (5 roles CJK, 8 permisos, nombre de 40) | medido (`test/pase-cable.test.ts`) |
| PASE (12), IA de organización | puente → servidor | 2048 (el mismo) | el pase de una IA (suma `kind`, `state` y un `sub a_…`; nombre y roles como una persona) | 17 % sobre el peor caso emitible | 551 (un rol, nombre corto), **1.693** (5 roles CJK, nombre de 40, 2 permisos: una IA solo lleva entrar y construir) | medido (`test/pase-ia.test.ts`) |
| REPORT (9) | página → servidor | 1000 | un informe JSON; la página recorta `ua`/`gpu` si no cabe | 20 % sobre lo visto | 799 guardados (entrada) | medido en sesiones locales; **sin medir en aparatos reales** |
| VOICE (11) | página → servidor | 704 | 4 de cabecera + 700 de trama | 380 bytes (54 %) | 324 (20 ms µ-law) | medido (`test/mensajes-tope.test.ts`) |
| PANTALLA (17), trozo de imagen | página → servidor | 1.011 | 11 de cabecera + hasta 1.000 de imagen codificada (WebCodecs, VP8 o H.264); una imagen se corta en hasta 128 trozos y el servidor los pasa en orden, sin abrirlos ni guardarlos. Tope por pantalla: 250 kB/s, 22 imágenes/s y 400 trozos/s; pasado el tope se tira la imagen entera y las siguientes hasta la próxima clave | 13 bytes (1,3 %) | 1.011 (trozo lleno); una imagen de 1280×720 a 1,2 Mbit/s son ~10 trozos de media | medido (`test/pantalla-red.test.ts`); **sin medir en aparatos reales** |
| PANTALLA (17), empezar / parar | página → servidor | 40 | 8 de cabecera + nombre de la pantalla (hasta 32); parar, 3 + nombre | — | 14 | medido (`test/pantalla-red.test.ts`) |
| PANTALLA (17), trozo de imagen | servidor → página | 1.013 | 13 de cabecera + hasta 1.000; solo a quien está a 40 m o menos de la pantalla de vídeo y no la ha dejado atrás, y solo desde la siguiente imagen clave | 11 bytes (1,1 %) | 1.013 | medido (`test/pantalla-red.test.ts`) |
| PANTALLA (17), estado / pide clave | servidor → página | 47 / 4 | quién comparte, en qué pantalla, con qué codec y tamaño, y por qué acabó o se rechazó; a quien comparte, la petición de una imagen clave | — | 22 / 4 | medido (`test/pantalla-red.test.ts`) |
| FEATURE (7), intención | página → servidor | sin tope propio (campos con `maxBytes`) | texto empaquetado por esquema | 820 bytes bajo el corte de 1024 | 204 (`chat.decir`) de 26 intenciones | medido (`test/mensajes-tope.test.ts`) |
| SNAPSHOT (2) | servidor → página | sin tope (K=50) | 30 de cabecera + 6–8 por visible; si alguien acaba de ser puesto en otro sitio a propósito (teletransporte), 1 + 4 por cada uno durante 5 ticks | — | 330 con K=50 (sin saltos) | medido (ídem); la cola de saltos, calculada |
| LATIDO (16) | página → servidor | 2 | 1 de tipo + 1 de «estoy en una pestaña de fondo»; cada 400 ms. El servidor da por caída a la página que latió y calla 15 s (150 s si dijo que está de fondo); la página avisa sola a los 1,5 s si es el servidor el que calla | — | 2 | calculado (`test/latido-salto.test.ts`) |
| ACEPTAR (14) | página → servidor | 900 (`ACEPTAR_MAX`) | 1 de tipo + JSON `{versiones: {capa: versión}, datos: [id…]}` con lo que la persona acepta de las condiciones de entrada; hasta 4 capas y 40 ids de 40 caracteres como mucho, pero el tope de bytes llega antes. Solo cuenta si la persona ya se identificó, y no más de 5 por segundo (el resto se cuenta como malo) | 124 bytes bajo el corte de 1024 | 55 (la capa de ejemplo y un punto de datos), 28 (rechazarlo todo), 866 (el mayor que cabe: 2 capas con versión de 40 y 21 ids de 32) | medido (`test/ficha-mensajes.test.ts`, el tope; `test/condiciones-puerta.test.ts`, el rechazo) |
| CONDICIONES (13), pedir | página → servidor | 1 | solo el byte de tipo: «mándame las condiciones»; se puede pedir en cualquier momento, también antes de identificarse. Cualquier otra longitud se cuenta como mala | 0 (formato fijo) | 1 | medido (`test/ficha-mensajes.test.ts`) |
| WELCOME (5) | servidor → página | fijo | — | — | 30 | medido (ídem) |
| PONG (4) | servidor → página | 5 | fijo: 1 de tipo + los 32 bits de la hora que traía el PING, devueltos tal cual; con ellos la página mide su latencia | 0 (formato fijo) | 5 | medido (`test/ficha-mensajes.test.ts`) |
| CATALOG (6) | servidor → página | sin tope | JSON de todo lo que corre el servidor | — | 32.863 (se manda una vez al entrar) | medido (ídem) |
| FEATURE (7), evento | servidor → página | sin tope | esquema | — | 902 (`pnj.dialogo`) | medido (ídem) |
| STATE (8) | servidor → página | sin tope | esquema | — | 393 (`misiones`, calculado) | medido (ídem) |
| CONDICIONES (13), estado | servidor → página | sin tope (el fichero `condiciones.json` del mundo lo limita a 64 KiB) | 1 de tipo + JSON `condiciones-estado@1`: si la puerta está puesta, si estás dentro, qué capas te faltan y lo que el servidor guarda de ti. Con el texto completo de las capas (`capas`) al entrar y cuando se pide; sin él, como respuesta a ACEPTAR (y al apagar la puerta, a quien ya se identificó). Con la puerta apagada, al entrar solo se manda si se pide | — | 457 (oferta con el texto de ejemplo de la casa), 174 (respuesta a ACEPTAR), 93 (puerta apagada, si se pide); con texto de verdad, del orden del fichero (hasta ~64 kB) | medido (`test/ficha-mensajes.test.ts` los de ejemplo; el máximo, por el tope del fichero, calculado) |
| LEYENDO (15) | servidor → página | 901 (300 entidades por mensaje; una lista más larga va en varios) | 1 de tipo + 3 por persona (entidad en 2 bytes y un estado: 1 = leyendo las normas, 0 = ya no): quién está aún leyendo las condiciones, para dibujarle una burbuja. Solo un mundo con la puerta puesta lo manda: un cambio (4 bytes) cuando alguien llega, acepta o se va, y la lista entera una vez a quien se conecta; nada por tick ni en el SNAPSHOT | 123 bytes bajo el corte de 1024 | 4 (un cambio), 901 (lista llena) | medido (`test/ficha-mensajes.test.ts`) |

Los mensajes del servidor a la página no los limita el servidor (el navegador no pone tope); la columna «tope» de la bajada es
«sin tope». Los tamaños de bajada están aquí porque conviene saberlos, no porque haya un límite que defender.

Atención (no se ha cambiado ningún otro tope):
- **PASE**: el emisor (`numinia-web` `world-pass.ts`) corta los roles a 40 caracteres pero **no el nombre de la persona**: con
  200 caracteres el pase mide 2.423 y el motor lo rechaza sin que la persona lo sepa (cae a visitante, sin aviso porque la
  página no llega a enviarlo). Pedir a numinia.com que corte `name` a 40 (el motor ya lo hace) deja 11 % de holgura.
- **REPORT**: el informe de entrada guardado ya mide 799 de 1000. Si se añaden campos a `SHAPES` (`sesiones.ts`), mídelo antes;
  la página ya recorta `ua` y `gpu` a 60 si no cabe.
- **Intenciones FEATURE**: no tienen tope de trama propio; hoy la mayor es 204 bytes. Una función con un texto largo (p. ej. 1.000
  bytes) pasaría de 1024 y cerraría la conexión; `defineFeature` no lo avisa todavía.
- **Evento `pnj.dialogo`** (902 bytes, bajada): cerca de 1024 por convención; sin efecto hoy.

## Módulos de juego (funciones)

Cada función (gestos, y las que vengan) vive en `features/<id>/` y entra por el enchufe; receta en
[`EXTENDER.md`](EXTENDER.md). Todo medido por `test/feature.test.ts`.

| Dato | Valor |
|---|---|
| Ritmo por defecto de cada intento | 4 por segundo y jugador, ráfaga de 8 (cada intento puede declarar el suyo) |
| Intentos en espera por jugador | 32 por tick; el resto se tira y se cuenta |
| Alcance por defecto de un evento «cerca» | 32 m |
| Chat cercano en multitud (J3b) | cada oyente recibe como mucho **4 líneas por segundo** (`CERCA_TOPE`, ventana de 20 ticks), las de quienes están más cerca; la propia vuelve al momento. Con 200 hablando a la vez a menos de 20 m, el peor cliente recibe 495 B de chat en la ventana (sin tope: 20.200 B). **Medido** (`test/chat.test.ts`, «crowd (J3b)») |
| Campo de texto | hasta 512 bytes |
| Petición a una ruta de función (POST) | hasta 4 KB |
| Estado compartido | sin sitio, a todos; con sitio (`at`), solo a quien está cerca (J9); se guarda si se declara (S4) |
| Coste si no hay funciones | ninguno: no viaja ningún mensaje nuevo y los de antes no cambian |

### Estado derribado y muerte segura (Y45, Y46, Y47, Y45b)

Caer no es morir (pieza `derribado`, `docs/extender/derribado.md`). Apagada, no cuesta nada y la caída es la de siempre. Todo son **ajustes** (constantes de
`features/derribado/feature.ts` y del fichero del mundo) que comprueban `test/derribado.test.ts` y `test/derribado-pagina.test.ts`:

| Dato | Valor |
|---|---|
| Interruptor | fila «Estado derribado» en Entorno (quien dirige o manda); se guarda en `entorno/derribado.json` (`activa`). Sin fichero, apagada |
| Quién cae | la persona a la que la criatura quita toda la vida, y la golpeada en PVP hasta Aletargado (la misma pieza; sin ella, 5 s y 10 s como antes) |
| Tiempo derribado | 30 s por defecto; el mundo lo fija entre 5 y 120 s (`tiempoS`) |
| Alcance de quien levanta | 2,5 m (más la holgura de interacción); «E», el botón «Levantar» (el derribado más cercano a su alcance) o `levantar` de un agente |
| Qué se avisa y a quién | a 40 m: cae, ayuda, levanta, reaparece; a la persona: «Estás derribado» |
| Llamar a ayuda | una vez cada 5 s por persona |
| `muerteSegura` | `true` por defecto: **no se pierde nada** al caer ni al reaparecer (Y49). `false` solo lo declara (la tarjeta y el aviso lo dicen): el motor no quita nada, así que lo que un mundo pierda lo implementa y lo cuenta en su propia ficha |
| Punto de reaparición | `reaparicion { x, y?, z }` en `derribado.json`; sin él, el último punto seguro |
| Coste sin derribados | ninguno: el gancho del tic sale a la primera línea; la huella de la simulación no cambia |

## Objetos del mundo (H1, paridad con Hyperfy2)

Lo que se coloca y se queda (`features/objetos`): un modelo de la biblioteca de la casa (`activos/`, CC0) con su
sitio, giro, escala y nombre. Medido por `test/objetos.test.ts`.

| Dato | Valor |
|---|---|
| Objetos por zona | hasta 2.000; la lista entera llega a quien entra |
| Entrar en una zona llena (2.000) | 186,8 kB en 2.001 mensajes; 0,3 ms del servidor por persona (pasada a mano del 15-10: la prueba solo comprueba < 200 ms) |
| Quién construye | por rol (H3, personas y agentes igual); @todos sí o no lo guarda el mundo (`MOTOR_CONSTRUIR` solo siembra uno nuevo; luego `/construir todos\|nadie`) |
| Deshacer | los 50 últimos cambios de cada constructor; un arrastre de menos de 1 s cuenta como uno |
| Ficheros | `GET /a/<sha256>.glb`, caché de un año; se bajan 4 a la vez, el más cercano primero |
| Animación | la primera del modelo, en bucle, solo a menos de 40 m (móvil frío) |
| Trazos pintados en VR (J18b) | hasta 40 vivos por persona (contados por quien los firmó; borrar o deshacer devuelve el sitio) y 300.000 triángulos de trazos por mundo (puntos × 16 por trazo: 31 trazos llenos); el servidor lo decide al colocar o duplicar, leyendo los puntos del fichero. Un trazo: 600 puntos, 32 kB, 9.600 triángulos como mucho. Un trazo que no cabe no deja fichero: la página pregunta antes de subirlo (`cupo`) y el servidor quita a los 10 min el fichero .trazo que se subió y no se colocó. Medido por `test/trazo-topes.test.ts`, `test/trazo-sin-colocar.test.ts` y `tools/e2e-piernas/pincel-vr.mjs` |

## Subir tus ficheros (H9, paridad con Hyperfy2)

Soltar un `.glb` en el mundo (o «Subir modelo…») lo sube por su sha256 y lo coloca donde se suelta. Solo quien puede
construir. Medido por `test/subidas.test.ts` y `tools/e2e-piernas/subir.mjs`.

| Dato | Valor |
|---|---|
| Quién sube | quien puede construir (billete de invitado I1 en `Authorization: Bearer`; sin él 401, sin permiso 403) |
| Tipos | glb, vrm, png, jpg, webp, ktx2, hdr, mp3, ogg, mp4, webm (otro: 415) |
| Tope por fichero | glb y vrm 12 MB (como Hyperfy2) · png, jpg, webp 4 MB · ktx2, hdr, mp3, ogg 8 MB · mp4, webm 32 MB (más: 413) |
| Tope entre todas | 1 GB por servidor (más: 507); 4 subidas a la vez (más: 503) |
| Tope por identidad | 128 MB por identidad de invitado (más: 507, con el tope y lo usado; `upload_per_person_max`, medido por `test/subidas.test.ts`); la suma se rehace de `subidas.jsonl` al arrancar |
| Comprobación | el servidor calcula el sha256 y lee el fichero: un .glb entero (cabecera, trozos, JSON), el resto por sus primeros bytes (mal: 422) |
| Repetidos | la página pregunta antes (`HEAD /a/<sha256>.glb`); lo que ya está no se sube ni se guarda dos veces |
| Huecos (U12) | una imagen de hasta 4.096 px por lado entra en un hueco (más: se rechaza con motivo); la página la reduce antes a 2.048 px y redibuja las JPEG sin su EXIF. Medido por `test/huecos.test.ts` y `tools/e2e-piernas/huecos.mjs` |

## Avatares VRM (J1)

Tú y los jugadores más cercanos, como humanoides VRM con animaciones; el resto, cápsulas. Medido por
`test/avatares.test.ts`, `test/avatares-biblioteca.test.ts` y la pierna `tools/e2e-piernas/avatares.mjs` (Chromium y Firefox).

| Dato | Valor |
|---|---|
| Avatares de la casa | 3 de 100Avatars (Polygonal Mind), CC0 dentro del fichero y en su fuente (`activos/avatares/LICENCIAS.md`) |
| Triángulos por avatar | como mucho 10.000 (más = rechazado); los de la casa, 2.130–2.880 |
| Peso por avatar | 974–1.142 kB, una vez (caché de un año por sha256), solo los de quien está cerca |
| Animaciones | quieto, andar, trotar, correr, en el aire: 491 kB las cinco, se piden según hacen falta (UAL1 de Quaternius, CC0) |
| A la vez | 60 en escritorio, 25 en XR, 12 en móvil (el resto, cápsulas); se reparte dos veces por segundo, los más cercanos primero |
| Animación | solo a menos de 40 m; de pie (respirando) no obliga a dibujar más deprisa; cambio de clip fundido en 0,2 s, sin pose en T |
| Código | three-vrm llega después del primer cuadro (64 kB gz aparte); el arranque crece 5 kB gz |
| Material | Lambert con la textura del avatar (sin MToon: costaría ~30 kB gz más en el arranque) |

## Multitud horneada (A4, parte 1)

Con `?multitud` (apagada por defecto), la gente lejana de la plaza se dibuja como figuras horneadas (la animación del robot de la casa en una textura): **una sola llamada de dibujo para todas**; los cercanos conservan su avatar completo. Decide la clase de aparato (`packages/render/src/multitud-politica.ts`), nunca el nombre del navegador. Detalle: `docs/extender/multitud.md`.

| Dato | Escritorio | XR | Móvil |
|---|---|---|---|
| Completos a la vez (estimado) | 40 | 16 | 8 |
| Horneados desde (m, estimado) | 30 | 20 | 20 |
| Horneados a la vez (estimado) | 600 | 150 | 100 |
| Cambio de una persona | como mucho una vez por segundo (medido, `test/multitud.test.ts`) | | |
| Coste del horneado (medido, SwiftShader) | 47 ms una vez, 1,8 MB de textura, 3.237 triángulos por figura | | |
| Medido con 200 bots + 200 sintéticas (SwiftShader, PC cargado: solo vale antes/después) | 105 llamadas con multitud frente a 173 sin ella; 211 figuras en una llamada; CPU de cuadro p50 6,4 frente a 11,7 ms | | |

El ahorro de llamadas viene sobre todo de que hay menos avatares completos (40 frente a 47–60); lo que añade la multitud es una llamada. Los cuadros por segundo de SwiftShader no son cifra de GPU.

## Misiones y personas (J5) y cosas que se usan de cerca (J4)

Las misiones, las personas que las dan y las cosas que se cogen las escribe la aventura como texto (`mision@1`,
`pnj@1`, `cosa@1`; `docs/extender/misiones-y-personas-pnj.md`). Medido por `test/misiones.test.ts` y `tools/e2e-piernas/misiones.mjs`.

| Dato | Valor |
|---|---|
| Coste por tick | 1.000 jugadores esperando llegar a un sitio: p99 0,18 ms (p50 0,09; pasada a mano del 15-10: la prueba solo comprueba < 5 ms); solo se mira a quien tiene un paso «llega a», cada 0,2 s |
| Alcance para hablar o coger | el radio de cada persona o cosa (1-8 m; el ejemplo, 3 y 2 m); el servidor acepta 1,5 m más |
| Límites | 16 misiones activas, 16 pasos por misión, 4 respuestas por nodo, 64 nodos por persona; textos en bytes UTF-8 |
| Progreso | por invitado (I1), en el almacén del servidor (S4); solo le llega a su dueño |
| Dibujo | el robot de la casa, quieto: 19 draw calls por persona (el tope del nivel D es 80): falta LOD |
| Puertas, botones y cosas que se cogen (J4, v1) | el servidor decide y avisa a 30 m; alcance 1-16 m por pieza (puerta 2,5, botón y cosa 2 m por defecto) y 1,5 m de margen; una puerta se cierra sola a los 0-120 s; un botón abre la puerta que nombra por una señal solo del servidor; una cosa en la mano por persona, se suelta donde estás o al salir; mismo gesto en PC, móvil y VR; medido por `test/interacciones.test.ts` (sin aparato real) |

## Aparato

Todo **estimado** (fuente: estudio de límites, 13-10). La ciudad se diseña al nivel B: lo que entra
en Quest entra en todo.

| | A · escritorio WebGPU | B · Quest 3 / Pico 4 | C · móvil medio | D · móvil viejo |
|---|---|---|---|---|
| Triángulos en pantalla | 2–3 M | 300–500 k por ojo | 300–500 k | 150–250 k |
| Draw calls | ≤ 1.500 | ≤ 150 por ojo | ≤ 150 | ≤ 80 |
| Naturaleza entera (terreno + árboles + hierba + fauna): llamadas / triángulos, medido | ≤ 8 / 15 k | ≤ 7 / 10 k | ≤ 6 / 8 k | ≤ 5 / 4 k |
| Texturas (KTX2) | ≤ 1 GB | ≤ 256 MB | ≤ 256 MB | ≤ 128 MB |
| Luces | varias + sombras | sol + 2 sin sombra | sol + 1 | sol |
| Avatares completos | 60–100 | 12–25 | 12 | 6 |
| Avatares VRM a la vez (tope del motor, medido) | 60 | 25 | 12 | 12 |
| Figuras horneadas | miles | 300–500 | 200 | 100 |
| Fuentes de audio | 32 | 16 | 8 | 4 |
| Descarga por zona | ≤ 60 MB | ≤ 40 MB | ≤ 30 MB | ≤ 15 MB |
| Hasta poder jugar | ≤ 15 MB | ≤ 12 MB | ≤ 10 MB | ≤ 6 MB |
| fps objetivo | 60 | 72 | 30 | 30 |
| Imagen en una sesión XR: escala mínima por lado (regulador XR, `xr_viewport_scale_min`, igual en todos) | ≥ 0,6 | ≥ 0,6 | ≥ 0,6 | ≥ 0,6 |

## Ajustes (N2)

El menú de ajustes (tecla O o el engranaje) es HTML de verdad; lo leen los lectores de pantalla y los agentes
(`window.__numinia.ajustes`). Cómo crece: [`extender/anadir-un-ajuste.md`](extender/anadir-un-ajuste.md), [`extender/anadir-una-capacidad.md`](extender/anadir-una-capacidad.md).

| Dato | Valor |
|---|---|
| Ajustes del motor | 24 en 6 grupos: gráficos, sonido, controles, accesibilidad, interfaz, privacidad |
| Ajustes que añade una función o un mundo | hasta 16 cada uno (medido, `test/ajustes.test.ts`) |
| Guardado | en el navegador: hasta 64 valores y 8 KB por clave (medido); el motor por aparato, funciones y mundos por mundo |
| Calidad | automática (según el aparato) · baja (ratio 1, 30 fps) · media (1,5 y 60) · alta (2 y 60); el modo batería manda (1 y 24) |
| Nivel del aparato | A escritorio · B visor (clase móvil que puede VR) · C móvil · D móvil de ≤ 2 GB: estimado hasta medir aparatos reales (T1) |
| Lo que pesa en la página | +12,0 kB gz al arrancar (histórico, 15-10: 260,7 kB de entonces; la cifra única de hoy está en «Navegador, gráfica y red») |

## Navegador, gráfica y red

| Eje | Estado |
|---|---|
| Chromium | e2e pasa (medido, `tools/e2e.mjs`) |
| Gecko (Firefox) | e2e pasa (medido, `tools/e2e.mjs`) |
| WebKit (Safari) | **sin probar**: Playwright WebKit no corre en la máquina de desarrollo; prueba manual |
| WebGL2 | nivel Base, todos los navegadores objetivo |
| WebGPU | Chromium sí; Firefox en Windows/Mac; Safari 26+ (estimado) |
| WebSocket | transporte actual (medido, `test/server.test.ts`) |
| Lo que baja la página antes de dibujar | **451,5 kB gz** en 11 ficheros (medido 18-10-2026 15:06 UTC en `30da0fd`, `npm run gates` / `npm run tamano`: html + css + módulos de arranque, gzip -9 cada uno; meta D2 300 kB, tope de la puerta 480 kB). Lo que de verdad viaja es **brotli**: 376,3 kB los mismos ficheros. Detalle en `docs/MEDIDAS.md` |
| WebTransport | no implementado |

## Cómo se mantiene

Cambia un número en `limits.json`, no en esta página; cuando una prueba lo mida, pasa a `measured`
con `test` y `date`. El test falla si un valor medido apunta a un archivo que no existe.
