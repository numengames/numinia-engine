# Notas, capacidad a capacidad: Oncyber frente a nuestro motor

Escala 1–10 igual para los dos; «Mejor» es el que puntúa más (o empate); «Confianza» dice si la nota sale de una medida o captura propia (alta), de leer código y documentos (media) o de indicios (baja). Cada nota trae aquí su primera cita; las rutas de Oncyber son de <https://github.com/oncyberio/oncyber/tree/29e21ede0702b7bfc5f9c661fbe38ad371cc27f4>. Resumen y método: [`README.md`](README.md).

## A1-arquitectura — 22 capacidades · media Oncyber 6,3 · media nuestra 6,9 · mejor Oncyber 6 / nosotros 12 / empate 3

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Mapa del repositorio y fronteras entre módulos | 5 | 8 | numinia | media | `pnpm-workspace.yaml:1-6` | `tools/layers.json:4-16` |
| Reglas de capas y herramienta que las hace cumplir | 3 | 8 | numinia | media | — | `tools/layers.json:2-17` |
| Contratos compartidos cliente/servidor | 7 | 8 | numinia | media | `multiplayer/protocol/lobby-v2.js:4` | `AGENTS.md:73` |
| Interfaz ↔ motor 3D (React ↔ three en Oncyber; DOM ↔ render en nosotros) | 5 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/context/WorldProvider.tsx:8,13-19` | `tools/layers.json:10,12` |
| Página ↔ servidor: API/RPC y validación de entrada | 8 | 6 | oncyber | media | `frontend/utils/rpc/server.ts:46` | `agentes-http.ts:40-43` |
| Servidor de tiempo real ↔ resto del sistema | 7 | 7 | empate | media | `multiplayer/src/world/server.ts:161` | `packages/server/src/server.ts:373-432` |
| Mundos ajenos ↔ anfitrión (puente de mensajes) | 8 | 5 | oncyber | media | `security.ts:7` | `apps/plaza/espejo-embed.ts:1,23` |
| Autenticación, sesiones y autorización | 7 | 6 | oncyber | baja | `frontend/utils/middlewares/authMiddleware.ts:73` | `packages/server/src/main.ts:11-12` |
| Secretos y configuración | 6 | 8 | numinia | media | — | `packages/server/src/main.ts:11-12` |
| CSRF y CORS | 7 | 7 | empate | media | `authMiddleware.ts:28` | `packages/server/src/subidas.ts:31` |
| SSRF: salidas de red del servidor | 8 | 5 | oncyber | media | `.github/workflows/security-regression.yml:29` | `features/web/feature.ts:149-163` |
| Cabeceras de seguridad (HSTS, nosniff, referrer, frame-ancestors) | 6 | 4 | oncyber | media | `frontend/next.config.js:263` | `packages/server/src/pagina.ts:119` |
| Dónde corre cada pieza (contenedores, regiones, coste, terceros) | 6 | 7 | numinia | media | `frontend/vercel.json:2` | `.github/workflows/publicar-motor.yml:27,29,40` |
| Escala del servidor de tiempo real (hilos, máquinas, caída del anfitrión) | 7 | 6 | oncyber | media | `multiplayer/src/world/server.ts:161` | `AGENTS.md:83,87` |
| Persistencia de un mundo (portable, restaurable) | 5 | 7 | numinia | media | `docs/space-export.md:8-10` | `packages/server/src/datos.ts:2-5,14` |
| Datos de plataforma: cuentas, catálogo y búsqueda entre mundos | 7 | n/a | n/a | baja | `docs/destinations-firestore-schema.md:1-14` | `packages/server/src/server.ts:422` |
| Observabilidad y métricas | 5 | 8 | numinia | media | `multiplayer/src/world/server.ts:500` | `packages/server/src/metrics.ts:17-23,45-50` |
| Arranque local reproducible | 7 | 8 | numinia | media | `local-dev/README.md:3,11` | `package.json:21` |
| Dependencias, versiones fijadas y licencias | 5 | 7 | numinia | media | `.github/workflows/security-regression.yml:28` | `package.json:46-53,62-67` |
| Máquinas de estado visibles y lógica pura testeable | 7 | 7 | empate | media | `ExperienceShell.tsx:196` | `AGENTS.md:73` |
| Documentación de arquitectura | 7 | 8 | numinia | media | `docs/lobby-world-v2.md:238-252` | `AGENTS.md:19` |
| Sacar un mundo del sistema y volver a levantarlo | 5 | 8 | numinia | media | `docs/space-export.md:3-6` | `AGENTS.md:92-96` |

## A2-red — 25 capacidades · media Oncyber 7,0 · media nuestra 5,9 · mejor Oncyber 14 / nosotros 9 / empate 2

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Área de interés y presupuesto por visitante | 8 | 7 | oncyber | media | `multiplayer/src/world/interest.ts:2-4` | `packages/net/src/index.ts:135-140` |
| Cadencia por prioridad (bandas) | 8 | 3 | oncyber | alta | `multiplayer/src/world/gateway.ts:272-273` | `packages/instance/src/index.ts:580-590` |
| Formato de cable: bytes por avatar y por segundo | 7 | 8 | numinia | alta | `multiplayer/protocol/lobby-v2.js:7-10` | `packages/net/src/index.ts:264-268` |
| Autoridad del servidor y validación del movimiento | 7 | 8 | numinia | media | `multiplayer/protocol/movement.js:3` | `packages/net/src/index.ts:351-355` |
| Predicción local y reconciliación | 7 | 8 | numinia | media | `frontend/features/lobby/LobbyInputPrediction.ts:20-93` | `packages/client/src/index.ts:146-151` |
| Interpolación de los demás | 8 | 6 | oncyber | alta | `frontend/features/lobby/LobbyMotionStore.ts:382-402` | `packages/client/src/index.ts:16-18` |
| WebSocket | 8 | 7 | oncyber | media | `multiplayer/src/world/worker.ts:14` | `packages/server/src/server.ts:148-150` |
| WebTransport y caída de uno a otro | 6 | 3 | oncyber | alta | `multiplayer/src/transport/webtransport.ts:40-46` | `limits.json:260` |
| Hilos y memoria compartida | 8 | 4 | oncyber | alta | `multiplayer/src/world/shared.ts:2` | `docs/BACKLOG.md:914-917` |
| Capacidad medida por servidor | 7 | 6 | oncyber | media | `docs/lobby-world-v2.md:240-244` | `packages/server/src/server.ts:68` |
| Admisión: billetes y cupos | 7 | 7 | empate | media | `multiplayer/src/world/worker.ts:29,66-78` | `packages/instance/src/index.ts:407-432` |
| Límites de ritmo y flood | 8 | 6 | oncyber | media | `multiplayer/src/world/worker.ts:60-61` | `packages/net/src/index.ts:465` |
| Clientes lentos y contrapresión | 8 | 3 | oncyber | media | `multiplayer/src/world/gateway.ts:701-708` | `packages/net/src/index.ts:593-606` |
| Reconexión | 7 | 3 | oncyber | alta | `frontend/features/lobby/LobbyConnection.ts:48-66` | `apps/plaza/main.ts:252` |
| Voz por cercanía: tope y elección de voces | 6 | 7 | numinia | media | `multiplayer/src/world/gateway.ts:497-511` | `packages/net/src/voz.ts:20-25` |
| Transporte de la voz: relé, P2P, SFU | 5 | 5 | empate | baja | `docs/voice-large-events-sfu.md:1-62` | `packages/net/src/voz.ts:1-25` |
| Escenario y moderación de la voz | 7 | 6 | oncyber | media | `multiplayer/src/world/stage.ts:15-18` | `packages/net/src/voz.ts:16` |
| Chat: alcance y límites | 6 | 7 | numinia | media | `multiplayer/src/rooms/crowd/index.ts:106-124` | `features/chat/feature.ts:8-19` |
| Moderación: silenciar / bloquear / denunciar / echar | 6 | 7 | numinia | media | `multiplayer/src/rooms/crowd/index.ts:30-33` | `packages/server/src/roles-mundo.ts:1-14` |
| Grupos y viajar juntos entre espacios | 7 | 3 | oncyber | media | `docs/lobby-party-identity.md:9-13` | `docs/BACKLOG.md:802-805` |
| Presencia y regiones | 6 | 4 | oncyber | baja | `docs/lobby-party-identity.md:7` | `features/chat/feature.ts:12-13` |
| Pruebas de carga: método y honestidad | 7 | 8 | numinia | media | `multiplayer/loadtest/world.cjs:222` | `tools/swarm.sh:1-31` |
| Orígenes e identidad de red | 7 | 5 | oncyber | media | `multiplayer/src/world/worker.ts:15-16` | `packages/server/src/server.ts:461-466` |
| Tamaños máximos y validación de formato | 7 | 8 | numinia | media | `multiplayer/src/world/worker.ts:14` | `packages/net/src/index.ts:465` |
| Determinismo del movimiento compartido | 6 | 8 | numinia | alta | `multiplayer/protocol/movement.js:5` | `AGENTS.md:73` |

## A3-render — 20 capacidades · media Oncyber 5,2 · media nuestra 6,5 · mejor Oncyber 4 / nosotros 15 / empate 1

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Backend gráfico (WebGPU con caída a WebGL2) y cómo se elige | 6 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/three/renderer.js:37-55` | `packages/render/src/index.ts:165-176` |
| Pintar solo cuando algo cambia | 7 | 6 | oncyber | media | `frontend/components/_3DExhibit-v2/three/utils/renderDemand.js:1-29` | `packages/render/src/power.ts:86-88,107-113` |
| Gobernador de resolución y de cuadros | 7 | 8 | numinia | media | `frontend/components/_3DExhibit-v2/three/utils/frameBudget.js:96-164` | `packages/render/src/power.ts:30-34,46-55,141-178` |
| Niveles de calidad y decisión por capacidad del aparato | 5 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/three/constants.js:241-263` | `packages/render/src/calidad.ts:3-54,99-106` |
| Luz, sombras y posproceso | 5 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/three/factory/lighting/wrapper.js:43,116-123,232,262-264` | `packages/render/src/entorno.ts:1-4,73,243,302,318-333` |
| Multitudes de avatares | 7 | 5 | oncyber | media | `frontend/features/lobby/webgpu/avatarCrowd.ts:35-45,415-416,444-450,485-507,585-590` | `packages/render/src/crowd.ts:1-5` |
| Avatares VRM | 7 | 7 | empate | media | `frontend/components/_3DExhibit-v2/three/factory/player/instanceavatarvrm/index.js:344-359` | `packages/render/src/avatares-politica.ts:5,10,16-21,28` |
| Carga del mundo (orden, texturas y afinado) | 8 | 7 | oncyber | media | `frontend/components/_3DExhibit-v2/three/utils/roomModelSource.js:22-57` | `packages/render/src/carga-orden.ts:1-38` |
| Transiciones entre espacios | 7 | 3 | oncyber | media | `frontend/components/_3DExhibit-v2/three/utils/lobbyWorldDeparture.ts:497-500,556-559,634,704-717` | `docs/BACKLOG.md:145,207` |
| Tamaño de lo que se descarga antes de la primera imagen | 4 | 8 | numinia | media | `docs/plans/template-compression.md:1-80` | `limits.json:101` |
| Controles táctiles | 6 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/ui/MobileControls.tsx:118-126,205-211` | `apps/plaza/movil.ts:1-6,52,62-65,85-94,149-153,215-230` |
| Calor y batería | 3 | 6 | numinia | media | `frontend/features/lobby/destinationWarmup.ts:34-36,56` | `packages/render/src/power.ts:20,86-88` |
| Pestaña oculta | 4 | 6 | numinia | media | `frontend/components/_3DExhibit-v2/three/utils/renderDemandGate.js:369` | `apps/plaza/main.ts:655,876-877,925-931` |
| VR: entrar | 6 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/three/world3D.js:593-688` | `packages/render/src/vr.ts:1-11,27-29` |
| VR: moverse, girar y confort | 4 | 6 | numinia | media | `frontend/components/_3DExhibit-v2/three/camera/controls/vrcontrols/index.js:79-85,249-257,271-300` | `packages/render/src/vr.ts:53-62,107` |
| VR: mandos y manos | 5 | 7 | numinia | media | `frontend/components/_3DExhibit-v2/three/camera/controls/vrcontrols/xrcontrollerfactory.js:4,29-46` | `packages/render/src/manos.ts:1-9,61-70,99` |
| VR: menús y texto | 3 | 6 | numinia | baja | `frontend/components/_3DExhibit-v2/three/utils/ui.js:20-22` | `packages/render/src/vr.ts:1-11` |
| VR: rendimiento en visor | 4 | 6 | numinia | media | `frontend/components/_3DExhibit-v2/three/world3D.js:593-688` | `packages/render/src/rendimiento-xr.ts:12-61` |
| AR (realidad aumentada en teléfono o visor) | 1 | 6 | numinia | alta | — | `packages/render/src/ar.ts:1-13,18-21,36,45-49,199,213,247-249` |
| Cómo miden el rendimiento | 6 | 8 | numinia | media | `docs/lobby-scale.md:153-155,160-177,193-194` | `packages/render/src/medidor-vivo.ts:13,17,37-74,139-187` |

