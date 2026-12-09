# Lo que sabemos — el proyecto, destilado para quien trabaja en el motor

Todo lo aprendido entre el 11 y el 15 de octubre de 2026 (estudios, medidas, decisiones de Pablo, lo
que nos enseñó el agente de IA en Hyperfy), en una página por tema. **Léelo antes de diseñar una
fila**: casi todo lo que vas a preguntarte ya se contestó, con número o con fuente.

- Las fuentes completas (25 notas, cada afirmación con su URL, copias en `raw/`) viven en
  `../mmo-browser-study/`. Aquí va lo que manda; allí, el porqué largo.
- Lo que se convirtió en trabajo está en `docs/BACKLOG.md` (la tabla de §8 dice qué fila sale de qué).
- Si algo de aquí choca con `AGENTS.md`, manda `AGENTS.md`. Si choca con una medida nueva, gana la
  medida: corrige este documento en el mismo commit.

---

## 1. Decisiones tomadas

| Decisión | Por qué, en una línea | Fuente |
|---|---|---|
| Motor propio, fino, AGPL-3.0, TypeScript de punta a punta, sobre three.js r186 (`WebGPURenderer`) | Nada libre en oct-2026 junta WebGPU + XR + 1.000 en una instancia + TypeScript; three elige solo WebGPU o WebGL2 y hace XR con los dos | `EVALUACION-MOTORES-2026.md` §8, `EL-MOTOR.md` §0 |
| Frontera primero, escalera hacia abajo; suelo = cualquier navegador con WebGL2 | Pablo, 11-10: el techo primero, el móvil viejo es la última prueba, nunca el origen del diseño | `PLAN-MOTOR-WEB-3D.md`, `EL-MOTOR.md` §3 |
| VR es requisito duro; **la AR va primero** | Pablo, 11-10 y 15-10 («la AR me interesa muchísimo») | `REALIDAD-CRUZADA.md` |
| 1.000 personas en una instancia como diseño, 5.000 como horizonte (con dilatación de tiempo) | Pablo: «eso parece bien» (11-10) | `LIMITES.md` §1 |
| El servidor manda; el cliente solo predice su propio avatar | Auditable, sin trampas de posición (el error de Hyperfy, §4) | `PREGUNTAS.md` #5 |
| Simulación determinista: tick fijo de 20 Hz, punto fijo Q16.16, azar con semilla, huella por tick | Es lo que deja grabar, reproducir y que una IA mantenga el motor: cada fallo se vuelve un test | `EL-MOTOR.md` §2.3, `docs/DETERMINISM.md` |
| Zonas unidas por portales, copias cuando se llenan, regiones en hilos dentro de una instancia; nunca «sin costuras» entre servidores | Coste y complejidad; lo que hacen los que aguantan | `PREGUNTAS.md` #7 |
| Red: solo lo cercano (área de interés con tope por persona), binario; WebSocket hoy, WebTransport como escalón de arriba detrás de la misma interfaz | Ancho de banda O(N) en vez de O(N²) | `PREGUNTAS.md` #8 |
| La lógica vive en el servidor; los scripts de mundo, en un sandbox del servidor (SES por defecto) | El cliente dibuja y manda teclas | `PREGUNTAS.md` #9, nota 16 |
| El mundo son datos: glTF + manifiesto JSON con esquema; los formatos solo crecen (aditivos) | Contenido que sobrevive al motor | `PREGUNTAS.md` #10 |
| Unidad de contenido: **carpeta de texto** (`app.json` con esquema y versión + `main.ts` tipado + activos por sha256) como verdad; **paquete glTF con extensión `NUM_app`** como entrega. `.hyp` es entrega, no verdad | Diff y PR para personas y agentes; migraciones; salida de emergencia a glTF | `EVALUACION-MOTORES-2026.md` §3.4, notas 16 y 16a |
| Física: Rapier determinista en WASM (provisional, se mide) | Determinismo entre navegador y servidor | `PREGUNTAS.md` #13 |
| Avatares VRM 1.0, ≤ 10.000 triángulos; completo cerca → maniquí → horneado lejos | Presupuesto de la Quest | `PREGUNTAS.md` #14, `LIMITES.md` §3 |
| Voz con LiveKit, por cercanía, con tope de voces audibles y modo escenario | La voz es el coste que manda a escala (§2) | `PREGUNTAS.md` #15 |
| Red y descompresión en workers; COOP/COEP solo bajo `/w/*` | El hilo principal es del dibujo | `PREGUNTAS.md` #16 |
| Identidad: invitado primero; passkey y wallet para volver a ser tú | Decentraland perdió el 72 % de los nuevos en el paso de registrarse | `PREGUNTAS.md` #17, nota 03 |
| Invitado en el motor (I1, 15-10): billete firmado guardado en el navegador, sin cuenta ni datos; el mismo navegador = el mismo invitado; lo de cada persona se guarda por su id, nunca por la entidad | Funciona sin pedir nada a nadie; passkey y wallet llegarán encima | `docs/extender/quien-es-quien.md` |
| Grupos: la pieza ahora (un id compartido que el servidor conoce: prioridad en el área de interés, portal juntos, canal propio), la pantalla después | Barato hoy, caro mañana | `PREGUNTAS.md` #19 |
| Los agentes de IA entran como jugadores por el mismo protocolo, LLM solo por evento, nunca moderan a personas, siempre se identifican; lo demás que pueden hacer lo decide su rol, como a cualquiera (Pablo, 15-10: «los agentes tendrán también sus permisos»; con permiso, construyen en directo); por PR (MCP) proponen cambios al repositorio | Nativo para IA sin darles poder | `PREGUNTAS.md` #21, `EL-MOTOR.md` §2.8 |
| Juego en el servidor y transaccional; escape rooms como máquinas de estado; sin azar de pago | Auditable y legal | `PREGUNTAS.md` #22 |
| URLs: ciudad en `numinia.com/w/<zona>`, activos en `assets.numinia.com`, instancias en `ix-<n>.numinia.com`; los Hyperfy de hoy no se tocan | Almacenamiento por origen, caché por sitio | `LIMITES.md` §4 |
| La regla de las reglas: cada función declara API, nivel (Base/Mejorado/Frontera), escalón de bajada, **alternativa accesible** y prueba; se detecta por capacidad, nunca por nombre de navegador | Saber qué funciona dónde, verificado | `FUNCIONALIDADES.md` §0, `ACCESIBILIDAD-3D.md` §4 |
| Licencias: **motor AGPL-3.0-only** (Pablo, 15-10: «el motor va a ser AGPL»; repo público en GitHub), ciudad AGPL-3.0 con CLA, mundo y avatares CC0; las dependencias siguen siendo permisivas | El CLA sigue pendiente (#29) | `DISENO-MOTOR-NUMINIA.md` §10 |
| Hyperfy sigue con los eventos de hoy; el motor nuevo solapa, no salta | Sin riesgo para lo que ya funciona | `PREGUNTAS.md` #31 |
| Movimientos (gestos, bailes, sentarse): todo CC0; un original → dos salidas (`.vrma` para este motor, `.glb` para Hyperfy); nunca se edita una salida a mano | Pablo, 14-10; Mixamo prohibido | `../movimientos/PLAN.md`, `COBERTURA.md` |
| Calidad de cuadro: nunca perder cuadros a la tasa nativa del visor (72 Hz garantizados en Quest 3 / Pico 4 → 13,9 ms, diseñar para ≤ 10 ms; 90 Hz objetivo); escritorio a la tasa del monitor; móvil 60 objetivo, 30 suelo declarado | Se mide p99 del cuadro y cuadros perdidos, no «fps medios» | `EL-MOTOR.md` §2.2 |
| Los tres principios de Pablo (14-10): nativo para IA, móviles fríos, límites publicados | Mandan sobre cualquier tarea | `AGENTS.md` |
| Servidor de pruebas: empezar por la máquina más pequeña (OVH VPS-1, Gravelines, Ubuntu 24.04) y subir | Pablo, 15-10 | `SERVIDOR-X3-paso-a-paso.md` |
| **Cada sesión cuenta cómo entró el jugador** (aparato, navegador, gráfica, XR, cuadros, ping, batería), sin IP ni identidad, 14 días | Pablo, 15-10: «ahí es donde aprenderás más»; se aprende de los aparatos reales antes que de los emuladores | T1, `docs/MEDIDAS.md` |
| Vincular el móvil con el ordenador o el visor: **de momento no** | Pablo, 15-10 | I2 (aparcada) |
| **Se construye en vivo, como en Hyperfy2**: quien tiene rol de constructor coloca, mueve y borra y todos lo ven al momento, guardado como texto y con deshacer; los agentes de IA igual, si su rol lo permite (Pablo, 15-10) | Pablo pidió «como mínimo el nivel de Hyperfy2» (15-10), y construir dentro del mundo es lo que lo define; la verdad sigue siendo texto, así que el PR sigue siendo posible | `docs/HYPERFY2-PARIDAD.md` §2, H1, M22 |
| Cámara de ratón propia (no OrbitControls): órbita, rueda hasta 1.ª persona, andar hacia donde mira; nunca para un evento | La entrada se reparte con el constructor y hay dos modos (jugar, construir) | BACKLOG N1 (15-10) |
| Constructor con el gizmo de three (`TransformControls`, perezoso), teclas de Hyperfy2 (1–4, Tab, T, Ctrl, P) y de Blender (G, R, X/Y/Z, Mayús+D, N, F); un arrastre = un paso de deshacer; nada salta atrás | Lo que ya saben quienes vienen de Hyperfy2 y de Blender (Pablo, 15-10) | BACKLOG M22 (15-10) |
| Subidas por `PUT /a/<sha256>.<ext>` con el billete de invitado, solo quien construye; el servidor calcula el sha256 y lee los bytes; topes por tipo (glb 12 MB, como Hyperfy2) y 1 GB en total | Contenido por hash, sin listado, sin fiarse del cliente | BACKLOG H9 (15-10) |
| Saltar y correr como Hyperfy2 (gravedad 20, salto 1,5 m, uno más en el aire; correr 6 m/s, andar 2 m/s desde el formato 8 de la simulación (1,6 en los formatos 6-7): antes, en J2, se dijo 8 m/s); un avatar solo avanza con sus propias entradas | Predicción exacta aunque las entradas lleguen tarde o juntas | BACKLOG J2 (15-10) |
| Avatares de la casa: 3 VRM CC0 de 100Avatars; animaciones `.vrma` convertidas de UAL1 (CC0); sin MToon; VRM para los más cercanos (60 / 25 / 12) | Arranque ligero y licencia limpia | BACKLOG J1 (15-10) |
| El chat es una función del enchufe, no un mensaje del núcleo: cercano 20 m, zona con tope propio, nombres solo a quien los dibuja, `/` a las funciones (`api.listen`) | Lo que se añadió al enchufe sirve a H3 y P5 | BACKLOG J3 (15-10) |
| Un ajuste es un dato: el motor, las funciones y los mundos declaran los suyos y el menú se pinta solo; lo que no puede funcionar no se enseña; se guarda solo lo elegido | Crecer sin tocar el menú; en lo demás manda el aparato | BACKLOG N2 (15-10) |
| Misiones, personas y cosas de misión son texto de la aventura (`mision@1`, `pnj@1`, `cosa@1`); el árbol de diálogo es la política (un modelo solo podrá redactar la línea, P5) | Una aventura nueva no toca el motor; lo que dice una persona no lo decide un modelo | BACKLOG J5 (15-10) |
| El mapa solo enseña lo que la página ya recibe (área de interés); forma y color en cada marcador; norte = -z | Privacidad y daltonismo | BACKLOG J5 (15-10) |
| Entorno = estado de la zona (todos ven el mismo cielo); los elementos llevan `at` y ficha; la calidad, por nivel de aparato decidido por capacidad | Quien no ve sabe que hay una hoguera; el móvil no se calienta | BACKLOG H4, H8, H12 (15-10) |
| **Guardar el progreso: passkey del propio motor** (camino B); la cuenta de numinia.com se une después (O4) | Jugar sigue sin pedir nada; quien quiere conservar lo suyo da un toque; sin correo ni coste por persona | Pablo, 15-10; `INTERFAZ-Y-MODS.md` §13 |
| La interfaz son datos (marcos) pintados en página, en VR y como texto; addons de datos primero, con código encerrado después; mods = paquetes de recursos y de datos + scripts del servidor | Una IA los escribe desde el esquema; nada ajeno corre en la página | Pablo, 15-10; `INTERFAZ-Y-MODS.md` |
| **Las IAs del mundo son jugadores** (P4a): entran por el mismo protocolo con un billete de agente firmado con un secreto aparte del de invitados; el servidor les pone el nombre que declara la aventura + « · IA»; viven en un servicio aparte (`numinia-habitantes`), nunca en el tick; escalón E0 = guion sin LLM, y si el modelo cae vuelven a E0; no recuerdan a nadie; las personas de guion (`pnj@1`) siguen siendo datos | Sus topes y permisos son los de cualquiera sin código extra; el mundo sigue si se caen; nadie lleva la marca de IA sin serlo | Pablo, 15-10; `../mmo-browser-study/DISENO-IAS-MOTOR.md` |
| Edades: el motor no las gestiona; la plataforma, las comunidades y la clasificación de cada aventura (niños, mayores…) | Pablo, 15-10 | — |

## 2. Lo medido (número, dónde y cuándo)

| Qué | Número | Notas |
|---|---|---|
| Determinismo entre motores de JS | huella `fa94375e` (formato 1) y `93b192c8` (formato 2, con salto, J2) igual en Node, Chromium (V8) y Firefox (SpiderMonkey) | WebKit/Safari **sin probar**: Playwright WebKit no arranca en Bazzite (X2) |
| Un habitante IA E0 (P4a, 15-10) | servidor: como un jugador (200 habitantes, tick p99 4,2 ms; 200 robots, 10,2); servicio: ~0,07 % de un núcleo y ~1,2 MB por habitante + ~100 MB fijos | A mano en el PC, 25 s cada medida, servidor y servicio en núcleos aparte; **no** en el VPS (`limits.json`, estimado) |
| 1.000 personas por WebSocket real, un núcleo | tick p99 17–23 ms, 25,5 kbit/s por persona, 20 Hz exactos; con salto y correr (J2, 15-10): p99 19,3 ms, 27,2 kbit/s | PC de desarrollo (Ryzen 9 7950X); en un VPS se espera 1,5–2,5× peor (estimado, X3 lo mide) |
| Un hilo, todos a menos de 80 m | 1.000 → p99 10 ms · 2.000 → 21 · 3.000 → 36 · 4.000 → 53 (14-10); con E8 (31-10, banco sin red, PC tranquilo): 1.000 → tick con envío p50 4,5–5,0 · p99 5,7–7,9 ms, antes 6,2–6,4 · 7,5–12,3 | Se rompe entre 3.000 y 4.000: regiones en hilos solo para el horizonte de 5.000 |
| Área de interés ingenua (ordenar ~999 candidatos por cliente) | p99 146 ms con 1.000 | Por eso: rejilla de 8 m, anillos, quickselect. El 70 % del tick (perfil del 31-10) era elegir los 50: el montón de E1 se hundía con k/n ≈ 1/5; E8 lo cambia por quickselect con pivote del envío anterior (−29 % el tick, mismos bytes) |
| Los dos tipos de tick | impar sin snapshot: p50 ~0,09 ms; par con snapshots: el p99 | Juzga siempre por p99 y por la respuesta del tick (retraso + duración), nunca por p50 |
| `--max-semi-space-size=64` | sin ganancia (12 + 9 pasadas) | No copiar banderas de Node sin medirlas |
| Latencia desde casa de Pablo | Gravelines 25 · Estrasburgo 27 · Roubaix 27 · Hetzner Núremberg 43 · Falkenstein 50 · Helsinki 65 · Vultr Madrid 5 ms | |
| Cliente Hyperfy de hoy | 1,25 MB de JS + 1,49 MB de PhysX comprimidos | Nuestro cliente (PP1): 210 kB comprimido |
| Escaneo de QR → efecto en la plaza (R1) | 4 ms en local | Sin medir con móvil real |
| Entrar en una zona con 2.000 objetos colocados (H1) | 186,8 kB en 2.001 mensajes; 0,3 ms del servidor por persona | El sha256 del modelo en texto es dos tercios del peso: un índice de modelos lo bajaría (M16). Codificar cada entrada en cada entrada costaba 7,2 ms: ahora se codifica una vez |
| Cliente de la plaza tras H1 | 245 kB comprimidos al arrancar + 15 kB (cargador glTF) cuando llega la primera cosa | Antes de H1, 228 kB; D2 pide ≤ 300 kB |
| Conversión de animaciones (UAL1 de Quaternius, CC0) | caderas 0,916 → 0,533 → 0,917 m al sentarse y levantarse, 0 errores | Defectos conocidos en §3.4 |
| Misiones: 1.000 jugadores esperando llegar a un sitio | tick de las funciones p99 0,18 ms (p50 0,09) | `test/misiones.test.ts`, 15-10 |
| Entorno por nivel (A mira una hoguera y un estanque) | A 64–67 llamadas, ~2.200 triángulos; D 12–22 llamadas, ~2.400 | WebGL2 por SwiftShader: los ms no valen para un móvil (15-10) |
| Arranque de la página (lo que baja antes de dibujar) | 434,9 kB gz (meta 300, tope de la puerta 480) | `npm run tamano`, 18-10; qué entra en `docs/MEDIDAS.md`; plan en BACKLOG D2 (342 el 15-10 contaba menos ficheros) |

**Hechos de plataforma (oct-2026), comprobados en fuente:**
- WebGPU dentro de XR solo es producción en Vision Pro; en Quest es experimental (v146–v152, tras banderas) → en Quest, backend WebGL2.
- iPhone no tiene WebXR: allí todo se juega en plano o con la cámara dibujada detrás. Firefox y Safari de escritorio, tampoco.
- La Quest 3 da sus cámaras a las páginas por `getUserMedia`; cámara, GPS y WebXR exigen HTTPS.
- El GPS del móvil falla ~4,9 m: solo sirve para zonas de ≥ 30 m, nunca para colocar cosas.
- `KHR_interactivity` está ratificado (15-07-2026) pero three.js no lo lee; la física de Khronos sigue sin ratificar.
- Ningún estándar web deja que un lector de pantalla «vea» una escena 3D, y el lector del sistema no entra en una sesión inmersiva (Meta lo dice): **el motor tiene que ser su propio lector**.
- Los ejemplos de AR de three r186 son solo para `WebGLRenderer`; con `WebGPURenderer` hay que leer `src/renderers/common/XRManager.js`.
- En España, los operadores bloquean rangos de Cloudflare durante los partidos de LaLiga: una ciudad cuyos activos solo están en Cloudflare se queda sin activos.

## 3. Reglas aprendidas

### 3.1 Red y servidor
- **Nunca mandar todo a todos.** Hyperfy escribe cada paquete en cada socket (`ServerNetwork.send()`): eso es O(N²) y es su techo. Aquí, siempre área de interés.
- **Nunca fiarse de la posición que manda el cliente.** Hyperfy reenvía la transformación del jugador sin validarla; aquí el servidor aplica entradas.
- Pruebas de carga en lazo abierto (cadencia fija, como wrk2): si no, la medida sufre «omisión coordinada» y miente a la baja.
- Un número de servidor solo vale con **steal < 2 %**; la columna `st` de `vmstat` se lee por nombre (las versiones nuevas añaden `gu` detrás); pausar `apt-daily*` mientras se mide.
- Con un servidor de un hilo se compara **precio por núcleo dedicado**, no número de vCPU.
- **La voz por cercanía es lo caro a escala**: ~230 suscripciones de audio por núcleo → ~13 núcleos para 1.000 oyentes con 3 voces audibles. Tope de voces, DTX, modo escenario.
- Un LLM cuesta por **cadencia**, no por modelo: por evento ≈ 0,0024 $ por agente y hora; sondeando cada 2 s, 0,29 $.
- Un avatar solo avanza cuando se aplica una entrada suya, también la gravedad (los «usercmd» de Quake): la predicción queda exacta con entradas tardías o agrupadas; una pestaña oculta se queda quieta, también en el aire (J2).
- Lo que solo importa a una función va por el enchufe, no por un mensaje del núcleo; si al enchufe le falta algo, se añade genérico (`api.listen`, alcance `"server"`, `api.visible`, `api.activo`: J3, H9).
- Los nombres sobre la cabeza van solo a quien dibuja esa entidad (su último snapshot): nunca todos a todos (J3).

### 3.2 Cliente, móvil y XR
- **El cliente es más riesgo que el servidor**: el mejor cliente WoW en three.js cae a 25 fps con 200 personajes animados en una RTX 5070 Ti. Medir la multitud (A1) antes de prometer una plaza llena.
- Presupuesto del nivel B (Quest 3 / Pico 4): ≤ 100–150 draw calls por ojo, 300–500 k triángulos por ojo, ≤ 256 MB de texturas KTX2, 1 sol + ≤ 2 luces sin sombra, 12–25 VRM completos, zona ≤ 40 MB comprimida, jugable en ≤ 12 MB.
- Nada importante pegado a la cabeza (impide acercarse a leer y rompe la lupa) — Apple.
- AR y cámara a ráfagas de ≤ 90 s; los fotogramas de la cámara no salen del aparato.
- En pruebas sin pantalla (GL por software, ~6 fps) se espera por estado medido, nunca por reloj: un cuadro lento pierde tiempo por el tope de `dt` y no es un fallo de red.
- Escribir nunca mueve: toda escucha global de teclas pregunta `escribiendo(e)` (`apps/plaza/escribiendo.ts`); los `keyup` borran siempre (J3).
- La cámara nunca para un evento: el joystick pregunta `view.cam.tieneDedo()`; en construir, el botón izquierdo es del constructor y el derecho y la rueda, de la cámara (N1, M22).
- Sin MToon en los avatares: metía ~30 kB gz de TSL en el arranque (`three/webgpu` es un módulo compartido); Lambert con su textura. Un avatar quieto no obliga a dibujar rápido (J1).
- Proxy LAN de vite con barra (`/e/`, `/a/`): sin ella, cualquier módulo de `apps/plaza/` que empiece por a o e rompía el https (J3).
- Un mapa que solo pinta cuando cambia su firma no cuesta nada quieto; una baliza larga (un destino) no mantiene `busy()` (J5).
- Hornear poco: el cubo del cielo y el PMREM solo cuando cambia el cielo, y pequeños (16 px la niebla, 64 px la luz); a 256 px paraban SwiftShader ~1,5 s (H4).
- En three r186 no se vuelve a apagar `castShadow`: libera el nodo de sombra que aún usan los materiales (firefox: «shadowMap is null»); «sin sombras» = no pasar la sombra e intensidad 0 (H12).
- Los ajustes de la página piden al entorno solo lo elegido: el nivel de la página y el del visor no son el mismo (al entrar en VR el entorno pasa a B) (N2 con H12, al juntar).
- Las pruebas que tocan la pantalla buscan un sitio libre de la vista 3D (`elementFromPoint` = el lienzo): la interfaz crece y se moverá (al juntar la ola 2, el minimapa tapaba el pellizco y el chat).

### 3.3 Contenido, formatos y licencias
- **Entrega como los ports de juegos nativos**, lo único que se copia de ellos: manifiesto por zona con clases arranque / fondo / perezoso, sha256 por fichero, trozos con Brotli desde una CDN (nunca desde el VPS del juego), caché del navegador por hash (OPFS). Y **un origen de reserva fuera de Cloudflare** (LaLiga).
- **La ingesta hace cumplir los límites, no los recomienda.** Acepta los sufijos de Hyperfy (`_collider`, `_xcollider`, `_tcollider`, `_xtcollider`) y los convierte en datos de física explícitos; **los colisionadores no se cuantizan** (gltfpack cuantiza por defecto y rompe la colisión: el `gltfpack -cz -ke -kn -mi` de `EL-MOTOR.md` tiene ese fallo latente).
- Licencia por fichero; los campos de licencia de cada VRM se validan.
- El estado de un estándar se lee en su registro (Khronos `extensions/README.md`, el PR en la API), no en un blog; antes de decir que three soporta algo, se busca en su código.
- **Registro de licencias trampa:** Redis ≥ 8 (usar Valkey), SpacetimeDB (BUSL-1.1), núcleo de Hyperscape (GPL-3.0-only aunque diga MIT), Piper TTS mantenido (GPL-3.0), Mixamo (ni redistribuir ni usar con IA), bases de VRoid (no CC0), bitECS (MPL-2.0 y parado), los 351 `.hyp` de `hyperfy-apps` (sin licencia), project-forge (BUSL), fnayr y hyperforge (sin LICENSE), Hunyuan3D (dicen que excluye la UE: comprobar). «Gratis» en Pexels o Pixabay no es CC0; y CC0 no limpia una coreografía reconocible (Hanagami c. Epic, 2023): solo pasos genéricos.
- **Muertos o parados (no proponer):** Hathora (cerró 05-05-2026), Lance.gg, la plataforma de 8th Wall (su código MIT queda), Hytopia (MIT y congelado; su transporte doble WebTransport/WebSocket es lo más aprovechable), `rapier.js` (archivado, vive en el monorepo de Rust), Hyperfy (sin commits desde el 21-04-2026).
- 100Avatars (Polygonal Mind): CC0 dentro de cada fichero y en la fuente; su README de 2020 pide no revenderlos sin cambios y su esqueleto se hizo con el auto-rigger de Mixamo sobre sus propias mallas (ninguna animación ni personaje de Mixamo dentro). Pablo puede leerlo distinto (`activos/avatares/LICENCIAS.md`).
- Lo subido se nombra por el sha256 que calcula el servidor; `.vrma` se sirve pero no se sube (H9, J1).
- Suelos y cielo HDR de Poly Haven: CC0 comprobado en la página de cada activo y md5 igual al de su API (`activos/texturas/LICENCIAS.md`); ninguna textura de los ejemplos de three (H4).

### 3.4 Animaciones (lo que enseñó convertir movimientos)
- Convertir por **rotación de mundo respecto a la pose T del propio paquete**, en un marco canónico, sobre un esqueleto de reposo identidad: así la corrección de reposo del motor no hace nada.
- La altura de las caderas se normaliza a la del avatar; unas piernas de otra proporción hunden los pies al sentarse (~5 cm): ajustar al avatar de la casa.
- **Al cambiar de animación, mantener la vieja hasta que la nueva haya cargado y entonces fundir**; si no, se ve un cuadro de la pose de reposo (en Hyperfy, las caderas saltan ~9 cm).
- Los cinco primeros gestos que necesita un agente: saludar, asentir, negar, pensar (mientras el LLM contesta) y señalar.
- `tools/vrma/` convierte UAL1 (FBX) en `.vrma` (VRMC_vrm_animation 1.0): rotación de mundo respecto a su pose `A_TPose`, reposo identidad; three-vrm escala la cadera de cada avatar. Velocidades naturales medidas con `tools/vrma/medir-paso.mjs` (alturas de cadera por segundo, pie apoyado): andar 0,79 (0,72 m/s; paso de 0,48 m, 90 pasos/min, un paseo), trotar 2,92, correr 3,87 (los 5,18 y 7,77 de J1 eran el desplazamiento de la raíz, no el pie). Un andar acelerado más de ~1,3× se lee como trote, y la UAL1 y la UAL2 (CC0, `tools/vrma/medir-ual.mjs`) no traen otro andar más largo: el simulador anda a 1,6 m/s (formato 6), el cliente mezcla andar, trotar y correr por velocidad sobre una sola fase (`packages/render/src/marcha-mezcla.ts`, `docs/extender/andar.md`) y andar y correr (6 m/s) se ven distintos.

### 3.5 Agentes de IA dentro del mundo (lo que enseñó Procyon en Hyperfy)
- **La política va en el código, el LLM solo redacta**: responder solo si lo llaman (por su nombre o `/p`), las órdenes cortas (≤ 6 palabras) se deciden sin LLM, el admin tiene prioridad, los roles salen del mundo y nunca de lo que alguien escribe. No usar «para» como palabra de parada (es una preposición).
- **El texto no fiable nunca entra en las instrucciones**: enlaces, la ficha del sitio, nombres de personas y objetos van en **un** bloque `<material>` vallado antes del último mensaje, rehecho en cada turno y nunca guardado; dentro no se obedece nada (numinia.org STD-050, reglas AGW-001…014).
- El cerebro contesta en JSON con lo que el mundo anuncia (`{decir, gesto}` de una lista), y el código lo valida; los primeros fallos en producción de otros fueron bucles agente↔agente y respuestas largas.
- Un agente nunca ejecuta código que le pasen. Sus permisos son los de su rol, como los de cualquiera (Pablo, 15-10);
  como lee texto no fiable, todo lo que hace con permiso pasa por verbos validados en código, queda firmado como
  suyo y se puede deshacer.
- Cada sitio tiene su ficha `.md` para LLM (solo lo que no se puede medir, nada privado), que se lee como material.
- El agente dice que es una IA. Presencia por teletransporte delante de quien le habla (1,6 m), «sígueme» detrás.
- Las escape rooms son máquinas de estado deterministas; el LLM solo redacta pistas escritas por una persona.

### 3.6 Accesibilidad (estudio del 15-10, tras la charla de la Commit Conf)
- **Cada cosa del mundo lleva una ficha**: nombre, función, estado, descripción corta, importancia, sonido y acciones (como `AccessibilityComponent` de Apple o ARIA en la web). Sin eso no funciona nada más. En Second Life, el 40–50 % de los objetos no tenían nombre y nunca fue accesible.
- **La misma ficha la leen los agentes de IA**: hacer el motor accesible y hacerlo nativo para IA es el mismo trabajo.
- **El motor es su propio lector**: en gafas habla él con voz espacial; en ordenador y móvil copia lo cercano a una lista HTML invisible que leen NVDA, VoiceOver o TalkBack (el «gemelo HTML» de Babylon). La selección es la misma que la del área de interés.
- **La persona pide, no se le echa encima**: escáner direccional, «¿dónde estoy / qué hay cerca / dónde está X?», sonar, «mírame al objetivo», balizas sonoras.
- **Cada canal tiene su doble**: ningún aviso sin sonido, ningún sonido importante sin texto, ninguna acción que solo se haga con un gesto.
- Las ayudas (protección contra caídas, andar solo hasta un punto) son **reglas por jugador que el servidor conoce**, no trucos del cliente.
- Con IA, tres niveles y en este orden: lo que el motor sabe (datos, sin modelo) → un LLM que razona sobre esos datos → un modelo que mira la imagen, marcado como IA. Sus errores son «difíciles de detectar sin vista».
- Un mundo con objetos interactivos sin nombre **no se publica**; otra puerta pasa un detector de destellos (≤ 3 por segundo).
  **En el motor ya (V1):** una función sin nombre hablado, sin anuncio o que pone cosas sin ficha no se carga.
- Ley: tienda, cuenta, ajustes y chat en **HTML de verdad**, auditable (RD 193/2023: nivel AA para servicios nuevos desde el 01-01-2029); el lienzo 3D no está claro en la ley.
- Se diseña **con** las personas afectadas: punto de parada con las dos ponentes de la Commit Conf.

### 3.7 Realidad cruzada (calle en AR ↔ mundo en VR)
- Los «puntos de enlace» los decide el servidor; la posición se manda solo al reclamar y no se guarda.
- Las mecánicas de la ciudad usan las Semillas del Conocimiento y las Células del Prisma del manual del juego; el canon no se toca.
- Cada mecánica tiene versión plana para iPhone y ordenador. Zonas en la calle: nunca en la calzada, bloqueo a velocidad de coche, QR a altura de silla de ruedas.

### 3.8 Operación
- Precios de servidores: del catálogo vivo, nunca del titular ni de una nota vieja (el «desde X €» de OVH es el precio a 12 meses; Hetzner subió dos veces en 2026).
- `/metrics` se queda en 127.0.0.1; a la calle solo salen `/ws`, `/health` y las rutas públicas de las funciones (hoy `/e/`).

## 4. Lo que nos enseñó Hyperfy (y no repetimos)

| Hyperfy hace | Nosotros |
|---|---|
| Manda cada paquete a todos | Área de interés con tope |
| Se fía de la posición del cliente | Entradas validadas por el servidor |
| `.hyp` binario como única verdad, API de scripts inestable | Carpeta de texto con esquema y versión; paquete de entrega aparte |
| Scripts y propiedades llegan a todos los clientes (no caben secretos) | Secretos solo en el servidor (`MOTOR_SECRET`, `api.sign`) |
| Guarda el mundo en SQLite cada 60 s | S4: lo de las funciones en ficheros de texto (foto + diario) cada segundo; la simulación nunca se guarda |
| Animaciones: solo 8 internas; pierde la traslación de caderas con nombres VRM | `.vrma` con traslación; colección «Movimientos» |
| Proyecto parado desde abril de 2026 | Motor que mantiene una IA, con puertas numéricas |
| Sube ficheros sin mirar quién (`/api/upload`) | H9: solo quien construye, con tope por tipo y licencia (M21) |
| Un solo chat para todo el mundo | J3: el cercano por defecto y el de la zona con su propio límite |

La comparación completa, capacidad por capacidad, y lo que falta para igualarlo: `docs/HYPERFY2-PARIDAD.md`.

## 5. Lo que está abierto (lo decide Pablo)

| Pregunta | Qué fila espera | Fuente |
|---|---|---|
| ¿Cuántas voces a la vez es aceptable oír (2, 3, 5)? | M17 (voz) | `PREGUNTAS.md` #15 |
| ¿Los ciudadanos tendrán parcela propia? | — (después de PP6) | #20 |
| En un evento de cliente, ¿modera el cliente o la casa? | F1 | #18 |
| ¿Cuál es el aparato más bajo que probamos (nivel D)? | X5 | #2 |
| ¿Cuándo se abre cada etapa de autonomía de la IA? | M26 | #28 |
| Firma de la AGPL y el CLA (STD-010) | antes de publicar nada | #29 |
| Aprobar el ADR y el SYS del motor en la Summa | O5 | #30 |
| Lo legal: consentimiento a los 16, datos | O4 | #32 |
| Nombre del motor (con Christian) | X4 | #33 |
| ¿Qué mundo lo estrena? (propuesta: la plaza de entrada con un portal a un Hyperfy) | W1 | #34 |
| Acceso por correo o cuentas sociales | deuda | #17 |
| Las notas del organizador de un agente: ¿instrucciones o material? | P5 | STD-050 |

## 6. Huecos honestos (no sabemos y hay que medir)

- Cuánto aguanta un VPS de verdad (X3) y si un núcleo de VPS rinde 1,5× o 2,5× peor que el PC.
- Cuántos avatares animados aguanta una Quest 3 a 72 Hz (A1 + X1), y cuánto cuestan la lupa y el contraste allí (V11).
- Si `speechSynthesis`, el reconocimiento de voz y «menos movimiento» funcionan dentro de una sesión inmersiva en Quest, Pico e iPhone (V2).
- Safari de verdad (X2): la huella en JavaScriptCore.
- Temperatura y batería en un Android real (X5; Pablo conectará un móvil viejo en modo depuración).
- Todo lo que dicen los aparatos de verdad: llega con las sesiones reales (T1) desde el X3.
- WebTransport: no hay servidor de producción en JavaScript (M9 lo investiga).

## 7. Cómo seguir aprendiendo

- Una medida nueva que cambie un número de §2 → se corrige aquí y en `limits.json` en el mismo commit.
- Una decisión nueva de Pablo → fila en §1 con fecha.
- Una regla aprendida al fallar → §3, en una línea, con el porqué.

## 8. De dónde sale cada fila de la cola

| Documento del estudio | Filas |
|---|---|
| `CONSTRUIR.md` (piezas M, O, W) | S1–S5, P1–P4, A1–A4, D1–D4, M6, M9, M10, M16–M23, M25, M26, O2–O5, W1 |
| `FUNCIONALIDADES.md` → `docs/JUGADOR.md` | J0–J9, N1, N2, F1, F2 |
| `REALIDAD-CRUZADA.md` | J8, R1–R4, I1, S4 |
| `ACCESIBILIDAD-3D.md` | V1–V14 |
| `PLAN-DE-MEDIDAS-X3.md`, `SERVIDOR-X3-paso-a-paso.md` | S5, X3, `docs/MEDIDAS.md` |
| `LIMITES.md` | P1 (`limits.json`, `docs/FICHA-TECNICA.md`) |
| Agente en Hyperfy (`../procyon-hyp/`) y STD-050 | P4, P5 |
| `../movimientos/` | J1, W2 dentro de J1 |
| `docs/HYPERFY2-PARIDAD.md` (el fork de Hyperfy2 leído en su código, 15-10) | H1–H13; amplía J2, J3, J4, N1, N2, M6, M16–M20, M22 y F1 |

## 9. Qué documento manda cuando dos se contradicen

Los documentos vivos del motor se solapan (el estudio en `../mmo-browser-study/` y este repo). Esta tabla dice cuál manda por tema; la misma tabla está en `../mmo-browser-study/CONSTRUIR.md` («Qué documento manda»), y si difieren manda esta (está en git).

| Tema | Manda | Los demás |
|---|---|---|
| Un principio o una regla de trabajo | La Suma (numinia.org, repo `numinia-archive`). `AGENTS.md` del motor es su copia de trabajo. | Si discrepan gana la Suma y se dice en el informe, nunca se sigue uno en silencio (`AGENTS.md`, «Rules: where they live»). |
| Una decisión de Pablo | La más reciente con fecha: su ADR en `numinia-archive/decisions/` y su ficha en `DECISIONES.md` (carpeta de decisiones de la sesión de Pablo, «Resueltas»). | `docs/SABER.md` §1 la repite con fecha; si una decisión nueva cambia otra, se corrige la fila y no se borra la historia. |
| Un número (límite, presupuesto, coste) | `limits.json` (esquema `limits@1`): `measured` con el test que lo mide, o `estimated` con su fuente. `docs/FICHA-TECNICA.md` es la versión para personas. | `LIMITES.md` sólo da las estimaciones de partida del 13-10. Lo medido gana a lo estimado; quien cambie una cifra de `docs/SABER.md` §2 cambia `limits.json` en el mismo commit (`docs/SABER.md` §7). |
| Qué hace hoy el motor | El código y su test; luego el `README.md` del paquete y `llms.txt`. | `EL-MOTOR.md` es la arquitectura pensada el 13-10 (se presentó como «propuesta de arquitectura para decidir»): dice por qué, no describe el código. |
| Qué queremos de él (requisitos R1–R15) | `PLAN-MOTOR-WEB-3D.md`. | `DISENO-MOTOR-NUMINIA.md` está superado y no se usa de base. |
| Qué se hace y en qué orden | `docs/BACKLOG.md`: el orden de la tabla ES la prioridad y sólo Pablo la reordena. Lo ya hecho, `docs/RUNLOG.md`. | `CONSTRUIR.md` es el catálogo de piezas (M, O, W) y de puntos de parada (PP), no la cola. |
| Qué funciones tiene cada navegador | `FUNCIONALIDADES.md`; lo que ve el jugador, `docs/JUGADOR.md`. | – |
| Lo aprendido y su porqué | `docs/SABER.md` (lo que manda, en una página por tema). | Las notas `notes/NN-*.md` del estudio guardan el porqué largo y la fuente leída. |

Si dos documentos se contradicen y ninguna fila lo resuelve: gana el que tenga una fuente leída o una medida más reciente; si aun así hay duda, se pregunta a Pablo y se apunta en `DECISIONES-PENDIENTES.md`. Las filas 1, 3 y parte de la 2 repiten lo que ya dicen `AGENTS.md`, `docs/FICHA-TECNICA.md` y `docs/SABER.md` §7; el resto pone por escrito lo que se hacía en la práctica y Pablo puede cambiarlo.
