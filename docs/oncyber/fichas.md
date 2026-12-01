# Fichas de adopción (filas K de `docs/BACKLOG.md`)

Cada ficha junta lo que propuso cada estudio para esa fila: qué es, de dónde sale en Oncyber (<https://github.com/oncyberio/oncyber/tree/29e21ede0702b7bfc5f9c661fbe38ad371cc27f4>), por qué es mejor, dónde va en nuestro motor, coste, riesgo y cuándo está hecho; «Verificación» es lo que corrigió la revisión adversaria. Lo de `multiplayer/` de Oncyber (`UNLICENSED`) es idea, no código para copiar. Resumen: [`README.md`](README.md).

### K1 — Una fase por conexión para los snapshots, para aplanar el p99 del tick
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A2-01** (A2-red). **Qué:** Repartir el envío de snapshots entre ticks: cada persona recibe el suyo con una fase distinta (entidad + tick) en vez de todas en el mismo tick par. Misma frecuencia (10 Hz) para cada persona y mismo cable
  **De Oncyber:** multiplayer/src/world/gateway.ts:163 (phase por conexión) y :709-710 y :765 / docs/lobby-world-v2.md:31 y :318-326 (tick p95 del worker más cargado de 38,35 a 19,74 ms con la misma carga útil: 53,45 a 53,40 MB/s; ellos avisan de que no es «un 49 % más de jugadores»: :326-327)
  **Por qué es mejor:** Hoy todos los snapshots salen en el mismo tick (packages/instance/src/index.ts:580-590) y por eso «manda el p99: el tick con snapshot» (docs/MEDIDAS.md:25): un tick caro seguido de uno barato. Repartir aplana el p99, que es lo que fija cuánta gente cabe por hilo
  **Aquí:** packages/instance/src/index.ts:580-590 (capa instance de tools/layers.json): cambiar tick % snapshotEvery === 0 por (tick + entidad) % snapshotEvery === 0 dentro del bucle y hacer buildGrid y cuantizar cada tick / ajustar SNAP_EVERY_TICKS de packages/server/src/bots.ts:22 y los tests que cuentan en qué tick llega un snapshot / sin cambio de cable
  **Coste:** Medio día de código más una pasada del banco (packages/server/src/bench.ts) antes y después · **Riesgo:** buildGrid y cuantizar cada tick cuestan más que cada dos (no medido) / con snapshotEvery 2 solo hay dos fases / tests que suponen ticks pares
  **Hecho cuando:** Banco bench@2 a 1000 con steal ≤ 2 %: el p99 de todas las rondas baja y el p50 sube / bytes por cliente iguales dentro de ±1 % / ninguna corrección nueva en los tests de predicción

### K2 — Contrapresión en el servidor: no mandar a un socket atascado y cerrar con motivo al que no drena
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A2-02** (A2-red). **Qué:** Contrapresión en el servidor: no mandar un snapshot a quien tiene el socket atascado y cerrar con código y motivo al que no drena
  **De Oncyber:** multiplayer/src/world/gateway.ts:701-708 (cierra con 4008 «Slow connection» si hay más de 16 KiB parados más de 5 s o más de 128 KiB) y :187-194 / multiplayer/src/transport/webtransport.ts:43 y :46 (cola de 16 datagramas / edad máxima 150 ms)
  **Por qué es mejor:** No encontré ninguna comprobación de bufferedAmount en nuestro servidor (búsqueda en packages/, apps/ y features/: solo aparece en el cliente, packages/net/src/index.ts:601). Un móvil con mala red puede acumular mensajes en la memoria del servidor. Como en nuestro cable «solo vale el último snapshot» (packages/net/src/index.ts:593-606), saltarse los viejos no pierde nada
  **Aquí:** packages/server/src/server.ts (capa server) donde el socket se envuelve como Transport.send(bytes, fiable) para Instance: si no es fiable y ws.bufferedAmount pasa de un umbral, no enviar y contarlo / si pasa de un umbral duro varios segundos, cerrar con un código nuevo junto a los de packages/server/src/server.ts:113 / contador nuevo en /metrics
  **Coste:** Medio día a un día · **Riesgo:** Un umbral mal puesto corta a quien está en un wifi lento: primero medirlo con un cliente de prueba que no lee
  **Hecho cuando:** Test con un socket que no drena: la memoria del servidor queda acotada y se cierra con el motivo / el enjambre normal (tools/swarm.sh 1000 30) sigue con 0 caídas

### K3 — Medir cuánto está quieta la plaza (cuadros dibujados y saltados en el informe de sesión) y averiguar por qué un móvil quieto dibuja 30 cuadros/s y no 12
Estado en la cola: pendiente · desatendible: sí · tamaño S.
**Qué:** Medido en vivo (B1b, móvil emulado 390×844, 10 s quieto): 60 rAF/s y 30 cuadros dibujados/s, cuando el diseño dice 12 en reposo (`packages/render/src/power.ts:87`). Deciden si se dibuja `apps/plaza/main.ts:927-930` (`active`, `shouldDraw`) y `busy()` en `packages/render/src/index.ts:1871`. Primero el informe de sesión cuenta cuadros dibujados y saltados; con eso, encontrar qué mantiene despierto el dibujo (sin comprobar: una animación continua del mundo de pruebas) y arreglarlo, o escribir por qué tiene que ser así. Hecho cuando, además: un móvil quieto 10 s en la plaza dibuja como mucho 12 cuadros/s, con un e2e que lo mide.
- **A3-render-03** (A3-render). **Qué:** Medir cuánto está quieta nuestra plaza real (dibujados y saltados en el informe de sesión)
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/utils/renderDemand.js:1-29 / docs/benchmarks/render-on-demand.md:129-132 (ellos admiten que no saben cuántas veces están quietas las salas reales)
  **Por qué es mejor:** Antes de copiar el render bajo demanda hay que saber cuánto ahorraría. Nosotros ya contamos dibujados y saltados (packages/render/src/power.ts:67,108-110,179) pero no los vi en el informe de sesión (apps/plaza/main.ts:855-858).
  **Aquí:** Añadir los contadores draws y skipped de view.power.stats (packages/render/src/power.ts:179) al informe de sesión de apps/plaza/main.ts:855-861 (composición según tools/layers.json) y documentarlo en docs/MEDIDAS.md:159-196.
  **Coste:** Medio día. · **Riesgo:** Bajo; revisar que el informe siga cabiendo en el tope de mensajes (test/mensajes-tope.test.ts, no leído).
  **Hecho cuando:** Tras 14 días de sesiones reales (docs/MEDIDAS.md:159-196), un número por tipo de aparato: proporción de cuadros saltados. Decide si merece A3-render-04.

### K4 — `/llms.txt` en cada mundo con sus puertas para máquinas, y un test de contrato que las recorre
Estado en la cola: pendiente · desatendible: sí · tamaño M.
**Qué:** Cada mundo sirve `/llms.txt`: un índice corto en texto con sus puertas para máquinas (`/leeme-ia`, `/status`, `/manifiesto.json`, `/funciones`, `/agentes`) y cómo conectar el puente, sacado de la misma lista que hoy solo enseña el 404; un único test recorre esa lista y comprueba estado y tipo de contenido de cada puerta.
- **B2-ia-01** (B2-ia). **Qué:** Servir /llms.txt desde cada mundo: un índice corto en texto que dice a una máquina qué puertas tiene ese mundo (/leeme-ia / /status / /manifiesto.json / /funciones / /agentes) y cómo conectar el puente MCP
  **De Oncyber:** frontend/next.config.js:392-403 reescrituras de /llms.txt y /llms-full.txt / frontend/features/docs/content.ts:118-186 texto generado / frontend/pages/api/docs/llms.ts:23-42 caché
  **Por qué es mejor:** Hoy una IA que llega a un mundo nuestro tiene que saber de antemano que existe /leeme-ia: la lista de rutas solo sale en el mensaje del 404 (packages/server/src/server.ts:446). Un índice en una URL conocida es el primer sitio donde miran las máquinas (medido: oncyber.io/llms.txt 3637 B)
  **Aquí:** packages/server/src/llms-mundo.ts nuevo (capa server de tools/layers.json) que arma el texto desde las rutas y desde leeme-ia.ts / ruta nueva en packages/server/src/server.ts junto a :409-414 y añadida a la lista del 404 en :446 / prueba test/llms-mundo.test.ts al estilo de test/leeme-ia.test.ts / pieza reutilizable por cualquier mundo (R-1) y sin claves
  **Coste:** medio día · **Riesgo:** bajo: solo lista rutas ya públicas; no listar /metrics ni nada con datos de personas
  **Hecho cuando:** GET /llms.txt responde 200 text/plain de 4 KiB o menos y una prueba falla si la lista de rutas del 404 y la del índice difieren
  **Verificación:** duplicada de A4-datos-06 (Misma idea que la adopción del lote A; hacerla una sola vez. No se descarta ninguna de las dos. Además /leeme-ia por mundo ya existe y /status ya dice leemeIA)
- **A4-datos-06** (A4-datos). **Qué:** Ficha del mundo legible por IA servida por el propio mundo en una URL conocida (`/llms.txt`)
  **De Oncyber:** `docs/seo.md:35,36` (sitemap y `/llms.txt` para asistentes de IA) / `frontend/pages/api/docs/raw.ts` (documentos en bruto)
  **Por qué es mejor:** Hoy `llms.txt` es del repositorio (`llms.txt:7`) y la nota `aventura/LEEME-IA.md` solo la entrega el puente MCP (`docs/extender/leeme-ia.md`): un mundo en marcha no se presenta a una IA que no tenga el puente (búsqueda de `llms` en `packages/server/src` y `apps/plaza` sin resultados). Principio 1: nativo para IA.
  **Aquí:** `packages/server/src/pagina.ts` (capa server): ruta `GET /llms.txt` con la ficha (`aventura/ficha.json`), los verbos y el enlace al puente; el texto de personas y cosas dentro de un bloque `<material>` (regla 2 de AGENTS.md) / R-1: pieza activable
  **Coste:** M: 1 a 3 días · **Riesgo:** Filtrar texto no fiable o datos de personas: hay que decidir qué es público. No comprobé qué ficha pública existe ya.
  **Hecho cuando:** Prueba: la respuesta contiene la ficha y ningún nombre de persona; tipo de contenido `text/plain`
- **B2-ia-03** (B2-ia). **Qué:** Un único test de contrato de la puerta HTTP para máquinas: recorre la lista de rutas del 404 y comprueba estado y tipo de contenido de cada una
  **De Oncyber:** docs/seo.md:36-37 tabla de los ficheros que ve una máquina / docs/seo.md:110-130 comprobación automática pnpm check:seo
  **Por qué es mejor:** Ellos tienen una tabla de lo que ve una máquina y un comando que la comprueba; nuestras rutas (packages/server/src/server.ts:446) se prueban una a una en ficheros distintos (por ejemplo test/agentes-http.test.ts) y no comprobé que alguno cubra la lista entera: nadie nota si una ruta desaparece o cambia de tipo
  **Aquí:** test/puerta-maquinas.test.ts nuevo (capa server) que arranca el servidor en memoria como test/agentes-http.test.ts y recorre las rutas de packages/server/src/server.ts:446 / la tabla de rutas vive en docs/extender/leeme-ia.md
  **Coste:** medio día · **Riesgo:** bajo: las rutas con pase (/agentes y /funciones) se prueban cerradas
  **Hecho cuando:** el test falla si se añade o quita una ruta sin tocar la tabla

### K5 — Guardia anti-SSRF para las salidas de red del servidor (IP prohibidas en cada salto, topes de tamaño y tiempo)
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A1-01** (A1-arquitectura). **Qué:** Guardia de salida de red (anti-SSRF): lista de rangos IP prohibidos, comprobación en cada salto y tope de tamaño, tiempo y redirecciones para todo `fetch` del servidor
  **De Oncyber:** `frontend/utils/net/publicFetch.ts:8-27` (lista `net.BlockList`, incluye metadatos de la nube `:15`), `:67` (25 MB / 15 s / 5 redirecciones), `:87` (`lookup` propio al conectar); prueba de seguridad en CI `.github/workflows/security-regression.yml:29`
  **Por qué es mejor:** Cierra el caso «dominio permitido que resuelve a una IP privada»; la nuestra solo mira el nombre (`features/web/feature.ts:149-163`) y la sonda solo corta redirecciones (`features/web/server.ts:28`)
  **Aquí:** Función `salidaPublica` junto a `features/web/server.ts` (capa `features`, `tools/layers.json:17`, solo módulos de Node) con tests; si más piezas la necesitan, subirla al enchufe de `packages/feature` (capa `feature`, `layers.json:9`) y darla desde `packages/server` (capa `server`, `layers.json:15`)
  **Coste:** 0,5 día · **Riesgo:** Falsos bloqueos en redes internas o mundos en LAN: la lista `LOCAL` de `features/web/feature.ts:87` debe seguir permitida
  **Hecho cuando:** Test unitario con 127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, ::1 y fc00::/7 más un nombre que resuelve a IP privada: todos rechazados; `npm run gates` verde
  **Verificación:** otro: La guardia (BlockList y lookup propio) vive en packages/server, que sí puede importar node:*, y el feature la recibe como pieza del servidor; alcance real: el sondeo de features/web/server.ts:28, el único destino que sale de datos de un mundo. Sigue siendo S y desatendible. (Contradice nuestra regla de capas: tools/layers.mjs:45 da error a cualquier import que no sea relativo dentro de features/ («features import nothing outside the repo»), y el diseño propuesto exige módulos de Node en esa capa. Además el estudio dice «todo fetch del servidor» y a la vez «única salida HTTP: esa sonda»: hay otros fetch (sesiones-ver.ts:113, swarm.ts:63, packages/agent/src/mcp-mundo.ts:228,241) pero son herramientas de línea de órdenes o la URL del mundo al que se conecta quien opera; no comprobé si alguna ruta llega desde un visitante.)

### K6 — Cabeceras de seguridad por defecto en Caddy y en los estáticos (HSTS, nosniff, Referrer-Policy)
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A1-02** (A1-arquitectura). **Qué:** Cabeceras de seguridad por defecto (HSTS, nosniff, Referrer-Policy, Permissions-Policy) en la plantilla de Caddy y en las páginas estáticas del servidor
  **De Oncyber:** `frontend/next.config.js:263` (nosniff), `:267` (Referrer-Policy), `:273` (HSTS), `:285-286` (`frame-ancestors 'self'`)
  **Por qué es mejor:** Hoy solo hay `nosniff` en `packages/server/src/pagina.ts:119` y `x-frame-options: DENY` en `mundo-zip.ts:285`; la plantilla de Caddy solo pone caché (`deploy/instalar-motor.plantilla.sh:335-379`, `:379`)
  **Aquí:** Bloque `header` en `deploy/instalar-motor.plantilla.sh:335-379` y cabeceras en `packages/server/src/pagina.ts` (capa `server`, `layers.json:15`). `frame-ancestors` NO copiarlo tal cual: nuestro mundo se deja embeber (`test/embed-origen-ws.test.ts`), debe salir de la lista de orígenes
  **Coste:** 0,5 día · **Riesgo:** HSTS mal puesto en un dominio que luego se sirva sin https; `frame-ancestors 'self'` rompería el embebido
  **Hecho cuando:** Test que lee la plantilla y `pagina.ts` y comprueba las cabeceras / `deploy-check` verde / el test de embebido sigue verde

### K7 — Rechazar al subir un GLB con Draco, con un mensaje que diga qué hacer
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A4-datos-07** (A4-datos). **Qué:** Rechazar al subir un GLB con Draco, con un mensaje que diga qué hacer
  **De Oncyber:** `cloud-functions/functions/src/https/optimize_v2_ipfs/optimizeGLTF.ts:79` (sus GLB salen con Draco)
  **Por qué es mejor:** Nuestra página no lee Draco a propósito y falla con mensaje y el hueco vacío (`packages/render/src/gltf.ts:7-8`). Al subir no hay comprobación de Draco ni en `subidas.ts` ni en `ficheros.ts` (búsqueda sin resultados), y `optimizar.ts:12,302` lo deja tal cual. El error llega tarde y un GLB sacado de Oncyber no se vería.
  **Aquí:** `packages/net/src/ficheros.ts` (capa net): `comprobarFichero` lee `extensionsUsed` del JSON del GLB y devuelve un error con «reexporta con meshopt o sin compresión» / `packages/server/src/subidas.ts:6-7` ya responde 422 por hash: mismo camino
  **Coste:** S: menos de un día · **Riesgo:** Bajo. Hay que leer el trozo JSON de la cabecera del GLB (ya se lee entero: `subidas.ts:7`).
  **Hecho cuando:** Prueba con un GLB mínimo que declare `KHR_draco_mesh_compression`: 422 con el texto; un GLB sin Draco sigue entrando

### K8 — Página de «no encontrado» para personas, con salida a la entrada y sin quitar el JSON de los agentes
Estado en la cola: pendiente · desatendible: sí · tamaño S.
**Qué:** Una ruta que no existe responde 404 también a una persona: si pide `text/html`, una página corta con el nombre del mundo y un enlace a la entrada; un agente sigue recibiendo el JSON con la lista de puertas (`packages/server/src/server.ts:446`). Medido en vivo (B1b-02): el servidor del motor ya da 404, pero en JSON; el de desarrollo (vite) da 200 y carga el mundo. El aviso de «no llego al servidor» va en U1.
- **B1-01** (B1-ux). **Qué:** Página de «no encontrado» para personas, con salida a la puerta de entrada, sin quitar el JSON que leen los agentes
  **De Oncyber:** `frontend/features/landing-carousel/NotFoundPage.tsx:5-19` (la 404 es la propia portada con título «Could not find “…” · oncyber» y `noindex`); `frontend/features/landing-carousel/galleryFlow.test.tsx:379-392` (prueba: «Jump In» desde la 404 abre el recibidor); `frontend/pages/_error.js:1-16`
  **Por qué es mejor:** Hoy una ruta mala devuelve solo `{"error":"no existe GET /no-existe-b1","hay":[…]}` en texto crudo, sin diseño y sin botón de vuelta (`packages/server/src/server.ts:446`; (captura del estudio). Es perfecto para un agente e ilegible para una persona
  **Aquí:** En `packages/server/src/server.ts:446` (capa `server`, `tools/layers.json:15`): si la petición acepta `text/html` y no es una ruta de API, devolver una página mínima en la lengua del navegador con el nombre del mundo, una frase y un botón «Entrar» hacia `/`; si no acepta HTML, el JSON de hoy. Prueba nueva en `test/` junto a las del servidor
  **Coste:** Bajo: una función y su prueba, sin dependencias · **Riesgo:** Que un agente que sí manda `Accept: text/html` deje de ver el JSON: se mantiene la lista `hay` también en un `<script type="application/json">` de la página
  **Hecho cuando:** GET con `Accept: text/html` a una ruta inexistente → 404 con `<title>` y un enlace a `/`; GET sin `Accept` → el mismo JSON de hoy; `/health`, `/status` y `/ws` sin cambios

### K9 — Panel F1 «Teclas y ayuda» en el idioma de la persona
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B1-04** (B1-ux). **Qué:** Panel F1 «Teclas y ayuda» en el idioma de la persona (hoy mezcla español e inglés)
  **De Oncyber:** (reforzar en nosotros) Oncyber redactó su ayuda de teclado en inglés, japonés, coreano y chino (`docs/KEYBOARD-NAVIGATION.md:5`) y sus consejos viven en `frontend/locales/en/index.json:151-162`
  **Por qué es mejor:** Con la interfaz en español, el panel F1 tiene título «TECLAS Y AYUDA» y botón «Cerrar Esc» en español, pero las filas salen en inglés («WASD: walk · Shift: run · Space: jump · …», texto leído en el DOM de `#help`): la línea de ayuda de PC se escribe sin atarla al idioma (`apps/plaza/main.ts:321`; la de táctil sí, `:323`) y el panel F1 se arma con esa línea (`apps/plaza/menu-logica.ts:29`; (captura del estudio)
  **Aquí:** Atar la línea de ayuda de PC al idioma como ya se hace con la táctil (`ligar`, `apps/plaza/main.ts:321` frente a `:323`) y dar a cada acción de `ACCIONES` (`apps/plaza/teclas.ts:22`) su nombre en los dos idiomas con el `tx(en, es)` que ya usan `apps/plaza/menu-ajustes-ui.ts:105` y `apps/plaza/avisos.ts:75`; el panel F1 se rehace solo porque lee esa línea (`apps/plaza/menu-logica.ts:29`); todo en la raíz de composición `apps/plaza/` (`tools/layers.json:3`); prueba: ninguna acción sin su par
  **Coste:** Bajo: una frase por acción y una prueba · **Riesgo:** Tocar la tabla única de teclas (`docs/extender/teclas.md:7-13`): la prueba de teclas repetidas debe seguir verde
  **Hecho cuando:** Con el idioma en español, 0 palabras en inglés en el panel (captura) y la prueba de pares en verde

### K10 — Todo botón con nombre accesible (hoy 25 de 309 sin nombre)
Estado en la cola: pendiente · desatendible: sí · tamaño M.
- **B1-07** (B1-ux). **Qué:** Todo botón con nombre accesible: bajar de 25 sobre 309 botones sin nombre a 0 en el DOM del mundo cargado
  **De Oncyber:** (reforzar en nosotros) Oncyber cuenta 346 `aria-label` y 258 `role=` en su `frontend/` (grep bruto de esta sesión, sin pruebas de por medio; no comprobado en vivo)
  **Por qué es mejor:** En PC con el menú abierto, 25 de 309 botones no tienen nombre accesible, hay 0 `h1` y 24 `h2` (medido con el DOM en vivo; enlace de saltar al contenido: no comprobado; sin lector de pantalla)
  **Aquí:** Una prueba en `tools/e2e.mjs` (chromium y firefox, ~20 s, `AGENTS.md`) que recorra los botones y falle imprimiendo la lista de los que no tienen nombre; arreglarlos en `apps/plaza/*.ts`
  **Coste:** Bajo a medio, según cuántos sean del motor y cuántos de un mundo concreto · **Riesgo:** Que parte de los 25 los añada el mundo y no el motor: hay que separarlos antes de contar
  **Hecho cuando:** Botones sin nombre = 0 en la prueba; la lista de fallos impresa si no

### K11 — Elegir el lado del joystick (zurdos) en Controles
Estado en la cola: pendiente · desatendible: sí · tamaño M.
**Qué:** Un ajuste en «Controles» para poner el joystick a la derecha y la acción grande a la izquierda (zurdos); se guarda como el resto de ajustes y no cambia nada para quien no lo toca.
- **A3-render-08** (A3-render). **Qué:** Ajuste del lado del joystick (zurdos)
  **De Oncyber:** frontend/components/_3DExhibit-v2/ui/ControlPanel/Settings/index.tsx:186-201 (sección JOYSTICK) / frontend/components/_3DExhibit-v2/displyUI/DisplayScene.tsx:215-226 (joystick: left por defecto)
  **Por qué es mejor:** Accesibilidad barata: nuestro joystick está en el tercio izquierdo (apps/plaza/movil.ts:1-6) y no encontré ajuste para cambiarlo (búsqueda no exhaustiva en apps/ y packages/client/src/).
  **Aquí:** Un ajuste nuevo siguiendo la receta docs/extender/anadir-un-ajuste.md, leído por apps/plaza/movil.ts:149-153 (joystick fantasma) y apps/plaza/main.ts:627-648 (composición según tools/layers.json); guardado como los demás ajustes.
  **Coste:** Medio día. · **Riesgo:** Bajo; textos accesibles (regla 1 de AGENTS.md: cada verbo con camino sin gesto).
  **Hecho cuando:** Prueba en test/movil.test.ts: con el ajuste a la derecha, el joystick flota bajo el primer toque de la mitad derecha y la cámara gira con la izquierda; revisión con tools/auditoria-movil.mjs.
- **B1-06** (B1-ux). **Qué:** Lado del joystick a elegir (zurdos) en los ajustes de «Controles»
  **De Oncyber:** `frontend/components/_3DExhibit-v2/ui/Menu/M_Menu/Joystick.tsx:22` (`isPositionLeft={settings?.joystick == "left"}`) y `:27` (`position={settings?.joystick}`)
  **Por qué es mejor:** Buscando «zurdo» y «left-hand» en `apps/plaza` y `packages/client/src` no hay ajuste de lado (solo la caña de pesca en VR cambia de mano, `apps/plaza/pesca-vr.ts:72`); nuestro joystick flotante va abajo a la izquierda y «Saltar» a la derecha (captura del estudio)
  **Aquí:** Ajuste `controles.ladoJoystick` en la sección «Controles» de `apps/plaza/menu-ajustes-ui.ts`, aplicado en `apps/plaza/movil.ts` (espejo de joystick, «Saltar», «···» y «Chat»); coherente con D-027 (móvil para jugar)
  **Coste:** Medio: hay que decidir qué pasa con «Saltar» y el minimapa al espejar · **Riesgo:** Que la mano tape el mundo: solo se sabe con un móvil real
  **Hecho cuando:** Con el ajuste en «derecha», a 390×844 ningún botón se solapa (captura) y una persona zurda anda y salta sin cambiar de agarre (prueba con aparato real)
  **Verificación:** duplicada de A3-render-08 (Misma idea que la adopción del lote A; hacerla una sola vez. No se descarta ninguna de las dos. En Oncyber el ajuste existe)

### K12 — Errores de la GPU a la vista (máximo 20 distintos)
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A3-render-01** (A3-render). **Qué:** Escuchar los errores de la GPU y ponerlos a la vista (máximo 20 distintos)
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/renderer.js:206-231 (uncapturederror; máximo 20; marca data-renderer) / docs/webgpu-port.md:31 (más de 8 buffers de vértices en un pipeline deja el cuadro entero negro)
  **Por qué es mejor:** Un pipeline inválido de WebGPU anula todo el cuadro sin avisar; ellos lo registran y lo dejan a la vista. En nuestro motor no hay ninguna coincidencia de uncapturederror en packages/, apps/, tools/ ni test/.
  **Aquí:** Un módulo nuevo packages/render/src/gpu-errores.ts (capa render, que solo importa relieve según tools/layers.json:2-15) que escuche los errores del dispositivo WebGPU, guarde hasta 20 mensajes distintos y los exponga en window.__numinia (apps/plaza/main.ts:989, composición) y en el informe de sesión (apps/plaza/main.ts:855-861). No toca la simulación ni la huella.
  **Coste:** Medio día; sin dependencias nuevas. · **Riesgo:** Bajo: solo observa. Que el texto de los errores no salga del navegador sin filtrar.
  **Hecho cuando:** Prueba unitaria con un dispositivo falso que emite 25 errores distintos: se guardan 20 y el contador sigue subiendo. En el banco de Quest, un pipeline inválido forzado aparece en window.__numinia.

### K13 — `/status` dice la versión del cable
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A1-08** (A1-arquitectura). **Qué:** Que `/status` diga la versión del cable para que un cliente o una IA vea la incompatibilidad antes de conectar
  **De Oncyber:** `multiplayer/src/world/server.ts:418` (`/lobby/health` devuelve `lobbyProtocol: 2`); `multiplayer/protocol/lobby-v2.js:4`
  **Por qué es mejor:** Nuestro `/status` da `version`, `semver` y `commitHash` pero no el formato de cable (`packages/server/src/server.ts:394-395`), aunque cada mensaje lo lleva (`packages/net/src/index.ts:26,378`)
  **Aquí:** Añadir `cable: WIRE_FORMAT` al JSON de `/status` en `packages/server/src/server.ts` (capa `server` importa `net`, `layers.json:15`) y una línea en `llms.txt`/`docs/extender`; ojo: `AGENTS.md:73` habla de «format 3» y el código tiene `WIRE_FORMAT = 2`: aclarar si son números distintos
  **Coste:** 1 hora · **Riesgo:** Que algún cliente rechace un campo nuevo (es aditivo: `AGENTS.md`, sección Autonomy, permite campos nuevos)
  **Hecho cuando:** Test de `/status` que comprueba `cable === WIRE_FORMAT`; `npm run gates` verde

### K14 — Un solo lector de cuerpos JSON para las rutas HTTP, con tope y un formato de error
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A1-03** (A1-arquitectura). **Qué:** Una sola puerta para cuerpos JSON de las rutas HTTP: un lector con tope, un formato de error
  **De Oncyber:** `frontend/utils/rpc/server.ts:46` (puerta única), `:57-58` (solo POST), `:104` (validación), `:108-112` / `:141-147` / `:166-170` (errores tipados)
  **Por qué es mejor:** Nosotros repetimos el mismo lector de cuerpo en cuatro ficheros (`packages/server/src/agentes-http.ts:40-43`, `apps-http.ts:39-41`, `funciones-http.ts:45-48`, `habitantes-http.ts:46-49`): un arreglo de seguridad hay que hacerlo cuatro veces
  **Aquí:** Nuevo `packages/server/src/cuerpo-http.ts` (capa `server`, `layers.json:15`) con `leerJson(req, max)` que devuelve `Result` (`AGENTS.md:120`); mantener el formato de error actual `{error, texto}` (`agentes-http.ts:105`). Sin añadir Zod: no hace falta dependencia nueva
  **Coste:** 0,5 día · **Riesgo:** Cambiar sin querer el mensaje de error que ya leen las IAs
  **Hecho cuando:** Los tests existentes (`test/agentes-http.test.ts`, `test/apps.test.ts`) siguen verdes sin cambios; test nuevo del lector (tope, JSON roto, cuerpo vacío); desaparecen 4 copias

### K15 — Regla escrita de dónde sale cada mensaje, y error en línea con `role="alert"`
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B1-03** (B1-ux). **Qué:** Regla escrita de dónde sale cada mensaje (junto a lo que falló / diálogo solo si hay que decidir / aviso solo para lo hecho en segundo plano), con un error en línea con `role="alert"`
  **De Oncyber:** `docs/feedback.md:6-8` (la regla), `:24` (nunca `alert()`), `:48` (error en línea con `role="alert"`); ellos mismos admiten que la mayoría de pantallas aún no la cumple (`docs/feedback.md:103-104`)
  **Por qué es mejor:** En nuestro `docs/` no encontré una página con esa regla; sí hay una pila de avisos (`apps/plaza/avisos.ts:1`) y ninguna llamada a `alert(` en los `.ts` de `apps/plaza`, `packages` y `features` (grep de esta sesión), pero sí un `confirm(` del navegador por defecto (`apps/plaza/enlaces.ts:39`) y cada módulo decide por su cuenta dónde avisa
  **Aquí:** Página `docs/extender/feedback.md` (una línea en el índice de `docs/EXTENDER.md`; `llms.txt` no se toca) con las tres reglas y la API de `apps/plaza/avisos.ts`; una prueba que falla si aparece `alert(` en `apps/plaza/` y que avisa de cada `confirm(` (hoy uno: `apps/plaza/enlaces.ts:39`)
  **Coste:** Muy bajo: un documento y una prueba · **Riesgo:** Que la regla quede en papel, como les ha pasado a ellos (`docs/feedback.md:103-104`)
  **Hecho cuando:** Prueba de `alert(` en verde, el `confirm(` de `apps/plaza/enlaces.ts:39` sustituido por un diálogo propio y, en las dos revisiones de PR siguientes, ningún aviso nuevo fuera de `avisos.ts`

### K16 — Trabajo pesado troceado en tramos de unos 3 ms
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A3-render-07** (A3-render). **Qué:** Trabajo troceado en tramos de unos 3 ms para cargas pesadas
  **De Oncyber:** frontend/features/lobby/slicedWork.ts:11,13 (SLICE_MS = 3; generadores con yield: la construcción de fondo se queda por debajo del presupuesto del cuadro) / frontend/components/_3DExhibit-v2/three/utils/lobbyWorldDeparture.ts:497-500,556-559 (finishInSlices)
  **Por qué es mejor:** Evita cuadros largos durante cargas (preparar un mundo, un efecto de salida) y mantiene el móvil frío. Nosotros precompilamos por lotes (packages/render/src/precompilar.ts:20-24) pero con una espera máxima de 5 s.
  **Aquí:** Una utilidad pequeña en packages/render/src (capa render) para tareas con generadores, usada por packages/render/src/precompilar.ts y por los horneados (packages/render/src/hornear.ts); sin tocar sim ni huella.
  **Coste:** Un día. · **Riesgo:** Bajo.
  **Hecho cuando:** tools/medir-entrada.mjs: cuadros perdidos (más de 50 ms según docs/MEDIDAS.md:159-196) durante la carga, antes y después.

### K17 — Medir y publicar cuánto texto recibe un agente al mirar, en el peor caso
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B2-ia-02** (B2-ia). **Qué:** Medir y publicar cuánto texto recibe un agente en una llamada a mirar en el peor caso (limits.json y docs/FICHA-TECNICA.md)
  **De Oncyber:** hueco propio visto al compararlo con frontend/features/docs/content.ts:118-186: su llms-full.txt es un texto cerrado de 16517 B medido con curl y cualquiera puede presupuestar su lectura
  **Por qué es mejor:** Principio 3: un límite que nadie puede comprobar es una promesa; y un agente paga en contexto cada byte que lee. No hay número de cuánto devuelve mirar (packages/agent/src/mcp-mundo.ts:405-433) con 16 oídos (packages/agent/src/index.ts:16) y 40 m de alcance (packages/agent/src/obra.ts:12)
  **Aquí:** prueba nueva test/mirar-tamano.test.ts (capa agent) con un mundo en memoria al máximo de gente y cosas / una fila measured en limits.json con el formato de limits.json:172 / una línea en docs/FICHA-TECNICA.md
  **Coste:** medio día · **Riesgo:** bajo: si el número sale grande se abre una fila de recorte y no se cambia mirar sin decisión
  **Hecho cuando:** limits.json trae la clave con value y test y la prueba falla si mirar crece por encima del tope

### K18 — Cada límite medido dice lo que no prueba y el intento que falló
Estado en la cola: pendiente · desatendible: sí · tamaño S.
**Qué:** Cada límite medido de `limits.json` y `docs/FICHA-TECNICA.md` lleva una frase de lo que esa medida no demuestra y, si lo hubo, el intento que no salió («se probó N y falló a M»); donde no hay corrida se escribe «no demostrado».
- **A2-12** (A2-red). **Qué:** Campo «no prueba» en cada límite medido, con una frase de lo que esa medida no demuestra
  **De Oncyber:** docs/lobby-world-v2.md:225-226 (10.000 WebSocket no son 10.000 WebTransport) y :252-253 (capacidad no demostrada)
  **Por qué es mejor:** Es la versión práctica del principio 3: una fila medida puede leerse como más de lo que prueba (p. ej. voz con 8 oyentes simulados no prueba calidad ni móvil)
  **Aquí:** limits.json (esquema numinia-engine/limits@1) y docs/FICHA-TECNICA.md / la comprobación vive en tools/
  **Coste:** Medio día · **Riesgo:** Ninguno
  **Hecho cuando:** Un test que falla si una fila measured no trae no_prueba
- **B3-proceso-08** (B3-proceso). **Qué:** Publicar junto a cada límite también el intento que no salió («se probó N y falló a M») y escribir «no demostrado» donde no hay corrida
  **De Oncyber:** `docs/lobby-world-v2.md:250` (10000 clientes: fallido) y `docs/lobby-world-v2.md:252-253` («has not been demonstrated») y `docs/lobby-world-v2.md:339-341` (5000 clientes: 2653 conectados al final)
  **Por qué es mejor:** 90 de nuestros 223 límites siguen `estimated` (recuento propio de `limits.json`); no comprobé si alguno guarda su intento fallido (solo leí `docs/MEDIDAS.md:6-19` y `docs/MEDIDAS.md:343-347`). Un intento fallido acota el techo mejor que una estimación
  **Aquí:** `limits.json` (campo opcional `fallo` con la corrida) y `test/limits.test.ts:46-58` que exige que apunte a un fichero que existe, como ya hace con `measured`; texto en `docs/MEDIDAS.md`
  **Coste:** S · **Riesgo:** Ensuciar el esquema de `limits.json` y los lectores que lo leen (`docs/FICHA-TECNICA.md`)
  **Hecho cuando:** Todo límite `estimated` con un intento fallido conocido lo enlaza; `npm test` en verde

### K19 — Declarar lo que NO viaja en el zip del mundo
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **A4-datos-03** (A4-datos). **Qué:** Declarar en `mundo.json` y en la página de la copia lo que NO viaja en el zip (claves, sesiones, lo que se añada)
  **De Oncyber:** `docs/space-export.md:29-32,69` (lista honrada de lo excluido y de lo que puede romperse) / `frontend/features/studio/export/spaceExport.ts:11,26` (versión del export; rechaza las desconocidas)
  **Por qué es mejor:** Principio 3: un límite que nadie puede comprobar es una promesa. El manifiesto nuestro no tiene campo para lo excluido (`mundo-zip.ts:4` lista `esquema`, `motor`, `creado`, `ficheros`). No comprobé si la página de la copia (`mundo-zip.ts:426`) ya lo dice.
  **Aquí:** `packages/server/src/mundo-zip.ts:4,50,426` (capa server): campo opcional `excluye` al final del manifiesto (cambio aditivo) y una línea en la página de la copia / `docs/FICHA-TECNICA.md`
  **Coste:** S: menos de un día · **Riesgo:** Bajo. Hay que cuidar que la lista no contenga el valor de ninguna clave, solo su nombre.
  **Hecho cuando:** Prueba que compara `excluye` con `PARTES` y confirma que `claves.env` figura y no viaja

### K20 — Presupuesto de memoria de GPU por imagen y por mundo, medido al subir
Estado en la cola: pendiente · desatendible: sí · tamaño M.
- **A4-datos-04** (A4-datos). **Qué:** Presupuesto de memoria de GPU decodificada por imagen y por mundo, medido al subir y publicado
  **De Oncyber:** `docs/plans/template-compression.md:35,40` (tabla de memoria por tamaño de textura; 101 imágenes a 1024x1024 hasta unos 565 MB según el doc)
  **Por qué es mejor:** Nuestros límites de imagen son de bytes de fichero (`packages/net/src/ficheros.ts:18`: 4 MB), pero lo que calienta el móvil es el tamaño decodificado (ancho por alto por 4 bytes y mipmaps). Ya leemos ancho y alto de la cabecera (`ficheros.ts:144-170`: PNG por su cabecera IHDR y JPEG por su primer marco), así que el dato está al alcance. No comprobé que no exista ya un tope por zona.
  **Aquí:** `packages/net/src/ficheros.ts` (capa net): función pura `memoriaGpuBytes(medidas)` / `packages/server/src/subidas.ts` (capa server): la devuelve en la respuesta 201 y `optimizar-cola.ts:9` la anota en `informe.jsonl` / `limits.json`: límite `gpu_mb_imagen` marcado `estimated` (con su fuente) hasta medirlo en aparato (principio 3)
  **Coste:** M: 1 a 3 días con prueba y límites · **Riesgo:** La cifra es una estimación, no una medida: hay que marcarla `estimated`. Riesgo de rechazar imágenes legítimas si el tope se fija a ojo: empezar solo informando, sin rechazar.
  **Hecho cuando:** Prueba unitaria contra la fórmula; en aparato real, memoria de GPU de una escena con N imágenes frente a la estimación (no comprobado: sin aparato)

### K21 — Proxy de red mala con semilla para el enjambre
Estado en la cola: pendiente · desatendible: sí · tamaño M.
- **A2-06** (A2-red). **Qué:** Proxy de red mala con semilla (retardo / jitter / reordenado / paradas) para el enjambre
  **De Oncyber:** multiplayer/loadtest/quic-impairment.cjs:43-46 (50 ms / 20 ms de jitter / 2 % de pérdida / 10 % de reordenado / semilla 27 / solo loopback)
  **Por qué es mejor:** Nuestras pruebas son con red perfecta (tools/swarm.sh:1-31): no vemos cómo se comportan predicción e interpolación con red de móvil y no se puede repetir una mala racha
  **Aquí:** tools/ (no es paquete) con una opción en packages/server/src/swarm.ts (capa server): para WebSocket (TCP) la pérdida se simula reteniendo tramas en ráfagas porque TCP retransmite
  **Coste:** 1 o 2 días · **Riesgo:** Parecerse poco a una red móvil real
  **Hecho cuando:** Contador de correcciones del cliente (packages/client/src/index.ts:304) y hueco de snapshots p99 bajo el proxy / misma semilla = mismo resultado

### K22 — Que el README no pueda declarar otra versión que `package.json`
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B2-ia-06** (B2-ia). **Qué:** Que el README no pueda mentir: una comprobación de que no declara una versión distinta de package.json
  **De Oncyber:** docs/seo.md:110-130 comprobación automática de lo que se publica
  **Por qué es mejor:** README.md:9 dice versión 0.6.x y package.json:4 dice 0.108.0: el primer sitio al que va una IA contradice al segundo. Principio AI-native: lo que una máquina lee tiene que ser verdad
  **Aquí:** quitar el número de README.md:9 y dejar «ver package.json» o añadir un caso a test/describe.test.ts:6-10 que compare las dos versiones / sin capa (docs y test)
  **Coste:** 1 hora · **Riesgo:** ninguno
  **Hecho cuando:** la prueba falla si README y package.json discrepan

### K23 — Trinquete de ficheros grandes: más de 1000 líneas o de 60 kB
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B3-proceso-06** (B3-proceso). **Qué:** Una puerta que cuente los ficheros de código con más de 1000 líneas y no deje crecer la lista ni entrar otro (trinquete)
  **De Oncyber:** `frontend/features/studio/EditWorldMenu/context/WorldEditContext.tsx:1` (4007 líneas) y otros 49 ficheros de más de 1000 líneas en su `src` (recuento propio): lo que pasa sin una puerta así
  **Por qué es mejor:** Tenemos 4 ficheros de más de 1000 líneas (5477 líneas, recuento propio) y nada los vigila; ellos 50 (86408 líneas) y 13 de más de 2000. Un fichero de 4000 líneas no cabe entero en el contexto de un LLM (principio 1: `AGENTS.md:10-21`)
  **Aquí:** `tools/ficheros-grandes.mjs` nuevo (fuera de las capas) llamado desde `tools/gates.mjs` con el patrón `gate(...)` de `tools/gates.mjs:20-21` y lista inicial de los 4 (`packages/render/src/index.ts` 1929, `packages/feature/src/index.ts` 1297, `apps/plaza/constructor.ts` 1162, `apps/plaza/main.ts` 1089) + prueba en `test/`
  **Coste:** S · **Riesgo:** Partir ficheros por cumplir y no por claridad; el tope de 1000 es elección nuestra, no medida
  **Hecho cuando:** Nº de ficheros de más de 1000 líneas ≤ 4 dentro de 3 meses y ninguno nuevo
  **Verificación:** otro: los 4 ficheros se confirman (render/index.ts 1930, feature/index.ts 1298, apps/plaza/constructor.ts 1163, apps/plaza/main.ts 1090), pero nuestras líneas son densas (74 bytes por línea frente a 31 en Oncyber) y 9 ficheros pasan de 60 kB: la puerta debería contar también bytes (La métrica de líneas favorece a un código de líneas largas)

### K24 — Trinquete de tipos por fichero y código de error
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B3-proceso-03** (B3-proceso). **Qué:** Que nuestro trinquete de tipos distinga el código de error (clave fichero + código TS) y solo pueda bajar por entrada, como el de ellos
  **De Oncyber:** `frontend/scripts/type-ratchet.mjs:2-20` (clave y regla) y `frontend/scripts/type-baseline.json:2` (404 errores en 225 ficheros, recuento propio)
  **Por qué es mejor:** Nuestro `tools/tipos.ts` permite por fichero y admite que cambiar un error por otro dentro del mismo fichero no se detecta (`tools/tipos.ts:8-9`)
  **Aquí:** `tools/tipos.ts` + `tools/tipos-permitidos.json` (hoy 287 errores en 127 ficheros, recuento propio) + `test/tipos.test.ts`; herramienta fuera de las capas de `tools/layers.json`; formato nuevo del JSON con migración automática al primer `--fijar`
  **Coste:** S · **Riesgo:** Cambiar el formato de `tools/tipos-permitidos.json` pisa ramas abiertas que lo editen; hacer la migración en un solo PR
  **Hecho cuando:** Prueba nueva en `test/tipos.test.ts` que falla al cambiar un error por otro de distinto código en un fichero ya permitido

### K25 — Bajar por trozos los errores de tipos conocidos
Estado en la cola: pendiente · desatendible: sí · tamaño L.
- **B3-proceso-11** (B3-proceso). **Qué:** Plan por trozos para bajar los errores de tipos conocidos (hoy 287 en 127 ficheros), empezando por `test/` (131) y luego `packages/render` (93)
  **De Oncyber:** `frontend/scripts/type-ratchet.mjs:2-20` (la misma disciplina: la base solo baja) y `frontend/scripts/type-baseline.json:2` (suya: 404, con `strict: false`, no comparable)
  **Por qué es mejor:** El encargo suponía nuestro código limpio y no lo está: `tools/tipos-permitidos.json` lista 287 errores (recuento propio) aunque `tsconfig.json:8` pone `strict: true`. Estar bajo trinquete es mejor que no estarlo, pero cada entrada es deuda
  **Aquí:** `tools/tipos-permitidos.json` y `tools/tipos.ts --fijar` tras cada trozo; `test/` no es capa; `packages/render` es la capa `render` de `tools/layers.json` (solo habla con `relieve`)
  **Coste:** L: 287 entradas, hechas por trozos de un turno · **Riesgo:** Arreglar tipos tocando `packages/render` puede cambiar comportamiento: pasar la huella y las pruebas de cada trozo
  **Hecho cuando:** Total de `tools/tipos-permitidos.json` menor cada semana; objetivo propuesto: `test/` a 0

### K26 — Pista de cómo andar en la primera visita (teclas en PC, «Mueve el joystick» en móvil), que se va al primer paso
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B1b-01** (B1b-vivo). **Qué:** Pista de movimiento en la primera visita: tarjeta de teclas en PC («Camina con W A S D», girar, saltar, correr, H para todas) y «Mueve el joystick para empezar» en móvil, que se retira al primer movimiento
  **De Oncyber:** frontend/locales/en/index.json:321 (MOVE_JOYSTICK_TO_START) y :365 (SEE_ALL_CONTROLS); (captura del estudio); (captura del estudio)
  **Por qué es mejor:** En mis capturas Oncyber explica cómo moverse en el primer segundo; en nuestro PC no hubo ninguna pista en 8 s y en móvil solo «Arrastra para mirar» durante 5 s (ya se había ido a los 8 s y es aria-hidden)
  **Aquí:** apps/plaza (raíz de composición, tools/layers.json:2-3): ampliar la pista de una sola vez de apps/plaza/movil.ts:261-270 con «cómo andar» y añadir una tarjeta equivalente en PC; recordar «ya vista» en localStorage; texto por la capa de idioma que ya hay y anunciado en la zona viva
  **Coste:** unas 3 horas · **Riesgo:** bajo: molestar a quien ya sabe; se retira al primer movimiento y no vuelve
  **Hecho cuando:** Prueba con persona nueva: segundos hasta el primer movimiento; e2e: la tarjeta existe a los 3 s y desaparece al pulsar W

### K27 — Contador «N aquí» en el botón Gente
Estado en la cola: pendiente · desatendible: sí · tamaño S.
- **B1b-03** (B1b-vivo). **Qué:** Contador «N aquí» visible junto al nombre del mundo o en el botón Gente
  **De Oncyber:** frontend/features/lobby/Lobby.tsx:1190 (`${population} here`) y :1215; (captura del estudio)
  **Por qué es mejor:** En Oncyber se ve de un vistazo que hay gente; en el nuestro la gente solo está dentro del panel Gente («Aquí ahora · 1 persona») y del minimapa
  **Aquí:** apps/plaza/gente-puerta.ts (botón Gente; raíz de composición): insignia con el recuento que ya llega por el área de interés (la lista de gente que te llega); no pinta nada nuevo en el mundo; recuento también en el aria-label
  **Coste:** unas 2 horas · **Riesgo:** bajo
  **Hecho cuando:** e2e con dos pestañas: la insignia pasa de 0 a 1 en menos de 2 s y el aria-label cambia

### K28 — Reposo profundo en móvil (1–2 cuadros/s) con una lista explícita de lo que sigue moviéndose
Estado en la cola: espera a K3 · desatendible: no · tamaño M.
- **A3-render-04** (A3-render). **Qué:** Reposo profundo de 1-2 cuadros por segundo en móvil, con lista explícita de fuentes continuas
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/utils/renderDemand.js:1-29,92-93 (reposo a 1 cuadro por segundo; editor, XR, grabación y transición siempre dibujan) / frontend/components/_3DExhibit-v2/three/utils/renderDemandGate.js:65-84 / frontend/components/_3DExhibit-v2/three/world3D.js:1228-1239,1280 / docs/benchmarks/render-on-demand.md:105-123
  **Por qué es mejor:** En un móvil cada cuadro de más es calor. Según su banco en software pasan de 80 a 10 cuadros en 10 s en reposo; nosotros no bajamos de 8 (batería) ni de 12 (móvil) en reposo (packages/render/src/power.ts:86-88).
  **Aquí:** Ampliar packages/render/src/power.ts (capa render): un idleFps profundo opcional (1-2) solo en nivel C y D (packages/render/src/calidad.ts:99-106), con una lista explícita de fuentes que obligan a dibujar (animación de personas cercanas, agua, partículas, vídeo, voz) en vez de enganchar needsUpdate de three; decisión en power.shouldDraw (power.ts:107-113); pruebas en test/power.test.ts. Depende de A3-render-03.
  **Coste:** Dos días: lo difícil es la lista de fuentes continuas, no el bucle. · **Riesgo:** Alto en percepción: una fuente olvidada deja el mundo congelado. Su regla «when in doubt, draw» (renderDemand.js:13) es la guía.
  **Hecho cuando:** Banco de la plaza quieta en móvil con CPU ×4 (como tools/medir-entrada.mjs): cuadros dibujados en 10 s de reposo; el contador de A3-render-03 en sesiones reales; cero quejas de mundo congelado.

### K29 — Encontrar y quitar la tira clara de abajo a la izquierda del mundo en PC (no es la de «Suelta para subir…»)
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **B1-05** (B1-ux). **Qué:** La tira clara de «Suelta para subir…» que asoma unos 9 px por el borde inferior debe quedar fuera de pantalla mientras no se arrastra nada
  **De Oncyber:** (reforzar en nosotros; defecto visto en las capturas de los dos tamaños; en Oncyber no comprobado)
  **Por qué es mejor:** En PC y en móvil se ve una tira clara abajo a la izquierda (captura del estudio) y (captura del estudio); es el rótulo «Suelta para subir tu modelo, imagen, vídeo o sonido» (`apps/plaza/soltar.ts:102`), medido en y=835..870 con la pantalla de 844 de alto
  **Aquí:** En `apps/plaza/soltar.ts` esconder la capa (`visibility:hidden`) hasta el evento `dragenter`; prueba de DOM: sin arrastrar nada, el rótulo no es visible
  **Coste:** Muy bajo · **Riesgo:** Que al esconderlo deje de anunciarse a lectores de pantalla: comprobar que el aviso solo se lee al arrastrar
  **Hecho cuando:** Capturas de 1440×900 y de 390×844 sin la tira; prueba de DOM en verde
  **Verificación:** desatendible: sí → no (La causa no está en soltar.ts: un turno que no ve la página no puede arreglarlo; primero hay que identificar el elemento en el DOM del mundo)
  **Verificación:** otro: reformular como «identificar y ocultar la tira clara de abajo a la izquierda»; el defecto es real (se ve en la captura) (La premisa de la causa no se sostiene en el código)

### K30 — Plantilla de PR con «Cómo probarlo» (va con la puerta de `.github/`, D-103)
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **B3-proceso-10** (B3-proceso). **Qué:** Añadir a la plantilla de PR una sección «Cómo probarlo» (comando o enlace) además de «How it was checked»
  **De Oncyber:** `.github/pull_request_template.md:5` («Try it») y `.github/pull_request_template.md:12` («Validation»)
  **Por qué es mejor:** Su plantilla separa cómo probarlo a mano de qué se validó; la nuestra solo pide lo segundo (`.github/PULL_REQUEST_TEMPLATE.md:9-25`). 27 de 69 PR suyos rellenan «Try it» y 65 «Validation» (recuento propio por API)
  **Aquí:** `.github/PULL_REQUEST_TEMPLATE.md` (se sube con la puerta, D-103, junto con B3-proceso-04); no es un paquete
  **Coste:** S · **Riesgo:** Sección que se rellena con «n/a» sin pensar
  **Hecho cuando:** PR de personas con «Cómo probarlo» no vacío (objetivo propuesto: 80 %)
  **Verificación:** desatendible: sí → no (La plantilla vive en .github/ y solo se sube con la puerta de Pablo (D-103), junto con B3-proceso-04)

### K31 — `data-estado` en la raíz de cada máquina de estados de la página, y e2e que esperan al estado
Estado en la cola: pendiente · desatendible: no · tamaño M.
**Qué:** Escribir la convención que ya existe a medias (`data-estado` en castellano: `apps/plaza/movil.css:74-77`, `apps/plaza/documento.ts:59,94`), ponerla en la raíz de cada máquina de estados de la página (cada máquina: estado con nombre + función pura `transition(estado, evento)` + prueba en tabla) y que las piernas e2e esperen al estado y no al tiempo. Lo pidieron tres estudios por separado.
- **A1-04** (A1-arquitectura). **Qué:** Estado de la interfaz visible en el DOM (`data-machine` / `data-state`) y un documento de máquinas de estado
  **De Oncyber:** `docs/state-machines.md` (75 líneas); usos en `frontend/features/content-host/ExperienceShell.tsx:196`, `NativeExperienceChrome.tsx:492`, `features/lobby/Lobby.tsx:1045`; máquina pura `components/_3DExhibit-v2/context/hooks/voiceMachine.ts` con su test
  **Por qué es mejor:** Una IA o un test e2e lee en qué paso está un panel sin adivinar píxeles; encaja con el principio de nativo para IA y con «cada verbo alcanzable sin gesto» (`AGENTS.md`); hoy `apps/plaza` no tiene ningún `data-state` (grep sin resultados)
  **Aquí:** En `apps/plaza/*` (raíz de composición, `tools/layers.json:3`): atributos en tres paneles (visor `documento.ts`, pantalla de carga, chat) y `docs/extender/maquinas-de-estado.md` con UNA línea en el índice de `docs/EXTENDER.md` (regla de `AGENTS.md`: cada pieza se documenta sola)
  **Coste:** 2 días · **Riesgo:** Acoplar tests a nombres de estado que cambian
  **Hecho cuando:** `tools/auto.sh e2e` lee `data-state` de tres paneles en chromium y firefox; la ficha `state.card` y el DOM dicen lo mismo
  **Verificación:** tamano: M → S (La premisa es falsa: «hoy apps/plaza no tiene ningún data-state (grep sin resultados)» se buscó solo con el nombre en inglés. Existe el patrón en castellano: reglas CSS sobre #chat[data-estado=oculto o completo] (apps/plaza/movil.css:74-77; no busqué el código que lo escribe), aviso.dataset.estado = fallo o listo en el visor de documentación (apps/plaza/documento.ts:59,94) y raiz.dataset.estado en el selector de AR (apps/plaza/ar-elegir.ts:81). De los tres paneles que propone, el visor y el chat ya lo tienen; queda la pantalla de carga (que ya es la fila U1) y escribir docs/extender/maquinas-de-estado.md: S.)
- **B2-ia-05** (B2-ia). **Qué:** Fijar una convención de estado en pantalla para máquinas (data-machine y data-state en el elemento raíz de cada máquina de estados) y que las piernas e2e esperen el estado y no el tiempo
  **De Oncyber:** docs/state-machines.md:27-32 la convención y su razón / frontend/features/content-host/ExperienceShell.test.tsx:160 y frontend/features/lobby/Lobby.test.tsx:705 pruebas que esperan el estado
  **Por qué es mejor:** Ya ponemos dataset.estado en tres sitios (apps/plaza/main.ts:1050 / apps/plaza/movil.ts:173 / apps/plaza/misiones.ts:246) sin documento ni nombre común; con la convención un agente con navegador y nuestras piernas e2e dejan de adivinar por texto y por tiempo
  **Aquí:** docs/extender/estado-en-pantalla.md nuevo y una línea en el índice de docs/EXTENDER.md:96-136 / migrar los tres sitios (composición apps/plaza) / las piernas de tools/e2e-piernas pasan a esperar el estado
  **Coste:** 1 a 2 días · **Riesgo:** medio: cambiar nombres rompe e2e; hacerlo en dos pasos (añadir y luego quitar el viejo)
  **Hecho cuando:** baja el número de esperas por tiempo en tools/e2e-piernas (grep antes y después) y tools/auto.sh e2e sigue verde
  **Verificación:** duplicada de A1-04 (Misma idea que la adopción del lote A; hacerla una sola vez. No se descarta ninguna de las dos. También es la misma idea que B3-proceso-01)
- **B3-proceso-01** (B3-proceso). **Qué:** Poner el estado de cada pantalla o pieza del HUD en el DOM (`data-machine` y `data-state`) y escribir cada máquina como estado con nombre + función pura `transition(estado, evento)` + prueba en tabla; que las pruebas de navegador y los agentes esperen al estado y no al reloj
  **De Oncyber:** `docs/state-machines.md:9-16` (el patrón) y `docs/state-machines.md:27-32` (atributos y lista de cinco máquinas)
  **Por qué es mejor:** Una prueba que espera un estado no se rompe porque el aparato vaya lento, y un agente lee lo mismo que la prueba (principio 1 de nuestro `AGENTS.md`). Nosotros tenemos 793 esperas por tiempo frente a 537 por condición en `tools/e2e*.mjs` (recuento propio) y ningún `data-state` en `apps`, `packages`, `features` ni `tools` (búsqueda sin resultado)
  **Aquí:** Función pura en `packages/client/src` (capa `client` de `tools/layers.json`: core / schema / ecs / sim / net / feature); atributos en la raíz del HUD desde `apps/plaza/main.ts` (raíz de composición, `_composition` de `tools/layers.json`); migrar primero las esperas de `tools/e2e*.mjs`; pieza documentada en `docs/extender/estado-visible.md` con UNA línea en el índice de `docs/EXTENDER.md`
  **Coste:** M: tres máquinas de partida (conexión, panel abierto, entrada a un mundo) y adaptar las piernas e2e que más esperan por tiempo · **Riesgo:** Nombrar mal los estados y tener que renombrarlos; que alguien use la señal del DOM para decidir en la simulación (debe quedarse en el HUD: no tocar `sim` ni la huella fijada)
  **Hecho cuando:** Bajan las esperas por tiempo de `tools/e2e*.mjs` desde 793 y `tools/auto.sh e2e` pasa 5 veces seguidas sin reintentos (umbral propuesto, lo fija Pablo)
  **Verificación:** duplicada de A1-04 (Misma idea que la adopción del lote A; hacerla una sola vez. No se descarta ninguna de las dos. También es la misma idea que B2-ia-05)

### K32 — No reenviar a quien no se ha movido (latido cada 0,5 s, 2 s si está quieto del todo)
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A2-03** (A2-red). **Qué:** No mandar a quien no se ha movido desde lo último que ese visitante recibió; repetirlo como latido cada 0,5 s (2 s si está quieto del todo)
  **De Oncyber:** multiplayer/src/world/gateway.ts:763 (latidos de 500 ms o 2000 ms si la velocidad es menor de 0,02) y :765 (salta lo que no toca) / frontend/features/lobby/LobbyMotionStore.ts:395-398 (el cliente cuenta con los latidos)
  **Por qué es mejor:** Hoy mandamos a todos los K visibles a 10 Hz aunque estén parados (packages/net/src/index.ts:312-316 escribe todos): con mucha gente quieta se ahorra buena parte de los 338,9 B por snapshot medidos. Es el «no gastes si nada cambia» del principio 2 (móvil frío)
  **Aquí:** packages/instance/src/index.ts:585-588 (capa instance): guardar por (visitante / avatar) lo último cuantizado enviado / el cliente ya olvida a los 40 ticks (packages/client/src/index.ts:17), así que un latido de 1 s o menos funciona sin cambiar el cable / los saltos (packages/net/src/index.ts:320-324) fuerzan el envío
  **Coste:** Unos 2 días · **Riesgo:** El cliente cuenta stats.visible con los que trae cada snapshot (packages/client/src/index.ts:276) / quien entra en el rango debe mandarse de inmediato / en WebTransport futuro un latido perdido pesa más
  **Hecho cuando:** Test que compara las posiciones dibujadas con y sin omisión (diferencia ≤ 1/64 m) / bytes por snapshot en una plaza con el 80 % quieto bajan / la puerta de ancho de banda sigue en verde

### K33 — Retraso de interpolación por avatar según su cadencia
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A2-04** (A2-red). **Qué:** Retraso de interpolación por avatar según su cadencia, con una extrapolación corta cuando hay velocidad
  **De Oncyber:** frontend/features/lobby/LobbyMotionStore.ts:382-402 (60 ms cerca / cadencia + 20 o + 50 ms con topes de 220 y 650 ms / extrapolación de 150 a 500 ms) / frontend/features/lobby/LobbyNetwork.test.ts:93,332,436
  **Por qué es mejor:** Nuestro retraso es fijo de 150 ms y no extrapola (packages/client/src/index.ts:16 y :356-371): un avatar que llega tarde se queda parado. Es imprescindible para A2-05 y mejora hoy los tirones con jitter
  **Aquí:** packages/client/src/index.ts:356-371 (capa client): estimar la cadencia de cada remote con sus muestras y usar max(INTERP_TICKS, cadencia + margen)
  **Coste:** Unos 2 días · **Riesgo:** Cambia cómo se ve a todo el mundo: hay que mirarlo con ojos / más memoria si sube MAX_SAMPLES
  **Hecho cuando:** Test con muestras sintéticas a 10 / 5 / 2 Hz con jitter: error de posición dibujada ≤ 0,1 m y ningún salto / contador de avatares congelados

### K34 — Bandas de cadencia por prioridad (cerca 10 Hz, medio 5 Hz, lejos 2 Hz) negociadas en el saludo
Estado en la cola: para Opus · desatendible: no · tamaño L.
- **A2-05** (A2-red). **Qué:** Bandas de cadencia por prioridad: cerca a 10 Hz / medio a 5 Hz / lejos a 2 Hz (reparto 1/8 / 1/4 / 5/8 como el suyo) con velocidad en el registro de las bandas lentas, negociada en el saludo
  **De Oncyber:** multiplayer/src/world/gateway.ts:272-273 y :765 / docs/lobby-world-v2.md:48-50 / multiplayer/protocol/lobby-v2.js:69-85 (velocidad en 1/256 m/s) / frontend/features/lobby/LobbyConnection.ts:804 (negociación velocity-v1)
  **Por qué es mejor:** Con nuestro registro medido (6,178 B) caben 365 visibles en 70 kbit/s con bandas 10/5/2 Hz frente a 137 con 10 Hz plano; con +4 B de velocidad, unos 221 (A2-red.md §5). Aviso: hoy el cuello no es el ancho de banda (27,11 de 70 kbit/s con K=50): la ganancia real es poder subir K y dormir a los lejanos
  **Aquí:** packages/net/src/index.ts (capa net: campo opcional al final / política aditiva de AGENTS.md) / packages/instance/src/index.ts:585 (capa instance: elegir banda por orden en selectVisible) / packages/client/src/index.ts (capa client: A2-04) / fila nueva en limits.json
  **Coste:** De 3 a 5 días (con A2-01 / A2-03 / A2-04 hechos) · **Riesgo:** Dibujar 200 o más avatares es otro problema (render / principio 2) / más CPU de servidor por visitante (registros por segundo: no medido) / formato nuevo
  **Hecho cuando:** La puerta de 70 kbit/s en verde con K ≥ 128 / tick p99 a 1000 personas ≤ 25 ms con steal ≤ 2 % / test de cable con los bytes de cada banda

### K35 — Presupuesto de tramas y de bytes por conexión, con cierre explicado
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **A2-08** (A2-red). **Qué:** Presupuesto de tramas y de bytes por conexión, con cierre explicado
  **De Oncyber:** multiplayer/src/world/worker.ts:60-61 (más de 2048 tramas o 65536 B cierra con 4008 «Ingress budget») y :29 (5 s para autenticar)
  **Por qué es mejor:** Nuestro tope es solo por trama (packages/net/src/index.ts:465): nada impide miles de tramas pequeñas por segundo y descodificarlas cuesta en el único hilo del servidor
  **Aquí:** packages/server/src/server.ts:148-150 (capa server): cubo de fichas por conexión / los números salen de medir al cliente honesto más ruidoso (voz a 60 tramas/s: packages/net/src/voz.ts:22 / pantalla compartida: packages/net/src/pantalla.ts:5) y poner el doble
  **Coste:** 1 día · **Riesgo:** Cortar a quien comparte pantalla si el tope se queda corto
  **Hecho cuando:** Un cliente que manda 10 veces lo normal se cierra en menos de 2 s con el motivo / 1000 honestos del enjambre sin cierres

### K36 — Lista de orígenes permitidos en la subida a WebSocket
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **A2-09** (A2-red). **Qué:** Lista de orígenes permitidos en la subida a WebSocket
  **De Oncyber:** multiplayer/src/world/worker.ts:15-16 / multiplayer/src/world/ingress.ts:11
  **Por qué es mejor:** Hoy el origen solo se comprueba en modo embebido (packages/server/src/server.ts:461-466): cualquier página puede abrir conexiones con la red de sus visitantes
  **Aquí:** packages/server/src/server.ts:461-466 (capa server): lista por mundo en mundo.json / abierta por defecto para no romper
  **Coste:** Medio día · **Riesgo:** Romper páginas embebidas y numinia.com si la lista se queda corta
  **Hecho cuando:** Test de subida: origen no listado = 403 / listado = 101

### K37 — Bajar el tope de visibles cuando crece la población o el servidor sufre, avisando al cliente
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A2-10** (A2-red). **Qué:** Fijar compañeros de grupo en el área de interés (hasta 8) y bajar el tope de visibles cuando crece la población o el servidor sufre, avisando al cliente
  **De Oncyber:** multiplayer/src/world/interest.ts (fijados con prioridad máxima) / multiplayer/src/world/gateway.ts:622-626 (128 baja a 64 por encima de 4096 / vuelve por debajo de 3072 / se avisa con lobby-config)
  **Por qué es mejor:** docs/BACKLOG.md:802-805 (F2) pide justo «a los de tu grupo los ves siempre» y no tiene código; nuestro K es fijo en 50 (packages/server/src/server.ts:294) y no encontré nada que lo baje con la carga (docs/BACKLOG.md:1001-1003 habla de avisos por p99 / steal / memoria en puertas.ts: no leí qué hace ese fichero)
  **Aquí:** packages/net/src/index.ts:168 (capa net: selectVisible) / packages/instance/src/index.ts:337 (viewer.priority) / mensaje aditivo para avisar al cliente
  **Coste:** Unos 2 días (más F2) · **Riesgo:** Depende de que existan los grupos (F2)
  **Hecho cuando:** Con 8 fijados y la plaza llena siguen apareciendo los 8 / el tope baja y sube con histéresis en un test

### K38 — Probar en visor el fallo de bloques de uniformes en WebGL2 estéreo y, si sale, adoptar su arreglo
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A3-render-02** (A3-render). **Qué:** Comprobar en visor el fallo de bloques de uniformes en WebGL2 estéreo y, si sale, adoptar su arreglo
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/utils/glslUniformBufferNames.js:1-22 y frontend/components/_3DExhibit-v2/three/renderer.js:208-216 (se llama antes de compilar)
  **Por qué es mejor:** En visor, el respaldo WebGL2 de WebGPURenderer perdía casi todos los dibujos («uniform buffer that is too small»); ellos lo arreglaron dando un nombre estable al bloque de cada nodo y etapa. Nosotros usamos la misma pila en Quest (packages/render/src/index.ts:170-174) y no tenemos un parche parecido (sin coincidencias de NodeBuffer, nodeUniform ni uniform buffer en packages/, apps/, tools/ y test/). Si el fallo existe en nuestro three ^0.186.1 (package.json:58) no está comprobado: ellos usan una versión de desarrollo 0.187 (frontend/package.json:100).
  **Aquí:** Primero una comprobación en X1 (docs/BACKLOG.md:198): entrar en la plaza por WebGL2 estéreo en Quest 3 y Pico 4 y ver si faltan dibujos. Solo si faltan: un módulo packages/render/src/uniformes-estereo.ts (capa render) llamado antes de compilarMundo (packages/render/src/index.ts:187-209), con un test que fije el nombre; si no faltan, anotarlo en docs/FICHA-TECNICA.md.
  **Coste:** Un día con visor; el parche, medio día. · **Riesgo:** Medio-alto: toca campos internos de three y puede romperse en cada subida de versión.
  **Hecho cuando:** En Quest 3 y Pico 4, la plaza dibuja los mismos objetos en estéreo con WebGL2 que en el emulador; un test que falle si three cambia los nombres internos.

### K39 — Afinar texturas tras la primera imagen si sobra ritmo (solo nivel A)
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A3-render-06** (A3-render). **Qué:** Afinar texturas tras la primera imagen con puerta de ritmo (solo nivel A)
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/utils/frameBudget.js:24-62 (puerta: espera 3000 ms y juzga 4000 ms; bien si la media ≤ 20 ms y ≤ 5 % de cuadros > 50 ms) / frontend/components/_3DExhibit-v2/three/utils/roomTextureUpgradeController.js:35-43,95-100 / frontend/components/_3DExhibit-v2/three/api.js:785-849
  **Por qué es mejor:** Sale rápido con texturas pequeñas y mejora solo si el aparato va sobrado; la condición es de ritmo medido, no de nombre de navegador. Nosotros recortamos imágenes por nivel (packages/render/src/calidad.ts:41-44: 2048 en A, 512 en C y D) y no mejoramos después.
  **Aquí:** packages/render/src/entorno.ts y packages/render/src/calidad.ts (capa render): tras el primer cuadro y con power.stats en verde, recargar texturas al doble solo en nivel A (calidad.ts:47-54 ya limita los extras a A); presupuesto de memoria en limits.json:56-59 (texture_memory, estimado).
  **Coste:** Dos días. · **Riesgo:** Medio: memoria de GPU; en su código el vigilante de cuadros solo corre en desarrollo (roomTextureUpgradeController.js:113-114): copiar la puerta, no ese hueco.
  **Hecho cuando:** Memoria de texturas y p99 de cuadro en una plaza de PC antes y después (packages/render/src/medidor-vivo.ts); sin saltos de más de 50 ms durante la mejora.

### K40 — Segunda señal en el gobernador: intervalo entre cuadros dibujados
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A3-render-10** (A3-render). **Qué:** Segunda señal en el gobernador: intervalo entre cuadros dibujados
  **De Oncyber:** frontend/components/_3DExhibit-v2/three/utils/frameBudget.js:96-158 (observe(frameMs): media del intervalo entre cuadros en ventanas de 2 s; ignora huecos de más de 250 ms) / frontend/features/lobby/frameTimings.ts (CPU de submisión e intervalos de rAF)
  **Por qué es mejor:** Un móvil puede ir sobrado de CPU y justo de GPU: el coste de CPU no lo ve. Nuestro gobernador decide con la mediana del coste por cuadro y deja de bajar si bajar no lo reduce (packages/render/src/power.ts:141-178).
  **Aquí:** packages/render/src/power.ts (capa render): añadir el intervalo medido entre cuadros dibujados como segunda entrada del gobernador, con pruebas en test/power.test.ts; solo en nivel C y D.
  **Coste:** Dos días. · **Riesgo:** Medio: dos señales pueden oscilar; el gobernador actual ya tiene histéresis (al menos 5 s entre cambios, power.ts:46-55).
  **Hecho cuando:** Banco con límite de GPU simulado: el gobernador baja la resolución en menos ventanas y no oscila (cambios por minuto).

### K41 — Meter `apps/` en el zip del mundo
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A4-datos-02** (A4-datos). **Qué:** Meter `apps/` en el zip del mundo (cerrar la promesa un mundo = una carpeta)
  **De Oncyber:** Hueco nuestro que sale al comparar. Ellos admiten por escrito lo que su export deja fuera (`docs/space-export.md:29-32,69`). Nuestro zip: `packages/server/src/mundo-zip.ts:50` (`PARTES` = datos, aventura, entorno) frente a `packages/server/src/main.ts:8,82` (las apps viven en `<mundo>/apps`)
  **Por qué es mejor:** `AGENTS.md:95-96` dice que un dato nuevo de mundo va dentro de la carpeta y del zip. Hoy el zip no lleva las apps (`mundo-zip.ts` no menciona `apps`; búsqueda en el fichero) y no avisa. Es lo contrario de lo que hace bien su doc de export: decir lo que falta.
  **Aquí:** `packages/server/src/mundo-zip.ts` (capa server): añadir `apps` a `PARTES` con regla propia (`app.json`, `main.ts`, `assets/<sha256>.<ext>`) usando los topes de `packages/server/src/apps.ts:40-46` / prueba en `test/mundo-zip.test.ts` / documentar en `docs/FICHA-TECNICA.md`
  **Coste:** M: 1 a 3 días · **Riesgo:** El zip llevaría `main.ts` que corre en la caja SES (`apps-ejecutar.ts:1`): importar un mundo pasaría a ejecutar código que viene en el zip. Hace falta que Pablo decida si eso se permite solo con el código de administración. Cambio de formato aditivo (se anota en el diario).
  **Hecho cuando:** Exportar, importar y volver a exportar un mundo con 3 apps da el mismo manifiesto de sha256; las apps arrancan; un zip con una app sin licencia admitida la deja fuera con el motivo (`apps.ts:17-18`)

### K42 — Pieza opcional «cerrojo del mundo»: clave, ventana de fechas y aforo
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A4-datos-05** (A4-datos). **Qué:** Pieza opcional cerrojo del mundo: clave del mundo, ventana de fechas y aforo, como datos del mundo
  **De Oncyber:** `frontend/@types/experience.d.ts:241-256` (`date`, `roomCapacity`, `password`) / `frontend/utils/worldPassword/server.ts:6-8,14,47` (scrypt; hash en colección aparte) / `frontend/utils/worldPassword/proof.ts:97` (tiempo constante) / `attempts.ts:7,53` (límite de intentos) / `multiplayer/src/identity/worldAccess.ts:9-13` (prueba firmada; sin clave falla cerrado)
  **Por qué es mejor:** Hoy la entrada la decide numinia.com con un pase (`packages/server/src/pase.ts:1-6`). Un mundo suelto (instalación propia, evento privado) no tiene cerrojo propio, hasta donde miré (`packages/server/src`, búsqueda de «password»). La regla R-1 pide que cada función sea una pieza que cualquier espacio active con poco.
  **Aquí:** Nueva feature en `features/<id>/` (capa features: solo core, schema, feature) y comprobación en `packages/server/src/puerta.ts` (capa server); clave con scrypt de `node:crypto` (sin dependencias); tope de intentos como `roles-mundo.ts:6` (3 por 10 min); la clave y su hash nunca van al zip (`AGENTS.md:97`)
  **Coste:** M: 1 a 3 días, más una decisión de producto · **Riesgo:** Guardar secretos. Choca con que el motor no sabe qué es Numinia: Pablo debe decidir si el cerrojo vive en el motor o solo en numinia.com. No comprobé a fondo si ya existe algo equivalente.
  **Hecho cuando:** Pruebas: 429 tras N intentos; comparación en tiempo constante; el hash no sale en el zip ni en ningún log

### K43 — Foto automática antes de una ráfaga de cambios de una IA o un script
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **A4-datos-08** (A4-datos). **Qué:** Foto automática antes de una ráfaga de cambios hecha por un agente de IA o un script
  **De Oncyber:** `frontend/pages/api/_v2/exhibit/snapshot.ts:8,13` (foto previa a una escritura masiva) / `scripts/world-cli.mjs:22-23` (push de un fichero entero)
  **Por qué es mejor:** El puente MCP (`tools/mcp-mundo.ts:1-6`) deja que una IA construya con los verbos de una persona. Hasta donde miré (búsqueda de «antes-», «snapshot» y «copia de seguridad» en `tools/`, `packages/cli/src` y `packages/agent/src`) no hay copia previa a una ráfaga. No comprobado a fondo.
  **Aquí:** `packages/server/src/datos.ts` (capa server): `FileStorage` ya tiene instantánea (`datos.ts:2-5,46`); añadir foto con nombre cuando un agente supere N cambios en un minuto, guardar las últimas K junto al diario y fuera del zip
  **Coste:** M: 1 a 3 días · **Riesgo:** Espacio en disco (hay una reserva de 256 MB en `mundo-zip.ts:45`) y qué cuenta como ráfaga: es una decisión de diseño.
  **Hecho cuando:** Prueba: 200 cambios de un agente dejan una foto previa y se puede volver a ella; la foto no entra en el zip

### K44 — Instalar dependencias sin scripts de terceros y triaje escrito de avisos de seguridad
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **A1-07** (A1-arquitectura). **Qué:** Instalar dependencias sin ejecutar scripts de terceros y llevar un triaje escrito de avisos de seguridad
  **De Oncyber:** `.github/workflows/security-regression.yml:28` (`--frozen-lockfile --ignore-scripts`), `docs/dependency-triage.md:29` (0 críticos, 1 alto) y `:33-37` (tabla de lo que sigue abierto)
  **Por qué es mejor:** Nuestra CI usa `npm ci` (`.github/workflows/gates.yml:44`), que ejecuta los scripts de instalación de las dependencias; no hay triaje de avisos escrito en nuestro repositorio (no comprobado)
  **Aquí:** Probar `npm ci --ignore-scripts && npm run gates` en local; si pasa, pedir a Pablo la puerta para `.github/workflows/gates.yml:44` (D-103: los cambios de `.github/` van por `numinia-ci-puerta`); crear `docs/AVISOS-DEPENDENCIAS.md` con la salida de `npm audit`
  **Coste:** 0,5 día · **Riesgo:** Que `vite 8` (`package.json:68`) o `playwright-core` necesiten sus scripts; `npm audit` pide red
  **Hecho cuando:** `npm ci --ignore-scripts && npm run gates` verde; documento con cada aviso abierto y su motivo

### K45 — CI: cancelar ejecuciones viejas de la misma rama y filtro por rutas (el tiempo máximo ya está; va con la puerta de `.github/`, D-103)
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **B3-proceso-04** (B3-proceso). **Qué:** En `gates.yml`: cancelar las ejecuciones viejas de la misma rama (`concurrency`), poner `timeout-minutes` y filtrar por rutas lo que no haga falta, sin quitar nada de lo que protege `main`
  **De Oncyber:** `.github/workflows/frontend.yml:6-24` (filtros de ruta) y `.github/workflows/frontend.yml:33-35` (`concurrency` con cancelación) y `.github/workflows/frontend.yml:77` (`timeout-minutes: 30`)
  **Por qué es mejor:** En los 61 runs de `gates` mirados por API (recuento propio) la mediana es 3,5 min y 24 acabaron rojos (causa sin analizar); `.github/workflows/gates.yml:18-47` no tiene `concurrency`, así que un empuje nuevo deja correr el run viejo
  **Aquí:** `docs/ci/gates.yml` (la copia que el turno puede preparar) y, subido con la puerta, `.github/workflows/gates.yml` (D-103: un solo lote que Pablo abre y cierra); no es un paquete
  **Coste:** S; hay que subirlo con la puerta (D-103) · **Riesgo:** Un filtro de rutas mal puesto deja un PR sin la puerta que exige `main` (un trabajo omitido puede bloquear la fusión); `cancel-in-progress` en `merge_group` puede cancelar la prueba de la cola: probar en una rama antes. Antes de nada, mirar por qué fallaron 24 de 61
  **Hecho cuando:** Minutos de Actions por semana (API) y ninguna fusión sin `gates` verde en 30 días
  **Verificación:** otro: El timeout ya existe (timeout-minutes: 15 en gates.yml:32); falta solo concurrency (gates.yml solo tiene los disparadores pull_request y merge_group). Los 24 rojos son sobre todo un incidente del 12-nov (19) y 5 fallos de tipos: concurrency no los habría evitado (Parte de lo propuesto ya está hecho y la premisa de los rojos no sostiene la urgencia; el tamaño S sigue valiendo para concurrency y los filtros de ruta)
  **Verificación:** desatendible: sí → no (Lo que toca .github/ solo se sube con la puerta (D-103): Pablo la abre, Ursa sube todo en un lote y Pablo la cierra. El turno solo puede dejar la copia en docs/ci/)

### K46 — e2e (chromium y firefox) en un trabajo aparte del CI cuando el PR toca la página
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **B3-proceso-05** (B3-proceso). **Qué:** Correr `tools/auto.sh e2e` (chromium y firefox, ~20 s según `AGENTS.md:89`) en un trabajo aparte del CI, solo cuando el PR toca `apps/` o `packages/client` o `packages/render`, y subir lo medido como artefacto
  **De Oncyber:** `.github/workflows/lobby-world.yml:4-6` (flujo aparte con filtro de rutas) y `.github/workflows/lobby-world.yml:27-35` (regresión + artefacto de medidas)
  **Por qué es mejor:** Hoy la prueba de navegador solo corre en el turno desatendible y a mano (`e2e` no aparece en `.github/workflows/*.yml`, búsqueda propia): Pablo aprueba sin esa prueba delante. Ellos aíslan lo caro en su propio flujo
  **Aquí:** Nuevo `.github/workflows/e2e.yml` (subido con la puerta, D-103) que llama a `tools/auto.sh e2e` con los puertos de reserva 8792 y 5174 (`tools/auto.sh:46-50`); reutiliza `tools/e2e*.mjs`; no es un paquete
  **Coste:** M: minutos de runner y bajar los navegadores · **Riesgo:** Falsos rojos por las esperas por tiempo (793, recuento propio): por eso va detrás de B3-proceso-01 y empieza como no bloqueante
  **Hecho cuando:** Tasa de rojos falsos en 20 ejecuciones (objetivo propuesto: 0) y duración del trabajo

### K47 — Botón «Copiar para mi IA» en los ajustes
Estado en la cola: pendiente · desatendible: no · tamaño S.
- **B2-ia-04** (B2-ia). **Qué:** Botón «Copiar para mi IA» en los ajustes de la plaza: copia un texto fijo con la dirección del mundo / /llms.txt y los pasos para conectar un agente / con la confirmación en una región aria-live
  **De Oncyber:** frontend/features/docs/CopyPromptButton.tsx:14-22 texto para agente / :28-42 texto para contribuir / :62 copia el origen de la web / :78 iconos ocultos a lectores / :90 etiqueta con aria-live
  **Por qué es mejor:** Baja la fricción de pedirle a tu IA que entre: hoy un jugador tiene que saber qué es el puente MCP y con el botón copia una frase que su IA entiende. Es un componente pequeño y nace accesible
  **Aquí:** pieza features/copiar-para-ia/ (capa features: solo importa core / schema / feature; R-1: cada mundo la activa o no) con verbo spoken y aviso announce y camino sin gesto (packages/feature/src/index.ts:161-165) / montaje en apps/plaza/main.ts (raíz de composición de tools/layers.json:3) / depende de B2-ia-01 para la URL / prueba al estilo de test/accesible.test.ts
  **Coste:** medio día a un día · **Riesgo:** bajo: el texto es público y no lleva claves; no copiar la parte de contribuir que apunta a su repo
  **Hecho cuando:** una prueba comprueba que el texto copiado trae la URL del mundo y ninguna clave y que el aviso sale en el área de avisos

### K48 — Enlace a un punto del mundo (`?coords=`) para decir «ven aquí»; el servidor valida el punto
Estado en la cola: pendiente · desatendible: no · tamaño M.
- **B1b-04** (B1b-vivo). **Qué:** Enlace a un punto del mundo (?coords=x×y×z) para compartir «ven a este sitio»
  **De Oncyber:** frontend/features/lobby/useLobbyJourney.test.tsx:1035-1039 y frontend/features/landing-carousel/notFound.test.ts:9 (formato ?coords=1x2x3x0.5, solo vi pruebas); en vivo la URL de /welcome pasó de coords=0x2.72x38.43x-3.14 a 0x2.72x-6.83x0 al andar
  **Por qué es mejor:** Se puede mandar un punto exacto; no comprobé si nuestro motor ya tiene algo así (mirar antes de empezar)
  **Aquí:** packages/client (capa client de tools/layers.json) y apps/plaza/main.ts (composición): leer ?coords al entrar y ofrecer «Copiar enlace a este punto» en el Menú; NO reescribir la URL en cada paso; el cliente solo propone un punto de aparición y el servidor lo valida
  **Coste:** unas 6 horas · **Riesgo:** medio: nunca fiarse de la posición que manda un cliente (AGENTS.md, regla 4); campo opcional al final del mensaje de entrada (cambio aditivo de formato)
  **Hecho cuando:** prueba: entrar con coords fuera del suelo permitido y que el servidor lo corrija; con un punto válido aparecer a menos de 1 m

### K49 — Multitud animada por instancias con atlas de huesos y presupuesto por nivel
Estado en la cola: para Opus · desatendible: no · tamaño L.
- **A3-render-05** (A3-render). **Qué:** Multitud animada por instancias con atlas de huesos y presupuesto por nivel
  **De Oncyber:** frontend/features/lobby/webgpu/avatarCrowd.ts:35-45,415-416,444-450,485-507,585-590 / frontend/features/lobby/crowdAdmission.ts:8-30 / docs/lobby-scale.md:19-28,160-177
  **Por qué es mejor:** Ellos miden 10.000 instancias en 80 draws de avatar (según docs/lobby-scale.md:160-177, medido por ellos en un M5 Pro) y tienen un presupuesto con tope por tipo (256 / 16 / 32 / 3). Nuestra vía vat de packages/render/src/crowd.ts:1-5 solo la usa el banco y tiene un defecto de normales aceptado.
  **Aquí:** Llevar la pieza a la plaza sin tocar la simulación: packages/render/src/crowd.ts (capa render) detrás del nivel de calidad; presupuesto por nivel en packages/render/src/calidad.ts y limits.json:105-108 (baked_avatars: B 300-500, C 200, D 100, estimados); corregir las normales en reposo (crowd.ts:5).
  **Coste:** Una semana larga; medir primero en nivel C y D. · **Riesgo:** Alto: su lobby WebGPU está solo en dev (docs/webgpu-port.md:9-13); ni ellos ni nosotros medimos en móvil; límite de 8 buffers de vértices por pipeline (docs/webgpu-port.md:31); no copiar frustumCulled = false sin culling propio (avatarCrowd.ts:585-590).
  **Hecho cuando:** tools/medir-gente.mjs con CPU ×4 en perfil de nivel D: llamadas de dibujo y ms de CPU con 100 figuras frente al camino actual; después X1 en Quest y en móvil real; pasar baked_avatars de limits.json a «medido».

### K50 — Estados del mundo al construir (borrador, privado, publicado) y «Probar como visitante» antes de publicar
Estado en la cola: necesita aprobación (Pablo: toca lo que puede hacer cada rol, STD-052) · desatendible: no · tamaño L.
- **B1b-06** (B1b-vivo). **Qué:** Estados del mundo en el editor (Borrador, Privado, Publicado, Compartido) y botón Preview para probar como visitante
  **De Oncyber:** (captura del estudio) («Borrador», «Publicado», «Compartidos»); (captura del estudio) («Privado», «Preview»); frontend/pages/studio/index.tsx (existe; no leí sus líneas)
  **Por qué es mejor:** Oncyber deja probar lo hecho como visitante antes de publicar; nosotros construimos sobre el mundo vivo y no vi vista previa ni estados
  **Aquí:** apps/plaza (barra de construir; composición) y packages/server (mundo-zip.ts, PARTES; capa server): «Probar como visitante» sin guardar; el estado vive dentro de la carpeta del mundo (mundo.json), nunca fuera
  **Coste:** unos 4 días · **Riesgo:** medio: toca lo que cada rol puede hacer (STD-052): preguntar a Pablo antes
  **Hecho cuando:** un creador prueba y vuelve sin perder cambios; prueba de ida y vuelta del zip

### K51 — Alojar experiencias de terceros con puente aislado
Estado en la cola: necesita aprobación (Pablo: ¿alojamos experiencias de terceros?) · desatendible: no · tamaño L.
- **A1-05** (A1-arquitectura). **Qué:** Alojar experiencias de terceros con puente aislado: `sandbox` mínimo, permisos negados, canal con puerto y confianza por identidad de ventana (no por origen)
  **De Oncyber:** `frontend/features/content-host/security.ts:7` (sandbox), `:10-26` (permisos negados), `:33-56` (ventana de confianza), `EmbeddedExperience.tsx:257` (puerto), `:342` (nunca `postMessage("*")`), `:468-469`
  **Por qué es mejor:** Nuestro único marco hoy es el visor de documentos con `allow-same-origin` (`apps/plaza/documento.ts:93`) y no hay puente para código ajeno; si el motor va a alojar juegos de terceros (regla R-1: pieza reutilizable) conviene partir de un patrón ya probado
  **Aquí:** Nueva pieza en `features/web/` (capa `features`, `layers.json:17`) con `cliente.ts` y protocolo de nombre versionado (estilo `lobbyJourneyProtocol.ts:1`); `defineFeature` exige `spoken`, `announce` y `state.card`. Antes: decidir si queremos alojar terceros (no hay decisión en `DECISIONES.md`)
  **Coste:** 1–2 semanas · **Riesgo:** Superficie de ataque nueva (código ajeno), licencia del contenido, coste de revisión
  **Hecho cuando:** Página hostil de prueba que intenta `top.location`, `postMessage` con `*`, cámara y micrófono: ninguna funciona; ficha de seguridad escrita; un test por permiso negado

### K52 — Probar un revisor automático de PR como segunda lectura
Estado en la cola: necesita aprobación (Pablo: servicio externo) · desatendible: no · tamaño S.
- **B3-proceso-02** (B3-proceso). **Qué:** Probar un revisor automático de PR (CodeRabbit u otro) con instrucciones por ruta que traduzcan nuestras reglas (capas, bloque `<material>`, licencias, ruta accesible) como segunda lectura antes de Pablo
  **De Oncyber:** `.coderabbit.yaml:5-11` (perfil, revisión automática, sin borradores) y `.coderabbit.yaml:13-23` (instrucciones por ruta)
  **Por qué es mejor:** Hoy cada PR del motor lo revisa una sola persona (`CONTRIBUTING.md:47`; los 4 PR mirados por API llevan `APPROVED` de Pablo). En Oncyber 23 de 69 cuerpos de PR traen el resumen del bot (recuento propio por API) y sus reglas por ruta recuerdan lo que un LLM olvida (propiedad, secretos en `NEXT_PUBLIC_*`: `.coderabbit.yaml:13-23`). Cuántos comentarios del bot se aceptaron: no comprobado
  **Aquí:** `.coderabbit.yaml` nuevo en la raíz (no es un paquete: no entra en `tools/layers.json`) que repite las reglas de capas de `tools/layers.json`; instalar el servicio es cosa de Pablo
  **Coste:** S el fichero; el servicio puede costar dinero y envía el código a un tercero (el repo es público): decide Pablo (regla R-1: toca dinero). Precio: no comprobado · **Riesgo:** Ruido, o que revisor y autor sean modelos parecidos y acepten lo mismo; depender de un servicio externo
  **Hecho cuando:** En 20 PR: parte de los comentarios del bot que acaban en un cambio y defectos que halló y Pablo no había visto (umbral propuesto: al menos 1 de cada 5 útil; si no, se quita)

## Las que no abren fila

- **A1-06** — Spike: repartir una sala en varios hilos con memoria compartida y un solo escritor por actor → se suma a la fila **M10**.
- **A2-07** — Reconexión automática con espera creciente, que reutiliza la identidad de invitado y no insiste si el servidor dice «no reconectes» → se suma a la fila **U1**. (la verificación la sacó de fila propia: Duplica U1 (docs/BACKLOG.md:96): «…y reconexión cuando se cae el socket», pendiente y desatendible «sí», con detalle en :1484-1494. El estudio comprueba que apps/plaza/main.ts:252,880 dicen que no reconecta, pero no busca en el BACKLOG. Abrir otra fila M «no desatendible» contradice U1. Lo nuevo se pasa al detalle de U1: reutilizar la identidad (packages/client/src/index.ts:268-272), no insistir si el servidor lo prohíbe (LobbyConnection.ts:54,66) y la prueba e2e de cortar el socket y seguir jugando sin recargar.)
- **A2-11** — Cola de «pido la palabra» y acciones de moderación del escenario de voz → aparcada: la verificación la redujo a una cola de peticiones con tope; el escenario y su moderación ya existen. Sin pedido de nadie, no entra.
- **A3-render-09** — Método de transición entre mundos para cuando se haga F2 (presupuesto de triángulos, reutilizar teselas, medir «Atrás») → se suma a la fila **F2**.
- **A3-render-11** — Medir en móviles reales (X1 también para móvil): la laguna que tienen los dos → se suma a la fila **X5**.
- **A4-datos-01** — Escalón de texturas comprimidas en la GPU (KTX2) generado al subir un modelo y elegido por capacidad del aparato → se suma a la fila **M21**.
- **B1-02** — Primer minuto guiado en la primera visita: consejos con imagen durante la carga y una línea de gestos que no se oculte en móvil → aparcada: la revisión vio que Oncyber no lo hace: su componente de consejos que rotan no lo monta nadie, solo una ventana de ayuda. La idea del primer minuto guiado es nuestra; si se quiere, va en U1 (pantalla de carga).
- **B1-08** — Puerta de entrada mínima para quien llega sin saber adónde ir: nombre del mundo, una frase, «Entrar» y el avatar, antes del primer dibujo (no copiar su recibidor de 3.533 líneas) → aparcada: una puerta con «Entrar» antes del mundo añade un clic a todo el que llega. Lo que pide ya lo cubren U1 (la pantalla de carga dice qué carga), la pista de cómo andar (B1b-01) y W1 (la plaza de entrada); solo si Pablo la pide.
- **B1b-02** — Página de «no encontrado» y estado de «no llego al servidor» con motivo y botón Reintentar → se suma a la fila **U1**.
- **B1b-05** — Buscador de mundos dentro del mundo y selección del equipo en la página de error → aparcada: el buscador necesita un directorio de mundos, y eso es de la plataforma (numinia.com), no del motor: el motor no sabe qué mundos hay. Además, la revisión marcó el descubrimiento como comparación no 1:1.
- **B1b-07** — Galería de plantillas con vista previa antes de crear un mundo (298 en local, «Usar plantilla», gratis) → aparcada: crear un mundo desde una plantilla pasa en la plataforma (numinia.com), no en el motor. Si la plataforma hace la galería, el motor le puede dar una captura por plantilla.
- **B2-ia-07** — Un skill de repo mínimo para agentes externos: .claude/skills/extender/SKILL.md de 40 líneas o menos que solo apunta a la receta de docs/EXTENDER.md:7-26 y a AGENTS.md → aparcada: un skill dentro del repositorio para agentes de fuera: lo que se enseña a las IAs se decide en la Suma, no aquí.
- **B3-proceso-07** — Que cada fila nueva del backlog lleve una línea `Hecho cuando:` con el comando o la prueba que lo demuestra, y que el diario cierre la fila contra esa línea → aparcada: «Hecho cuando» obligatorio en cada fila nueva: ya es costumbre (61 «Hecho cuando» en el backlog); lo nuevo sería solo un aviso en `tools/auto.sh start`, y eso cambia el procedimiento de `AGENTS.md`, que es copia de la Suma: va como propuesta a la Suma.
- **B3-proceso-09** — Un gancho local `pre-push` que corra las puertas rápidas y avise (con salida de emergencia documentada), puesto por `tools/auto.sh start` → aparcada: gancho `pre-push` con `tsc`: de los 24 rojos recientes de `gates` habría parado 5 (fallos de tipos en ramas de PR; los otros 19 son un mismo incidente del 12-11). El turno no empuja nunca, así que solo cambiaría cómo empuja Pablo; mejor que lo decida él.