## A4-datos — 26 capacidades · media Oncyber 5,7 · media nuestra 6,1 · mejor Oncyber 7 / nosotros 13 / empate 6

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Modelo de datos del espacio o mundo: esquema y versión | 5 | 7 | numinia | media | `types/experience.d.ts:166-215,241-260` | `packages/server/src/mundo-carpeta.ts:27` |
| Validación de las escrituras al modelo | 6 | 7 | numinia | media | `frontend/pages/api/_v2/exhibit/update.ts:13-23` | `packages/schema/src/index.ts:52` |
| Almacenamiento del mundo (dónde y cómo se guarda) | 7 | 7 | empate | media | `frontend/pages/api/_v2/exhibit/update.ts:206` | `packages/server/src/datos.ts:2-5,14` |
| Copias de seguridad y recuperación | 4 | 5 | numinia | media | `frontend/pages/api/_v2/exhibit/snapshot.ts:8,13` | `packages/server/src/mundo-zip.ts:22,44,204` |
| Exportar un mundo entero | 5 | 7 | numinia | alta | `docs/space-export.md:3,20,29-32,69` | `packages/server/src/mundo-zip.ts:1-4,40-50` |
| Importar un mundo entero | 3 | 7 | numinia | media | `scripts/world-cli.mjs:22-23` | `packages/server/src/mundo-zip.ts:3,11,22` |
| Direccionamiento por contenido (CID de IPFS frente a `/a/<sha256>`) | 6 | 8 | numinia | media | `frontend/features/studio/EditWorldMenu/AddAsset/Upload/utils.ts:208` | `packages/server/src/subidas.ts:6-7` |
| Permanencia de los ficheros | 5 | 5 | empate | baja | `docs/media/museum-of-checks-repair.md:11` | `packages/server/src/mundo-zip.ts:4` |
| Optimizar modelos 3D (GLB) | 7 | 7 | empate | media | `cloud-functions/functions/src/https/optimize_v2_ipfs/optimizeGLTF.ts:72-79` | `packages/server/src/optimizar.ts:4-5,35` |
| Texturas e imágenes | 6 | 7 | numinia | media | `frontend/features/studio/EditWorldMenu/AddAsset/Upload/utils.ts:9` | `packages/server/src/optimizar.ts:15,20,51` |
| Texturas comprimidas en la GPU (KTX2) | 7 | 4 | oncyber | media | `cloud-functions/functions/src/https/optimize_v2_ipfs/optimizeGLTF.ts:132-134` | `packages/server/src/optimizar.ts:17-18` |
| VRM: validación y optimización | 6 | 5 | oncyber | media | `cloud-functions/functions/src/https/vrmopti_ipfs/index.ts:5,21` | `packages/server/src/vrm.ts:6-7,54` |
| Límites de subida publicados y medidos | 4 | 8 | numinia | media | `frontend/features/studio/EditWorldMenu/AddAsset/Upload/utils.ts:9,11` | `limits.json:171-172,192-193,203-205` |
| Creación en el navegador (Studio frente a nuestro constructor) | 7 | 6 | oncyber | baja | `frontend/features/studio/services/ExhibitStore.ts:16,143` | `apps/plaza/constructor.ts:1-14` |
| Edición por línea de comandos y por agentes de IA | 6 | 7 | numinia | media | `scripts/world-cli.mjs:15-16,22-23` | `tools/mcp-mundo.ts:1-6` |
| Lógica y scripts de mundo | 4 | 6 | numinia | media | `frontend/features/worldMods/README.md:1,7,20,33` | `packages/server/src/apps.ts:3,40-46` |
| Plantillas de mundo o espacio | 6 | 6 | empate | baja | `frontend/pages/api/_v2/exhibit/create.ts:7,36-41` | `packages/server/src/mundo-carpeta.ts:34-35` |
| Imágenes, vídeo y audio propios | 6 | 6 | empate | media | `frontend/utils/media/mediaUploader.ts:33,201` | `packages/net/src/ficheros.ts:18` |
| NFT y medios de terceros | 6 | 3 | oncyber | media | `types/experience.d.ts:243` | `packages/server/src/cadena.ts:1` |
| Contenido embebido (juegos y apps externas) | 6 | 5 | oncyber | baja | `docs/content-host.md:22,29-30,49-50,186` | `docs/extender/apps.md:1` |
| Avatares de usuario (subida de VRM, avatares NFT) | 6 | 7 | numinia | media | `frontend/pages/api/_v2/vrm/updateVrm.ts:21` | `docs/BACKLOG.md:139` |
| Propiedad y edición (quién puede cambiar el mundo) | 7 | 7 | empate | media | `frontend/pages/api/_v2/exhibit/update.ts:13-44` | `packages/server/src/roles-mundo.ts:2-6` |
| Acceso de visitantes (clave, fecha, aforo, NFT, anónimos) | 7 | 5 | oncyber | media | `types/experience.d.ts:241-256` | `packages/server/src/pase.ts:2` |
| SEO, sitemap, perfiles y páginas públicas | 7 | 4 | oncyber | media | `docs/seo.md:20,35,36` | `packages/server/src/pagina.ts:8-10` |
| IA en la creación (GPTInput, Whisper) | 5 | 6 | numinia | media | `frontend/features/ai/components/GPTInput/index.tsx:22` | `AGENTS.md:101` |
| Licencias del contenido y créditos | 5 | 7 | numinia | media | `THIRD_PARTY_NOTICES.md:3,11-12` | `packages/server/src/apps.ts:17-18` |

## B1-ux — 19 capacidades · media Oncyber 6,7 · media nuestra 6,1 · mejor Oncyber 9 / nosotros 5 / empate 5

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Primera impresión y propuesta (¿se entiende en 10 s?) *(no cuenta en el total: misma capacidad que «Primera impresión y propuesta (¿se entiende en 10 s?)» (B1b-vivo), que es la que cuenta)* | 7 | 4 | oncyber | baja | `docs/brand/README.md:3` | `apps/plaza/index.html:233` |
| Tiempo y peso hasta ver algo *(no cuenta en el total: misma capacidad que «Tiempo y peso hasta ver algo» (B1b-vivo), que es la que cuenta)* | 5 | 6 | numinia | baja | — | `AGENTS.md:84` |
| Acción principal y camino para entrar | 8 | 5 | oncyber | media | `frontend/features/landing-carousel/galleryFlow.test.tsx:379-392` | `docs/extender/teclas.md:10` |
| Bienvenida y onboarding | 6 | 5 | oncyber | media | `frontend/components/_3DExhibit-v2/ui/Menu/D_Menu/InfoSection/Tips.tsx:6-57` | `apps/plaza/main.ts:323` |
| Controles PC *(no cuenta en el total: misma capacidad que «Controles PC» (B1b-vivo), que es la que cuenta)* | 7 | 8 | numinia | media | `docs/KEYBOARD-NAVIGATION.md:3` | `docs/extender/teclas.md:7-13` |
| Controles móvil *(no cuenta en el total: misma capacidad que «Controles móvil» (B1b-vivo), que es la que cuenta)* | 6 | 7 | numinia | baja | `frontend/components/_3DExhibit-v2/ui/Menu/M_Menu/Joystick.tsx:22` | `apps/plaza/movil.ts:85-89` |
| Interfaz dentro del mundo *(no cuenta en el total: misma capacidad que «Interfaz dentro del mundo» (B1b-vivo), que es la que cuenta)* | 7 | 7 | empate | baja | `frontend/components/_3DExhibit-v2/ui/Help.tsx:8-18` | `apps/plaza/soltar.ts:102` |
| Encontrarse con gente *(no cuenta en el total: misma capacidad que «Encontrarse con gente» (B1b-vivo), que es la que cuenta)* | 7 | 7 | empate | baja | `docs/lobby-world-v2.md:240` | `docs/extender/teclas.md:19` |
| Viajar entre espacios y transiciones | 8 | 6 | oncyber | baja | `docs/travel-animations.md:14-17` | `apps/plaza/ciudad.ts:2` |
| Carga y error (404) *(no cuenta en el total: misma capacidad que «Carga y error (404)» (B1b-vivo), que es la que cuenta)* | 7 | 6 | oncyber | media | `frontend/features/landing-carousel/NotFoundPage.tsx:5-19` | `apps/plaza/carga.ts:34` |
| Textos y voz de marca | 7 | 6 | oncyber | baja | — | `apps/plaza/guia.ts:1` |
| Diseño visual y coherencia *(no cuenta en el total: misma capacidad que «Diseño visual y coherencia» (B1b-vivo), que es la que cuenta)* | 8 | 7 | oncyber | baja | `docs/brand/README.md:70-71` | `apps/plaza/index.html:28-29` |
| Accesibilidad visible *(no cuenta en el total: misma capacidad que «Accesibilidad visible» (B1b-vivo), que es la que cuenta)* | 6 | 6 | empate | baja | `docs/feedback.md:48` | `apps/plaza/menu-ajustes-ui.ts:105` |
| Idiomas | 7 | 5 | oncyber | alta | `frontend/locales/index.ts:1-15` | `packages/feature/src/idioma.ts:8-9` |
| Descubrimiento de contenido *(no cuenta en el total: misma capacidad que «Descubrimiento de contenido» (B1b-vivo), que es la que cuenta)* | 8 | 4 | oncyber | baja | — | `apps/plaza/mapa.ts:1-2` |
| Rendimiento percibido en móvil *(no cuenta en el total: misma capacidad que «Rendimiento percibido en móvil» (B1b-vivo), que es la que cuenta)* | 5 | 7 | numinia | media | `docs/benchmarks/render-on-demand.md:3-5` | `apps/plaza/perfil-aparato.ts:1-3` |
| VR desde la persona *(no cuenta en el total: misma capacidad que «VR desde la persona» (B1b-vivo), que es la que cuenta)* | 5 | 6 | numinia | baja | `frontend/components/_3DExhibit-v2/ui/ControlPanel/Modals/Extra.tsx:152-156` | `apps/plaza/boton-listo.ts:1` |
| Avisos y errores dentro de la interfaz | 7 | 7 | empate | media | `docs/feedback.md:6` | `apps/plaza/avisos.ts:1` |
| Avatar: elegir y subir el propio *(no cuenta en el total: misma capacidad que «Avatar: elegir y subir el propio» (B1b-vivo), que es la que cuenta)* | 7 | 7 | empate | baja | `frontend/locales/en/index.json:286` | `apps/plaza/avatar.ts:107` |

## B1b-vivo — 20 capacidades · media Oncyber 6,0 · media nuestra 6,1 · mejor Oncyber 5 / nosotros 8 / empate 7

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Primera impresión y propuesta (¿se entiende en 10 s?) | 7 | 5 | oncyber | media | — | — |
| Tiempo y peso hasta ver algo | 6 | 6 | empate | media | — | — |
| Bienvenida y onboarding *(no cuenta en el total: misma capacidad que «Bienvenida y onboarding» (B1-ux), que es la que cuenta)* | 7 | 5 | oncyber | baja | `frontend/locales/en/index.json:321` | `apps/plaza/movil.ts:261-270` |
| Controles PC | 7 | 8 | numinia | media | — | — |
| Controles móvil | 6 | 7 | numinia | media | — | — |
| Interfaz dentro del mundo | 7 | 7 | empate | media | — | — |
| Encontrarse con gente | 7 | 8 | numinia | media | `frontend/features/lobby/LobbyChat.tsx:1240` | — |
| Carga y error (404) | 8 | 5 | oncyber | media | `frontend/features/landing-carousel/NotFoundPage.tsx:13-14` | — |
| Diseño visual y coherencia | 8 | 7 | oncyber | media | — | — |
| Accesibilidad visible | 5 | 7 | numinia | media | — | — |
| Idiomas *(no cuenta en el total: misma capacidad que «Idiomas» (B1-ux), que es la que cuenta)* | 6 | 6 | empate | media | `frontend/features/lobby/Lobby.tsx:1166` | — |
| Descubrimiento de contenido *(no es 1:1: solo uno de los dos lo persigue)* | 7 | 3 | oncyber | baja | `frontend/features/content-host/NativeExperienceChrome.test.tsx:307-337` | — |
| Rendimiento percibido en móvil | 5 | 7 | numinia | media | — | `packages/render/src/power.ts:86-88` |
| VR desde la persona | 5 | 5 | empate | baja | `frontend/components/_3DExhibit-v2/ui/ControlPanel/Modals/Extra.tsx:152-154` | `apps/plaza/index.html:253` |
| Avatar: elegir y subir el propio | 7 | 7 | empate | baja | — | — |
| Pintado en reposo (llamadas de dibujo por segundo, quieto frente a andando) | 3 | 3 | empate | media | — | `packages/render/src/power.ts:86-88` |
| Recorrido solo con teclado (Tab) | 3 | 5 | numinia | media | — | `apps/plaza/gente.ts:87` |
| Tamaño de los botones táctiles | 5 | 7 | numinia | alta | — | — |
| Entrada de una IA con navegador (bloqueo por User-Agent) *(no es 1:1: solo uno de los dos lo persigue)* | 3 | 7 | numinia | media | `frontend/middleware.ts:33-34` | — |
| Crear un mundo (Studio de Oncyber frente a modo construir) | 7 | 7 | empate | baja | — | — |

## B2-ia — 19 capacidades · media Oncyber 5,0 · media nuestra 6,9 · mejor Oncyber 4 / nosotros 12 / empate 3

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Documentación pública servida a máquinas (llms.txt / llms-full.txt / .md por página) | 7 | 7 | empate | media | `frontend/next.config.js:392-403` | `test/describe.test.ts:6-10` |
| Sitemap / robots para IA / datos estructurados (JSON-LD) de las páginas públicas | 8 | 5 | oncyber | media | `docs/seo.md:11-20` | — |
| AGENTS.md / mapa del repo / README por paquete | 7 | 8 | numinia | alta | `AGENTS.md:14-43` | `AGENTS.md:10-41` |
| Errores que dicen cómo arreglarse | 5 | 8 | numinia | media | `frontend/pages/api/_v2/cli/exchange.ts:30` | `packages/core/src/index.ts:47-48` |
| Skills y flujo para agentes que programan el repo | 5 | 7 | numinia | media | `.claude/skills/ralph/prd.json:2-3` | `AGENTS.md:133-149` |
| CLI y acceso programático para quien edita un mundo | 6 | 8 | numinia | media | `scripts/world-cli.mjs:265` | `packages/cli/README.md:1-10` |
| IA que ayuda a construir desde el editor (caja de texto o voz) | 4 | 6 | numinia | media | `frontend/pages/api/_v2/ai/getIntent.ts:142` | `packages/agent/src/mente.ts:1-12` |
| IAs que viven en el mundo (cuerpo / verbos / topes) *(no es 1:1: solo uno de los dos lo persigue)* | 1 | 8 | numinia | media | `frontend/pages/api/_v2/ai/getScript.ts:4-12` | `packages/agent/README.md:3-16` |
| Nota para IAs de cada mundo (qué construir / estilo / qué no tocar) *(no es 1:1: solo uno de los dos lo persigue)* | 2 | 8 | numinia | media | `frontend/components/seo/SpaceSummary.tsx:43-75` | `plantillas/taller/aventura/LEEME-IA.md:1-8` |
| Botón «copiar para IA» (de la persona a su agente) | 6 | 2 | oncyber | media | `frontend/features/docs/CopyPromptButton.tsx:14-22` | `packages/server/src/server.ts:409-414` |
| Percepción en texto y verbos simples para un agente que juega *(no es 1:1: solo uno de los dos lo persigue)* | 1 | 8 | numinia | alta | `frontend/content/docs/multiplayer.md:30` | `packages/agent/src/mcp-mundo.ts:400-560` |
| Texto no fiable fuera de las instrucciones y sin claves de administrador *(no es 1:1: solo uno de los dos lo persigue)* | 4 | 8 | numinia | media | `frontend/pages/api/_v2/ai/getIntent.ts:146` | `packages/agent/src/index.ts:161` |
| Estado de la pantalla legible por máquinas (data-machine / data-state) *(no cuenta en el total: misma capacidad que «Máquinas de estado y señales legibles por pruebas y agentes» (B3-proceso), que es la que cuenta)* | 7 | 5 | oncyber | media | `docs/state-machines.md:9-16` | `apps/plaza/main.ts:1050` |
| Navegación con teclado | 5 | 8 | numinia | media | `docs/KEYBOARD-NAVIGATION.md:3` | `docs/extender/teclas.md:3-5` |
| Lectores de pantalla / ARIA / avisos (role=alert / regiones vivas) | 6 | 7 | empate | baja | `frontend/features/lobby/AvatarCarousel.tsx:657-658` | `apps/plaza/index.html:246` |
| Camino accesible obligatorio por cada verbo (spoken / announce / card) *(no es 1:1: solo uno de los dos lo persigue)* | 3 | 8 | numinia | alta | — | `packages/feature/src/index.ts:7-9` |
| Traducciones de la interfaz y de los textos | 7 | 6 | oncyber | media | `frontend/locales/README.md:3` | `packages/feature/src/idioma.ts:1-6` |
| Superficie HTTP del servidor para máquinas (estado / manifiesto / rutas) | n/a | 8 | numinia | media | `AGENTS.md:35` | `packages/server/src/server.ts:368-417` |
| Formato de contenido del mundo que una máquina puede validar | 6 | 7 | empate | media | `frontend/utils/worldContent/componentSchemas.ts:32-107` | `docs/extender/puertas-botones-y-cosas-que-se-cogen.md:27-34` |

## B3-proceso — 26 capacidades · media Oncyber 5,8 · media nuestra 7,0 · mejor Oncyber 4 / nosotros 18 / empate 4

| Capacidad | Oncyber | Nosotros | Mejor | Confianza | Primera evidencia Oncyber | Primera evidencia nuestra |
|---|---|---|---|---|---|---|
| Cantidad y forma de las pruebas unitarias | 7 | 8 | numinia | media | `frontend/jest.config.js:1-34` | `package.json:12` |
| Pruebas en navegador real (e2e) | 4 | 7 | numinia | media | `CONTRIBUTING.md:65` | `tools/auto.sh:46-68` |
| Pruebas de servidor en tiempo real y de carga | 7 | 8 | numinia | media | `multiplayer/package.json:12,22-28` | `tools/gates.mjs:45-61` |
| CI en cada PR: qué corre, cuánto tarda, qué bloquea | 7 | 7 | empate | media | `.github/workflows/frontend.yml:37-89` | `.github/workflows/gates.yml:18-47` |
| Qué bloquea de verdad: revisión humana y protección de rama | 4 | 7 | numinia | media | — | `CONTRIBUTING.md:47` |
| Ganchos de git (pre-commit / pre-push) | 6 | 3 | oncyber | alta | `.husky/format-staged.mjs:12` | `AGENTS.md:76` |
| Bot de revisión de PR (CodeRabbit) | 6 | 2 | oncyber | media | `.coderabbit.yaml:5-11` | `CONTRIBUTING.md:47` |
| Rigor de TypeScript | 4 | 7 | numinia | alta | `frontend/tsconfig.json:7-10` | `tsconfig.json:8` |
| Trinquete de errores conocidos | 7 | 7 | empate | media | `frontend/scripts/type-ratchet.mjs:2-20` | `tools/tipos.ts:1-14` |
| Tamaño y forma de los ficheros | 4 | 6 | numinia | media | — | — |
| Duplicación e higiene (TODO, trazas, escapes) | 4 | 7 | numinia | media | — | `AGENTS.md:61` |
| Bancos de rendimiento y cómo se publican | 6 | 8 | numinia | media | `docs/lobby-world-v2.md:232-236` | `limits.json:5` |
| Honestidad sobre lo que no se midió | 7 | 8 | numinia | media | `docs/lobby-world-v2.md:252-253` | `test/limits.test.ts:56` |
| Regresión de rendimiento automática en CI | 6 | 8 | numinia | media | `.github/workflows/lobby-world.yml:27-35` | `tools/ci-gates.mjs:1-13,22,76-77` |
| Planes y diseño escrito | 6 | 8 | numinia | media | `docs/plans/animation-library.md:3` | `docs/BACKLOG.md:3-8` |
| Registro de decisiones y de lo aprendido | 3 | 8 | numinia | media | `docs/voice-large-events-sfu.md:321` | `decisiones/DECISIONES.md:5` |
| Reglas para agentes (AGENTS.md, CLAUDE.md, skills) | 6 | 8 | numinia | media | `AGENTS.md:14` | `AGENTS.md:10-21` |
| Método de planificación para agentes (PRD, historias, pasa / no pasa) | 6 | 7 | numinia | media | `.claude/skills/prd/SKILL.md:15,23-32` | `docs/BACKLOG.md:3-8` |
| Trazabilidad del trabajo de los agentes (diario, consumo, entrega) | 4 | 8 | numinia | media | — | `docs/RUNLOG.md:1-40` |
| CONTRIBUTING y plantilla de PR | 8 | 8 | empate | alta | `CONTRIBUTING.md:18-30` | `CONTRIBUTING.md:4,19-23,28-47` |
| Cómo se fijan y se actualizan | 6 | 8 | numinia | media | `.github/workflows/frontend.yml:50` | `.github/dependabot.yml:5-8,15-44` |
| Triage de avisos y licencias de terceros | 7 | 7 | empate | media | `docs/dependency-triage.md:3,29-30` | `REUSE.toml:1-5` |
| Seguridad en el proceso (CI de seguridad, secretos, avisos) | 7 | 8 | numinia | media | `.github/workflows/security-regression.yml:1,21-29,47` | `.github/workflows/secrets.yml:7-22` |
| Versiones y publicación | 4 | 8 | numinia | alta | `package.json:3` | `docs/VERSIONES.md:3-23` |
| Guía de marca e interfaz como contrato | 7 | 5 | oncyber | baja | `docs/brand/README.md:1,19,64,84` | `AGENTS.md:26-30` |
| Máquinas de estado y señales legibles por pruebas y agentes | 7 | 5 | oncyber | media | `docs/state-machines.md:9-16` | `AGENTS.md:69-75` |
