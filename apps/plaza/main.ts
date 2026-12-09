// The PP1 page: one plaza, your capsule, everyone else's, and the determinism probe.
import "./almacen-guarda.ts"; // M7/M8: first of all: in a frame, storage that throws (sandbox) becomes a memory copy before anything else runs; an unframed page loads nothing extra
import { montarSolReal } from "./sol-real.ts";
import { alPrimerCuadro, primerCuadroDado } from "./primer-cuadro.ts"; // t_45ef2f70: what the first frame does not need waits for it
import { ponerFuentes } from "./fuentes.ts";
import { version as versionPaquete } from "../../package.json"; // only this field reaches the page (docs/VERSIONES.md)
import { hex } from "../../packages/core/src/index.ts";
import { referenceRecording, replayFingerprint, TICK_HZ, STICK_MAX, BTN_JUMP, BTN_RUN, BTN_JUMP_RELEASED } from "../../packages/sim/src/index.ts";
import { crearSaltoSostenido } from "./salto-sostenido.ts"; // sim 5: held = full jump, released early = shorter
import { botonesDeVuelo } from "./vuelo-teclas.ts";
import { teclas, filasDeTeclas, lineaDeAyuda } from "./teclas.ts";
import { CIERRE_LLENO, CIERRE_REEMPLAZO, CIERRE_SILENCIO, CIERRE_TOPE_IP, LATIDO_MS, conReanudar, webSocketClient } from "../../packages/net/src/index.ts";
import { transporteReconectable } from "../../packages/client/src/reconexion.ts"; // U1R: a lost socket is made again (the same guest, a notice, «Retry» after a minute)
import { montarReconexion } from "./reconexion-ui.ts";
import { BARRIDO_MS, VigiaServidor } from "../../packages/client/src/vigia-servidor.ts"; // t_9cb3f636: the page notices the server went silent
import { crearCapturaConsola, modoCompleto, COMPLETO, POR_DEFECTO } from "./consola-informe.ts"; // QA gap 4: error report, full mode behind ?qa=consola
import { acciones, expresionDeDados } from "./acciones-informe.ts"; // T1: dice, photo, drop, hand jump, VR body and speed leave a line in the session log
import { tx, ligar, alCambiarIdioma, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { destellosDePantalla } from "../../packages/feature/src/destellos.ts"; // V7: the screen's flash limiter (≤ 3 per second), also asked by the view's beams, bubbles and trip lights
import { montarFormatoDistinto } from "./formato-distinto.ts"; // J2b: static on purpose: an old page whose lazy chunks are gone must still be able to say «reload»
import { estadoQA, LENTES_QA, marcaQA, qaPermitida } from "../../packages/client/src/qa.ts"; // QA1: the one switch of QA mode
import { montarAjustes, leerAjuste, ponerIdiomaMundo, ponerQaPermitida } from "./menu-ajustes.ts"; // N2: settings menu + capabilities
import { montarVozMotor, decirVoz } from "./voz-motor.ts"; // V3: the engine's own voice (queue with priorities, ducks the rest)
import { alAnunciar } from "./paneles.ts";
import { empujePalanca, empujeRitmo, ritmoConTecla } from "../../packages/client/src/ritmo.ts"; // the person's «Pace» on a flat screen
import { montarCiudad } from "./ciudad.ts"; // t_5cff4f06: the corner button back to the city (a world's own ciudadUrl)
import mundoPlaza from "./mundo.ajustes.json";
import { montarPulsaciones } from "./pulsaciones.ts"; // U26: a press you can see (and feel) on every button
import { crearTienda, type CachesLike } from "./manifiesto.ts";
import { carga, estadoCarga, piezasPendientes, sueloPendiente, TOPE_CARGA_MS } from "./carga.ts"; // MVL3 step 1: fades out the 2D "Cargando" screen once the first frame is drawn
import { ClientSession, serverUrl, tomarPaseDeLaDireccion } from "../../packages/client/src/index.ts";
import { crearRafagaTicks } from "../../packages/client/src/rafaga-ticks.ts"; // E2E3: a stall's catch-up never sends more ticks than the server's input queue holds
import { createView, leerAparato, leerBateria, medidorDeCuadros, haciaMundo } from "../../packages/render/src/index.ts";
import { montarMedidor } from "./medidor-ui.ts"; // MIS-200 t_ee19c84b: the live frame meter (`?medidor`, `__numinia.medidorVivo`)
import { IMAGEN_PX } from "../../packages/render/src/calidad.ts"; // the picture size of each tier: the loading bar adds up the copy the page asks for
import { mensajeFalloAR } from "../../packages/render/src/ar.ts"; // J8: a clear sentence when AR fails to start
import funciones from "../../features/cliente.ts";
import { constructor } from "../../features/objetos/client.ts";
import { chatDePagina } from "../../features/chat/client.ts";
import { montarConstructorPuerta } from "./constructor-puerta.ts"; // t_45ef2f70: the real builder (constructor.ts) lands after the first frame
import { montarReaccionClic } from "./reaccion-clic.ts"; // lote 5: a click on a moñoni makes it hop
import { sonar as sonarLocalPlaza } from "./sonar.ts";
import { montarSoltar } from "./soltar.ts";
import { montarPintar } from "./pintar.ts"; // J18b story 4 (first slice): paint a stroke from code — `__numinia.pintar.empezar / punto / soltar / cancelar`; the VR brush calls it next
import { montarAvatar } from "./avatar.ts"; // H10: your avatar — house or uploaded .vrm, for every visitor
import { montarHuecos } from "./huecos.ts";
import { montarFlecha } from "./flecha.ts"; // T3: the arrow that points at the button of the current mission step
import { montarGemelos } from "./gemelos.ts"; // H6: the HTML twin of the pictures placed in the world (screen readers, agents)
import { montarCercanos } from "./cercanos.ts"; // V4: the HTML list of what is around you (screen readers, keyboard, phones); key T and the bar's «Lo cercano»
import { enlaceAbrible, montarEnlaces } from "./enlaces.ts"; // J4: click on a thing with a link opens it (new tab, after confirming)
import { disparadores } from "../../features/disparadores/client.ts"; // D-041: the cable — controller
import { montarCablePuerta } from "./cable-puerta.ts"; // t_45ef2f70: cable.ts lands after the first frame; was montarCable from "./cable.ts" // D-041, historias 5-6 + C: builder's live view + the cable as a sentence with blanks
import { contextoDelCable } from "../../features/disparadores/cable-contexto.ts"; // what those blanks may choose (pure)
import { movedores } from "../../features/movedores/client.ts"; // the movers a «mueve» receiver may name
import { montarVideoMandos } from "./video-mandos.ts";
import { avataresDelMundo, catalogoDeAvatares, idAvatarDe } from "./catalogo-avatares.ts"; // not "./a…": dev:lan proxies every path starting with /a to the server
import { montarChat } from "./chat.ts";
import { montarPensando } from "./ia-pensando.ts"; // t_466efdb8: the small «thinking» orb in the chat line
import { escribiendo } from "./escribiendo.ts";
import { misiones } from "../../features/misiones/client.ts";
import { montarInteraccion, construyendo } from "./interactuar.ts";
import { montarDialogo } from "./dialogo.ts";
import { montarVerNombres } from "./nombres-ver.ts";
import { montarLibro, ponerAvisosMundo, ponerCatalogoCasa } from "./misiones.ts";
import { anunciar, crearDialogo } from "./paneles.ts"; // S6: the accessible text of each sound (XAUR)
import { montarMenuBarra } from "./menu-barra.ts"; // ux2-barra: the bar's «Cámara» (P) and «Menú» (O) drop-downs
import { estadoCamara } from "./menu-logica.ts";
import { crearSonidos, ponerSonidos, RUTA_TABLA, sonidos } from "../../packages/render/src/audio/sonidos.ts"; // S6: the house catalogue (its table comes from /sonidos.json; the files are served by their sha256)
import { montarMapaPuerta } from "./mapa-puerta.ts"; // t_45ef2f70: the real map (mapa.ts) lands after the first frame
import { crearIrAndando, frase } from "../../packages/client/src/ir-andando.ts";
import { montarFicha } from "./ficha.ts";
import { vestirPaneles } from "./marco-casa.ts"; // the house frame of #libro and #ajustes (the dialogs of paneles.ts dress themselves)
import { avatarQueLlevas, lineaDeTu } from "./tu-logica.ts"; // «Tú»: which house avatar you wear, for its portrait
import { montarObjetivo } from "./objetivo.ts";
import { montarCombate, fuentesDeLucha } from "./combate.ts";
import { montarInventarioPuerta } from "./inventario-puerta.ts";
import { inventarioCtl } from "../../features/inventario/client.ts";
import { ambiente } from "../../features/entorno/client.ts";
import { interruptor as interruptorBase } from "../../features/espaciobase/client.ts"; // H8: the «Espacio base» switch and «Restaurar el mundo»
import { interruptores as interruptoresFunciones } from "../../features/funciones/client.ts"; // f1: the world's feature switches (normas, dardos, pesca), read and flipped from `__numinia.funciones`
import { interruptor as interruptorNaturaleza } from "../../features/naturaleza/client.ts"; // the «Naturaleza» switch in the builder's Entorno section
import { elementos } from "../../features/elementos/client.ts";
import { ajusteDeEstado, enlaceVigente } from "../../features/dardos/enlace.ts"; // dardos enlazados (E1): the setting only (a few lines); the connection is its own chunk (./dardos-enlace.ts)
import { dardos } from "../../features/dardos/client.ts"; // dardos v1: the controller; its throwing view (apps/plaza/dardos.ts) loads with the first board
import { lucha } from "../../features/lucha/client.ts"; // L1: the controller (golpear); the creature is drawn by view.place like any thing
import { espejo as espejoCtl, interruptor as interruptorEspejo } from "../../features/espejo/client.ts"; // mundo-hermes: the controller (tiny); its card (apps/plaza/espejo.ts) loads with the first answer to «mirar»
import { pesca } from "../../features/pesca/client.ts"; // pesca v1: the controller; its HUD (apps/plaza/pesca.ts) and 3D load with the first spot
import { bienes, comprobar } from "../../features/bienes/client.ts"; // N10: goods that are yours (signed receipt), in the sheet's «Inventario»
import { montarBienes } from "./bienes.ts";
import { ajustes as ajustesMundo } from "../../features/ficha-mundo/client.ts"; // H7: the world's settings as the server says (title, picture, default avatar, people limit)
import { dirigir } from "../../features/director/client.ts";
import { ambienteDeEscena } from "../../features/director/feature.ts";
import { montarGentePuerta } from "./gente-puerta.ts"; // t_45ef2f70: «Gente»'s button now, its panel after the first frame
import { rumboHacia } from "./foto-nucleo.ts"; // ux2-gente: «Saludar» turns you towards them first
import { viajar } from "../../features/teletransporte/client.ts";
import { llamarPagina } from "../../features/llamar/client.ts"; // ia-llamar S11: how each AI is called and the intent behind «Hablar con ella» / E
import { montarLlamarIA } from "./llamar-ia.ts"; // ia-llamar S11: the notice and the box of «Hablar con ella», and the prompt «E: hablar con…»
import { burbujaPagina } from "../../features/burbuja/client.ts"; // ia-llamar S9: the shape of each AI's action bubble and the «entras» that flashes it
import { ojosDe } from "../../features/ia/ojos.ts"; // t_5096d6f4: the eyes of an AI by the size of its model
import { montarPresencia } from "./ia-presencia.ts";
import { anclar } from "./anclar.ts"; // 11-11: boxes beside someone in the world, never over another panel // an AI faces the person it is with (features/burbuja `mira`)
import { iaPagina } from "../../features/ia/client.ts"; // ia-visible S3: the public card of each AI (state, who answers, what it may do)
import { asiento, interruptor as interruptorAsiento } from "../../features/asiento/client.ts"; // asiento v1: sitting down for real
import { burbujas, interruptor as interruptorBurbujas } from "../../features/burbujas/client.ts"; // burbujas v1: voice bubbles
import { baculo, interruptor as interruptorBaculo } from "../../features/baculo/client.ts"; // baculo v1: the Director's staff
import { dados, interruptor as interruptorDados } from "../../features/dados/client.ts"; // dados v1: dice the server rolls
import { interruptor as interruptorDerribado } from "../../features/derribado/client.ts"; // Y45b: the «Derribado» switch in Entorno (the buttons are the piece's own actions)
import { espacios, interruptor as interruptorEspacios } from "../../features/espacios/client.ts"; // Y50b: own private spaces (the card is the lazy chunk apps/plaza/espacios.ts)
import { sucesos, interruptor as interruptorSucesos } from "../../features/sucesos/client.ts"; // Y48b: world events (the card is the lazy chunk apps/plaza/sucesos.ts)
import { contadores } from "../../features/contadores/client.ts"; // D-044: timers and counters everyone sees
import { montarContadores } from "./contadores.ts";
import { cerraduras } from "../../features/cerradura/client.ts"; // D-042: a lock that opens with a code (keypad) or a key
import { puertas } from "../../features/puertas/client.ts"; // S6s: doors only to hear them open and close
import { montarCerradura } from "./cerradura.ts";
import { pantallasWeb } from "../../features/web/client.ts"; // N17: web screens (the controller)
import { montarWeb } from "./web.ts";
import { ancestros } from "../../features/ancestros/client.ts"; // ancestros v1: the Salón de los Ancestros and the hologram of the tribute to Asimov (the controller)
import { montarAncestros } from "./ancestros.ts";
import { montarVoz } from "./voz.ts";
import { montarSubtitulosPuerta } from "./subtitulos-puerta.ts"; // V13: voice subtitles (name + direction), loaded on first use
import { montarPantalla } from "./pantalla.ts";
import type { montarPantallaRed as MontarPantallaRed } from "./pantalla-red.ts"; // type only: the code itself is a lazy chunk
import { montarCondicionesPuerta } from "./condiciones-puerta.ts"; // condiciones/c3: the bubble of entry (only when the world's gate is on; the server decides). t_45ef2f70: its façade now (holds the page while the offer is on and the bubble is not here); the bubble itself loads after the first frame
import { montarGraboso } from "./graboso.ts"; // M18b: the relic that records what you see (K)
import { montarVozQA } from "./voz-qa.ts"; // QA: the tester's voice, recorded in pieces and kept by the server (QA mode only)
import { icono } from "./iconos.ts";
import { rotularBoton } from "./menu-secciones-ui.ts"; // v2 paridad: the bar reads the one list of sections
import { nombreDe, seccion, tituloDe } from "../../packages/render/src/menu-secciones.ts";
import { gestosDePagina } from "../../features/gestos/client.ts";
import { impulsoDePagina } from "../../features/impulso/client.ts"; // the dash: the page says which way, the server decides
import { crearRumbo } from "./impulso-rumbo.ts";
import { accionesDeLaBarra } from "./acciones-barra.ts"; // the desktop action bar: one chip per instant action (a panel keeps its top-bar button)
import { cargar as cargarFrases } from "../../features/frases/client.ts"; // Y29: fixed phrases — the light door; its logic and panel load after the first frame
import { FAVORITOS_INICIALES } from "../../features/gestos/movimientos.ts";
import { montarRueda } from "./rueda.ts";
import { montarXR } from "./xr.ts";
import { aplicarTema } from "./tema-mundo.ts"; // a world's look (ficha@1 `tema`): an event's colours and title face
import type { Ocultable } from "./interfaz-mundo.ts"; // a world's hidden buttons (ficha@1 `interfaz.ocultar`): «gestos» = Saludar, Bailar, Movimientos; «recoger-soltar» = Recoger, Soltar. The code is fetched only by a world that has an `interfaz`
import { montarFotoPuerta } from "./foto-puerta.ts"; // t_45ef2f70: the button now, the mode (foto.ts) after the first frame or at once for a photo's link. N13: photo mode (P): hide the interface, frame, filter, PNG, share, a link to the place
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
import { esTactil, perfil, montarMarco } from "./perfil-aparato.ts"; // U25: the device profile (touch, small screen, VR), one answer for the whole page
import { montarNovedades } from "./novedades.ts"; // t_bdc2c2db: «qué hay de nuevo» card, once per version
import { crearListo, aspectoBoton, MOTIVO_PREPARANDO } from "./boton-listo.ts"; // MIS-200 (t_9687b5fc): the entry buttons wait for the world
import { esMovil, enZonaAndar, ZONA_ANDAR_MOVIL } from "../../packages/client/src/movil.ts"; // U24: the phone layout (apps/plaza/movil.ts) and its rules

const params = new URLSearchParams(location.search);
// U25: a phone profile forced on a desktop (?aparato=movil-vertical, development or ?debug): this page becomes a frame
// that loads the world again at phone size, and starts nothing itself (no view, no connection) — it stops here.
if (montarMarco()) await new Promise<never>(() => {});
const hud = document.getElementById("hud")!;
const url = serverUrl(location, import.meta.env.PROD); // the built page (Caddy or the engine itself) always talks to its own origin
// v9: the socket opens now, not after /status and the 3D view: its handshake (TLS + upgrade, several round trips on a headset's wifi) runs
// while the page builds the view, and the server's welcome waits in the transport until the session is there to read it.
const transport = transporteReconectable((reanuda) => webSocketClient(reanuda ? conReanudar(url) : url), { maximo: params.has("reintentos") ? Math.min(20, Math.max(1, Math.floor(Number(params.get("reintentos")) || 0) || 1)) : undefined }); // `?reintentos=<n>`: give up after n failed attempts (the e2e uses 2; default INTENTOS_MAX) // U1R: the first socket opens as always; a later one says it is the same person coming back
transport.opened.catch(() => {}); // the message for the player is set below, where the HUD is; this one only keeps the early rejection from being «unhandled»
// H1: files of things in the world come from the instance's server by their sha256 (ws://h:p -> http://h:p/a/<sha256>.glb)
const activos = new URL(url.replace(/^ws/, "http")).origin;
// M16: the zone's manifest (every file with its sha256 and size) and the files the browser already holds by hash: a reload downloads nothing it has seen
const tienda = crearTienda({ origen: activos, caches: typeof caches !== "undefined" ? (caches as unknown as CachesLike) : null });
// S6: the house sound catalogue — one small JSON from the INSTANCE'S server (`${activos}/sonidos.json`, the same
// origin the files come from: that way `dev:lan`, Caddy or a world on another host need no extra proxy rule), and
// from then on the seven notices are FILES on the «interfaz» bus with no panner. Until the table lands, `sonarCasa`
// keeps its oscillator notes, and every notice keeps its text in the live region either way (XAUR, WCAG 2.2).
const catalogoSonidos = ponerSonidos(crearSonidos({ ruta: `${activos}${RUTA_TABLA}` }));
ponerCatalogoCasa(catalogoSonidos);
alPrimerCuadro(() => catalogoSonidos.cargar().then((hay) => { // t_45ef2f70: the table (25 kB) and the notices wait for the first frame
  // the eight notices, already decoded: the first «Misión completada» does not arrive late (18 kB all together)
  if (hay) void catalogoSonidos.precargar(Object.values(catalogoSonidos.tabla()?.casa ?? {}));
}));
alPrimerCuadro(() => ponerFuentes()); // t_45ef2f70: Geist + Geist Mono (115 kB) after the first frame, not before
// S6f: the sound the SERVER decides. It starts playing only from file (what there was) and changes to the single door
// as soon as `./sonidos.ts` loads: so the 47 recipes of `sintesis.ts` stay out of the startup bundle.
type PeticionSonido = { id: string; semilla?: number; donde?: { x: number; y: number; z: number } | null; texto?: string };
let sonarServidor: (s: PeticionSonido) => boolean = (s) => catalogoSonidos.suena(s);
// H7: the world's settings (its aventura/ficha.json, served by GET /status): its name on the entry screen and the tab,
// everyone's avatar when it names one, how many fit (`aforo`). Asked once, before the first draw, but never waited for
// long: a slow or absent /status leaves the house defaults (the tab name and the look are fixed again below when it answers).
// S6f: `audio` is what the world asks of sound (R-1: one line in its ficha.json turns it on). `ambiente` = the id
// of the catalogue that sounds as a single looping bed (today «ambiente-numinia», the CC0 mattress); `ambiente_ganancia` = its
// volume (×0.042 by default, the one its author wanted); `ambiente_sintetizado` = the SYNTHESISED beds and layers that
// this world turns on by name (by default, none).
type Estado = { qa?: boolean; espacioBase?: boolean; idioma?: string; temaHud?: unknown; espejo?: unknown; dardosEnlace?: unknown; version?: string; nombre?: string; tema?: unknown; interfaz?: unknown; avatar?: string; avatares?: unknown; aforo?: number; conectados?: number;
  audio?: { ambiente?: string | null; ambiente_ganancia?: number; ambiente_sintetizado?: string[]; avisos?: Record<string, string> } };
const estadoP: Promise<Estado | null> = fetch(`${activos}/status`).then((r) => r.json() as Promise<Estado>).catch(() => null);
const estado = await Promise.race([estadoP, new Promise<null>((ok) => setTimeout(() => ok(null), 1500))]);
let interfazMundo: typeof import("./interfaz-mundo.ts") | null = estado?.interfaz ? await import("./interfaz-mundo.ts") : null; // a world without `interfaz` never fetches it (the start bundle has a cap)
let ocultos: ReadonlySet<Ocultable> = interfazMundo?.ocultosDe(estado?.interfaz) ?? new Set(); // P7/P15: the buttons the world took off the screen (ficha.json → interfaz.ocultar: «gestos», «recoger-soltar»); none = all there, as ever
// QA1 (D-130): QA mode has one switch the SERVER allows (/status `qa`; a late /status still sets it). Defined here, before the first frame can report.
let qaServidor = qaPermitida(estado);
void estadoP.then((e) => { qaServidor = qaPermitida(e); ponerQaPermitida(qaServidor); });
const qaAhora = () => estadoQA({ status: { qa: qaServidor }, search: location.search, ajuste: leerAjuste("qa.activa") === true });
ponerAvisosMundo(estado?.audio?.avisos); // t_d7411a07: the sound of each quest notice the world picked (ficha.json → audio.avisos)
void estadoP.then((e) => ponerAvisosMundo(e?.audio?.avisos)); // a slow /status (past the 1.5 s) still sets them
// H4: a world with an espacio base shows the line mesh drawing itself on the loading screen (apps/plaza/carga.ts); any other keeps the moon
carga.etapa("codigo");
const pintarEstadoCarga = (st: Estado | null) => { if (st?.espacioBase) carga.espacioBase(); carga.etapa("estado"); };
pintarEstadoCarga(estado);
void estadoP.then(pintarEstadoCarga); // a slow /status (past the 1.5 s) still turns the mesh on, late
if (estado?.nombre) { document.title = estado.nombre; hud.textContent = `Conectando a «${estado.nombre}»…`; const cn = document.querySelector(".c-nombre"); if (cn && !cn.textContent) cn.textContent = estado.nombre; } // the page server already wrote the name into the loading screen; this covers a page served without it
const enMovil = esMovil(perfil().clase); // U24: the phone layout: the joystick owns the left third, a bigger stick, the rest of the screen looks
const catalogoAvatares = catalogoDeAvatares(activos, params, estado?.avatar);
// H10: montarAvatar() below needs `session` and `view`, both built after this; the hook itself is only read each
// frame (avatares.ts sync()), so a holder filled in later is enough — nothing calls it before montarAvatar runs.
let mandoSostenido = false; // the stick or keys sent with the last input are not at rest (the avatars' stop wait reads it)
let avatarUI: ReturnType<typeof montarAvatar> | null = null; // ux2-barra: also abrirSelector()/alternarSelector() for story B («Tú»)
const view = await createView(document.body, { forceWebGL: params.has("webgl2"), multitud: params.has("multitud") && params.get("multitud") !== "0", movimientoReducido: () => leerAjuste("accesibilidad.menosMovimiento") === true, destellos: () => destellosDePantalla().pedir(), arMaxMs: Number(params.get("armax")) || undefined, battery: params.has("bateria"), maxFps: Number(params.get("fps")) || undefined, movil: perfil().forzado ? perfil().movil : undefined, assetUrl: (m) => `${activos}/a/${m}.glb`, lods: (sha) => tienda.lods(sha), leer: (u) => tienda.leer(u),
  avatares: { catalogo: catalogoAvatares, yo: () => session.entity, mando: () => mandoSostenido, eleccion: (c) => avatarUI?.eleccion(c), cuerpoPropio: (c) => avatarUI?.cuerpoPropio(c) } }); // J1: VRM avatars (session exists by the first draw); H7: the world's default avatar; H10: your own choice
montarVozMotor({ activa: () => leerAjuste("accesibilidad.vozMotor") === true }); alAnunciar((t) => decirVoz(t, 1)); // V3: setting off by default; what the page announces to eyes and ears is also said
carga.etapa("vista"); // H4
view.naturaleza.tablaFauna(() => import("../../features/naturaleza/fauna-casa.ts").then((m) => m.FAUNA_CASA)); // F4: the house fauna table, fetched only with the fauna
// game features (J7): their client parts, and how they may draw (a label, a hop) over any avatar
// I1: the guest token stays in this browser (no account, no personal data); private mode = a new guest each time
const GUARDA = "numinia.invitado";
let pausaCuadros = 0; // Y25: frames of the hit pause still to hold (features/lucha/peso.ts; the loop below skips its draw while > 0)
const session = new ClientSession(transport, {
  features: funciones,
  pase: tomarPaseDeLaDireccion(location, history), // H3b: #pass=<token> from numinia.com, out of the address bar at once, sent once connected
  identity: { load: () => localStorage.getItem(GUARDA), save: (t) => localStorage.setItem(GUARDA, t) },
  construirGlb: async (entradas) => { const m = await import("../../packages/client/src/malla-glb.ts"); return m.construirMallaCliente(entradas, m.lectorColision(activos, (u) => tienda.leer(u), (...a) => fetch(...a))); }, // M6 h9: the page builds the GLB collision mesh too (own chunk, only a world with a `malla` thing asks for it); H13: always from the WHOLE model, through the hash store, never a lod1/lod2 file
  view: {
    label: (e, text, ms) => view.label(e === session.entity ? "self" : e, text, ms),
    bounce: (e, ms) => view.bounce(e === session.entity ? "self" : e, ms),
    beacon: (x, z, text, ms) => view.beacon(x, z, text, ms),
    ajuste: (id) => leerAjuste(id), // N2: a feature reads its own settings (menu-ajustes.ts)
    movimientoReducido: () => leerAjuste("accesibilidad.menosMovimiento") === true, // Y25: «reduce motion» (features/lucha/peso.ts, L5 after it)
    pausa: (n) => { if (!view.vr.active && view.ar.state === "off") pausaCuadros = Math.min(5, n); }, // Y25: hit pause, 2-5 frames of the picture only; never in VR/AR
    // H1: things placed in the world, and where I am (a builder puts things in front of me)
    place: (key, o) => view.place(key, o),
    here: () => { if (session.entity < 0) return null; const p = session.selfPosition(0); return { x: p.x, y: 0, z: p.z }; },
    // J3: names over heads and speech bubbles (features/chat)
    nameTag: (e, text) => view.nameTag(e === session.entity ? "self" : e, text),
    bubble: (e, text, ms) => view.bubble(e === session.entity ? "self" : e, text, ms),
    // J5: a name that stays over a person of the world
    tag: (key, t) => view.tag(key, t),
    numero: (p) => view.numero(p), // a blow's floating number (features/lucha: the training dummy and every creature)
    forma: (key, f) => view.forma(key, f), // mundo-hermes: the flat shapes of the espejo
    moverForma: (key, x, z, r) => view.moverForma(key, x, z, r),
    marcador: (key, t) => view.marcador(key, t), // P4: evidence markers (features/misiones)
    // H4/H8: the zone's environment and its elements (water, fire, smoke, dust)
    entorno: (v) => { view.entorno.aplicar(v); view.cam.mundo(v); }, // P1: the same values carry the world's camera (camaraInicio, camaraMax, llegadaGira, llegadaGiro) and its field of view (movFov); the pace (movAndar, movCorrer) reaches the prediction from ClientSession itself

    naturaleza: (v) => void view.naturaleza.aplicar(v), // N4
    espacioBase: (v) => void view.espacioBase.aplicar(v), // H2

    elemento: (k, v) => view.elementos.poner(k, v),
    // N18: what each person wears (features/bienes): a good's model in a hand or on the head
    lleva: (e, v, ranura) => view.vestir(e === session.entity ? "self" : e, v, ranura),
    // D-045: a fade when the server puts me back on a safe spot (features/suelo); the live region reads the announcement
    fundido: (ms) => { const f = document.getElementById("fundido")!; f.style.transition = "none"; f.style.opacity = "1"; f.offsetHeight; f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = "0"; f.dataset.ultimo = String(Date.now()); },
    // J7b: the moves of the wheel, played on the avatar's VRM (false = a capsule: the feature shows a label)
    movimiento: (e, m) => view.movimiento(e === session.entity ? "self" : e, m),
    precargarMovimientos: (clips) => view.precargarMovimientos(clips),
    orientar: (e, r) => view.orientar(e === session.entity ? "self" : e, r), // asiento: whoever sits faces where the seat looks
    // S6: a sound the SERVER chose (features/sonido): its id and its seed, so every page plays the same variant at
    // the same instant. `donde: null` = in the head, with no panner (the notices and the interface). The accessible
    // text ALWAYS reaches the notices region, whether the file played or not (XAUR: no sound without its text).
    // S6f: through the SINGLE DOOR — if the id has a file in the catalogue the file wins; if not, the recipe of
    // `sintesis.ts` with the SAME seed as the server (so all pages choose the same variant). The door
    // arrives with `./sonidos.ts`, which loads separately (the 47 recipes stay out of the startup bundle): until
    // then, server sounds play from file, which is what there was.
    sonido: (s) => {
      const son = sonarServidor(s);
      if (s.texto) anunciar(s.texto);
      return son;
    },
    // V1: every announced event reaches screen readers (polite; safety = assertive). V3 adds the engine's own voice.
    announce: (a) => {
      if (a.feature === "frases" && a.event === "dicha") return; // Y29: the client part says it again in this page's language («traducida»), so the server's id-only line is not read
      if (a.feature === "chat") return; // J3: the chat box's own list (role=log, polite) reads the chat
      if (a.feature === "director" && a.event === "narracion") return; // N6: the narrator's banner (a live region) reads it
      if (a.feature === "misiones" && a.event === "completada") return; // U14 (6): the «Misión completada» banner (a live region) reads it
      if (a.feature === "misiones" && a.event === "abrirEvaluacion") return; // P13: the end card says it itself (misiones.ts), with how to close it
      const box = document.getElementById(a.importance >= 3 ? "avisos-urgentes" : "avisos")!;
      decirVoz(idiomaActivo() === "en" ? (a.en ?? a.text) : a.text, a.importance); // V3
      const p = document.createElement("p"); p.textContent = idiomaActivo() === "en" ? (a.en ?? a.text) : a.text; box.appendChild(p); // a Spanish source text has its English in avisos-en.ts
      while (box.childElementCount > 3) box.firstElementChild!.remove();
    },
  },
});
transport.opened.catch(() => { hud.textContent = tx(`Cannot reach the server ${url}.\nIs it running (npm run server)?`, `No llego al servidor ${url}.\n¿Está arrancado (npm run server)?`); });
// H7: the door was closed because the world is full (ficha `aforo`): say so where everyone reads it (the HUD and the
// alert region for screen readers), with the way out. U1R: `closed` now resolves only when the connection is over for good (the world's roles took
// the person out, the same person joined from another window, the world was full at the very first try, or the server could not be reached at all);
// any other loss is a reconnection (reconexion-ui.ts)
let conexionCerrada = false; // t_9cb3f636: the socket closed for good: the silence notice gives way to the final one
void transport.closed.then((c) => {
  conexionCerrada = true;
  if (c.code === CIERRE_SILENCIO) { // t_9cb3f636: the server stopped hearing this page (a stall, a lost network): it let go of the avatar
    hud.hidden = true;
    const aviso = document.getElementById("mundo-lleno")!;
    aviso.textContent = tx("The connection to the world was cut. Reload the page to enter again.", "Se cortó la conexión con el mundo. Vuelve a cargar la página para entrar de nuevo."); aviso.hidden = false;
    return;
  }
  if (c.code === CIERRE_TOPE_IP) { // O4a: this network address already holds the most connections the world allows
    hud.hidden = true;
    const aviso = document.getElementById("mundo-lleno")!, n = /max (\d+)/.exec(c.reason);
    aviso.textContent = tx(`Too many connections from your network${n ? ` (${n[1]} at most)` : ""}. Close other tabs or devices that are in this world, then reload the page.`, `Demasiadas conexiones desde tu red${n ? ` (${n[1]} como mucho)` : ""}. Cierra otras pestañas o aparatos que estén en este mundo y vuelve a cargar la página.`); aviso.hidden = false;
    return;
  }
  if (c.code === CIERRE_REEMPLAZO) { // U1R: you came back from another window: this one gives way (and does not take the place back, or the two would quarrel)
    hud.hidden = true;
    const aviso = document.getElementById("mundo-lleno")!;
    aviso.textContent = tx("You entered this world from another window, so this one was closed. Reload the page to come back here.", "Has entrado a este mundo desde otra ventana, así que esta se cerró. Vuelve a cargar la página para volver aquí."); aviso.hidden = false;
    return;
  }
  if (c.code !== CIERRE_LLENO) return;
  const n = /(\d+)\/(\d+)/.exec(c.reason), nombre = estado?.nombre ? `«${estado.nombre}»` : tx("This world", "Este mundo");
  const texto = tx(`${nombre} is full${n ? ` (${n[2]} ${n[2] === "1" ? "person" : "people"} at most)` : ""}. Wait a while and reload the page.`, `${nombre} está lleno${n ? ` (${n[2]} persona${n[2] === "1" ? "" : "s"} como mucho)` : ""}. Espera un rato y vuelve a cargar la página.`);
  hud.hidden = true; // the statistics block would repaint over any text put there
  const aviso = document.getElementById("mundo-lleno")!;
  aviso.textContent = texto; aviso.hidden = false; // role=alert: screen readers read it at once
});

// J2b: a server in another wire format (updated, or this page is an old copy): «the world was updated: reload the page» with a button; the session never joins
montarFormatoDistinto({ session, cerrarConexion: () => { conexionCerrada = true; transport.close(); } });

// condiciones/c5: whoever else is still reading the norms is drawn inside a bubble with «<name> · leyendo las normas…»; the server only says so when it changes (nothing with the gate off).
session.onLeyendo = (entidad, si) => view.leyendo(entidad, si);

// U1R: the socket was lost and is being made again: the notice (and «Retry» after the last attempt). `session.desconectar` stops the inputs until the next WELCOME.
const reconexion = montarReconexion({ transporte: transport, aviso: document.getElementById("mundo-lleno")!, alCortar: () => session.desconectar() });

// M18: videos (and sounds) follow the SERVER's clock, so every page is at the same second whatever its computer's hour says
view.fijarRelojMundo(() => session.relojServidorMs());

// ia-visible S4: an AI's plate is always on, green, with an «IA» chip (and a moon asleep); the server's public card says who is one and its state.
// Nothing is made in a world without AIs: this only fires when an entry appears, changes or goes.
iaPagina.alCambiar((quien, ficha) => view.ia(quien === session.entity ? "self" : quien, ficha ? ficha.estado : null, ficha ? { color: ojosDe(ficha.tamano).color, forma: ojosDe(ficha.tamano).forma } : null));
iaPagina.alCambiar((quien, ficha) => view.pensando(quien === session.entity ? "self" : quien, ficha?.pensando === true)); // t_466efdb8: the server says an AI was called and has not answered → an orb over it (off on tier D)

// ia-llamar S9: the action bubble of each AI, drawn with the shape, radius and visibility the server publishes (nothing is made in a world without AIs);
// «entras» (YOU crossed its edge) makes it flash for a moment. Who is inside is the server's: the page only draws.
burbujaPagina.alCambiar((quien, b) => view.burbuja(quien === session.entity ? "self" : quien, b, iaPagina.de(quien)?.estado === "dormida"));
burbujaPagina.alEntrar((ia) => view.burbujaDestello(ia === session.entity ? "self" : ia));
// presence (2026-11-11): an AI faces the person it is with (the server's `mira`) while it stands still
const presencia = montarPresencia({ burbujas: burbujaPagina, yo: () => session.entity, miPosicion: () => (session.entity >= 0 ? session.selfPosition(1) : null), otros: () => session.remotePositions(),
  orientar: (q, r) => view.orientar(q === session.entity ? "self" : q, r) });

// condiciones/c3: with the world's gate on, the server sends its conditions after you join and you stand in a bubble until you accept;
// with it off it sends nothing and this does nothing. The gate itself is the server's; here the walking input is also held still.
const condiciones = montarCondicionesPuerta({ session, mundo: () => nombreDelMundo, decir: (t) => anunciar(t), ciudadUrl: () => ciudad.url, cerrarConexion: () => transport.close(), movil: () => enMovil,
  vr: { soportado: () => vrDisponible, activo: () => view.vr.active, entrar: () => { if (view.vr.state === "off") void view.vr.enter().then((ok) => { if (!ok) session.report({ k: "xr", modo: "vr", accion: "falla", detalle: view.vr.lastError }); }); } } });
let vrDisponible = false; // set once the browser says it can present VR (below); the bubble then offers its own «Entrar en VR»

// ---- the features' actions: a key on desktop, a button on touch screens; the help line lists them ----
const acts = session.features.actions();
// a button shows only while its action is possible (`Action.disponible`): the `hidden` attribute, which the bar's own rules do not beat (tema.css `#acciones button[hidden]`); re-asked when the shared state changes
const botonesAccion: { a: (typeof acts)[number]; b: HTMLButtonElement }[] = [];
let versionAcciones = -1;
const refrescarAcciones = (): void => {
  const v = session.features.stateVersion;
  if (v === versionAcciones) return;
  versionAcciones = v;
  for (const { a, b } of botonesAccion) { const oculto = (ocultos.size > 0 && interfazMundo!.accionOculta(a, ocultos)) || (a.disponible ? !a.disponible() : false); if (b.hidden !== oculto) b.hidden = oculto; }
};
cadaVisible(refrescarAcciones, 250);
// keymap v1: Ctrl+H hides (and shows) the whole interface, for photos and videos. The microphone warning stays: privacy outranks a clean picture.
addEventListener("keydown", (e) => {
  if (!teclas.es(e, "ocultarUI") || e.repeat || e.altKey) return;
  e.preventDefault();
  const r = document.documentElement;
  r.classList.toggle("ui-oculta");
  if (r.classList.contains("ui-oculta")) document.querySelectorAll("dialog[open]").forEach((d) => (d as HTMLDialogElement).close());
});
// keymap v1: a feature names its action, the table of teclas.ts owns the key (so one key = one function, and Yours applies). Fishing keeps E and Q in pesca.ts.
const ACCION_DE_FEATURE: Record<string, string> = { bailar: "bailar", soltar: "soltar", frases: "frases", impulso: "impulso" };
// the «Reel in» button wears the E badge, but E itself is handled in pesca.ts (not by this generic listener)
const INSIGNIA_DE_FEATURE: Record<string, string> = { ...ACCION_DE_FEATURE, recoger: "usar" };
const teclaDe = (a: (typeof acts)[number]): string => (INSIGNIA_DE_FEATURE[a.id] ? teclas.etiqueta(INSIGNIA_DE_FEATURE[a.id]) : "");
addEventListener("keydown", (e) => { if (!e.repeat && !escribiendo(e) && !e.ctrlKey && !e.metaKey && !e.altKey) acts.find((a) => ACCION_DE_FEATURE[a.id] && teclas.es(e, ACCION_DE_FEATURE[a.id]))?.run(); }); // J3: typing in a box is not an action
if (!esTactil()) { const ayudaPie = document.getElementById("help")!; const pintarAyuda = (): void => { ayudaPie.textContent = lineaDeAyuda(); }; pintarAyuda(); teclas.alCambiar(pintarAyuda); }
if (esTactil()) {
  ligar(document.getElementById("help")!, "textContent", "Left finger: walk · right: look · two fingers: zoom", "Dedo a la izquierda: andar · a la derecha: mirar · dos dedos: acercar"); // N1: the touch map only
  const bar = document.getElementById("acciones")!;
  for (const a of acts.filter((x) => x.feature !== "gestos")) { // J7b: on touch the gestures live in the wheel's button (rueda.ts)
    const b = document.createElement("button");
    b.type = "button"; alCambiarIdioma(() => { b.textContent = a.label; b.title = a.describe ?? ""; }); // a feature writes `get label()`: read again on a language change
    b.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); a.run(); }); // not a joystick touch
    bar.appendChild(b); botonesAccion.push({ a, b });
  }
} else if (acts.length) {
  // U3: the action bar (bottom centre) also lists them on a desktop: a chip with the name and its key; the key still does the work
  const bar = document.getElementById("acciones")!;
  for (const a of accionesDeLaBarra(acts)) { // «Frases» opens a panel and has its button in the top bar: no second chip here
    const b = document.createElement("button");
    b.type = "button"; if (teclaDe(a)) b.setAttribute("aria-keyshortcuts", teclaDe(a));
    const t = document.createElement("span"); b.append(t); alCambiarIdioma(() => { t.textContent = a.label; b.title = a.describe ?? ""; });
    if (teclaDe(a)) { const k = document.createElement("kbd"); k.textContent = teclaDe(a); b.append(k); teclas.alCambiar(() => { k.textContent = teclaDe(a); }); }
    b.addEventListener("click", () => { a.run(); b.blur(); });
    bar.appendChild(b); botonesAccion.push({ a, b });
  }
  versionAcciones = -1; refrescarAcciones();
  /* the help line at the foot is written from the table below (lineaDeAyuda) */
}

// ---- H1 + M22: the builder, for whoever may build (the server says so on entering): panel, gizmo, grab ----
const constructorUI = montarConstructorPuerta(constructor, view, document.getElementById("construir") as HTMLButtonElement, document.getElementById("panel-construir")!,
  { volver: () => mapa.volver(), puedeVolver: () => mapa.puedeVolver(),
    mundo: () => ({ disparadores: disparadores.lista(), cerraduras: cerraduras.cerraduras(), contadores: contadores.lista() }), abrirCable: () => cable.mostrar(),
    alAbrir: (q) => { misiones.hace(q === "construir" ? "abre_construir" : q === "anadir" ? "abre_biblioteca" : "abre_cable"); }, // T1: only sent while a step asks for it
    subir: () => soltar.elegir(), // C3, C4, ux2-dock: the card, «Lógica», «Subir»; `mapa`, `cable` and `soltar` are built below, only read later
    // MIS-241: «Objetos del mundo» goes next to the object with the map's own jump (so the map's «Volver» takes you back), and says where you stand
    ir: (d) => { if (!mapa.puedeIr()) return false; mapa.ir({ ...d, id: `c:objetos:${d.id}` }); return true; },
    yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) });
// ---- lote 5: a plain click on a moñoni of the plaza makes it hop (local; the builder's click is its own) ----
const panelConstruir = document.getElementById("panel-construir")!;
const reaccionClic = montarReaccionClic({ view, objetos: () => constructor.lista(), construyendo: () => !panelConstruir.hidden, sonar: (id) => { sonarLocalPlaza(id, { gain: 0.3 }, 150); } });
// ---- H9: drop your own .glb on the world (or «Añadir › Subir» in the builder's dock): uploaded by sha256, placed for everyone ----
const pintar = montarPintar({ session, puede: () => constructor.estado.puede, origen: activos, billete: () => localStorage.getItem(GUARDA), decir: (t) => soltar.decir(t) });
const soltar = montarSoltar({ session, view, puede: () => constructor.estado.puede, origen: activos, billete: () => localStorage.getItem(GUARDA) });
// ---- H10: your avatar — one of the house's or your own .vrm (everyone, not only builders); saved with your identity ----
avatarUI = montarAvatar({ session, catalogo: catalogoAvatares, delMundo: avataresDelMundo(activos, estado?.avatares), origen: activos, billete: () => localStorage.getItem(GUARDA) });
// ---- U12: holes — click one (or E near it) and choose your picture: it goes up and the server fits it into the frame ----
let elegirObraVR: (id: string) => void = () => {}; // MIS-222: the VR menu's «Obra» view (below, once the menu exists)
const huecos = montarHuecos({ constructor, view, rellenar: soltar.rellenar, decir: (t) => soltar.decir(t), panel: constructorUI.ranuraFicha, vr: { activo: () => view.vr.active, elegir: (id) => elegirObraVR(id) } });
// ---- J4: a thing may carry a link (set in the inspector); a click on it opens it in a new tab, after confirming ----
const enlaces = montarEnlaces({ constructor, view, construyendo: () => construyendo(view) });
const gemelos = montarGemelos({ constructor, session, view, enlaces, abrible: enlaceAbrible }); // H6: «Imágenes del mundo», read by the screen reader; `__numinia.gemelos.lista()` for agents
const cable = montarCablePuerta({ constructor, disparadores, aqui: () => (session.entity >= 0 ? session.selfPosition(1) : null), decir: (t) => soltar.decir(t), panel: constructorUI.cajon("cable"),
  // what the blanks of the sentence may choose: the world's own things (the server still checks every choice on save)
  contexto: () => contextoDelCable({ objetos: constructor.lista(), movedores: movedores.lista(), misiones: misiones.libro(), sonidos: catalogoSonidos.tabla() }) });
// ---- D-042: a code lock opens its own keypad (HTML); a key lock keeps the plain J4 flow ----
const cerradurasPagina = montarCerradura({ cerradura: cerraduras });
// ---- U14: video controls — pause/resume (E, click or the controller in VR) and my own volume (slider, flat screen) ----
const videoMandos = montarVideoMandos({ lista: () => constructor.lista(), controlVideo: (id) => view.controlVideo(id), panel: document.getElementById("video-mandos")! });
alPrimerCuadro(() => cargarFrases().then((p) => import("./frases.ts").then((m) => m.montarFrases(p.frasesDePagina)))); // Y29: the fixed-phrases panel, after the first frame
alPrimerCuadro(() => import("./entorno.ts").then((m) => m.montarEntorno(ambiente, elementos, view, interruptorNaturaleza, constructorUI.cajon("entorno"), interruptorBase, constructor, [
  { id: "baculo", get etiqueta() { return tx("Director's Staff", "Báculo del Director"); }, get titulo() { return tx("Turn the Game Director's staff on or off for the whole world (whoever carries it directs). Only visible to, and changeable by, whoever directs here or is in charge. Saved in baculos.json.", "Encender o apagar el báculo del Director de juego de este mundo (quien lo lleva dirige) para todos. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en baculos.json."); }, get encendida() { return tx("Director's Staff on.", "Báculo del Director encendido."); }, get apagada() { return tx("Director's Staff off.", "Báculo del Director apagado."); }, interruptor: interruptorBaculo },
  { id: "asientos", get etiqueta() { return tx("Seats", "Asientos"); }, get titulo() { return tx("Turn the seats of this world on or off for everyone («E» next to a seat to sit). Only visible to, and changeable by, whoever directs here or is in charge. Saved in asientos.json.", "Encender o apagar los asientos de este mundo («E» junto a un asiento y te sientas) para todos. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en asientos.json."); }, get encendida() { return tx("Seats on.", "Asientos encendidos."); }, get apagada() { return tx("Seats off.", "Asientos apagados."); }, interruptor: interruptorAsiento },
  { id: "burbujas", get etiqueta() { return tx("Voice bubbles", "Burbujas de voz"); }, get titulo() { return tx("Turn the voice bubbles of this world on or off for everyone (inside one, only those inside hear each other; it is hearing privacy, not encryption). Only visible to, and changeable by, whoever directs here or is in charge. Saved in burbujas.json.", "Encender o apagar las burbujas de voz de este mundo (dentro de una, solo se oyen entre sí los que están dentro; es privacidad de oído, no cifrado) para todos. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en burbujas.json."); }, get encendida() { return tx("Voice bubbles on.", "Burbujas de voz encendidas."); }, get apagada() { return tx("Voice bubbles off.", "Burbujas de voz apagadas."); }, interruptor: interruptorBurbujas },
  { id: "dados", get etiqueta() { return tx("Dice", "Dados"); }, get titulo() { return tx("Turn the dice of this world on or off for everyone (the dice tower and /tirar). Only visible to, and changeable by, whoever directs here or is in charge. Saved in dados.json.", "Encender o apagar los dados de este mundo (la torre de dados y /tirar) para todos. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en dados.json."); }, get encendida() { return tx("Dice on.", "Dados encendidos."); }, get apagada() { return tx("Dice off.", "Dados apagados."); }, interruptor: interruptorDados },
  { id: "derribado", get etiqueta() { return tx("Downed state", "Estado derribado"); }, get titulo() { return tx("Turn the downed state of this world on or off for everyone (falling is not dying: a companion lifts you, or you return to the respawn point; you lose nothing). Only visible to, and changeable by, whoever directs here or is in charge. Saved in derribado.json.", "Encender o apagar el estado derribado de este mundo para todos (caer no es morir: un compañero te levanta o vuelves al punto de reaparición; no pierdes nada). Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en derribado.json."); }, get encendida() { return tx("Downed state on.", "Estado derribado encendido."); }, get apagada() { return tx("Downed state off.", "Estado derribado apagado."); }, interruptor: interruptorDerribado },
  { id: "espacios", get etiqueta() { return tx("Spaces", "Espacios"); }, get titulo() { return tx("Turn the private spaces of this world on or off for everyone (a corner the game master gives to a person: only they, their guests and who directs may enter). Off keeps the owners and what they placed. Only visible to, and changeable by, whoever directs here or is in charge. Saved in espacios.json.", "Encender o apagar los espacios privados de este mundo (un rincón que quien dirige da a una persona: solo entran ella, sus invitados y quien dirige) para todos. Apagados se guardan los dueños y lo que colocaron. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en espacios.json."); }, get encendida() { return tx("Spaces on.", "Espacios encendidos."); }, get apagada() { return tx("Spaces off.", "Espacios apagados."); }, interruptor: interruptorEspacios },
  { id: "sucesos", get etiqueta() { return tx("Events", "Sucesos"); }, get titulo() { return tx("Turn the world events of this world on or off for everyone (an event is announced to whoever is near, advances by itself and rewards every participant; the card shows the running one). Only visible to, and changeable by, whoever directs here or is in charge. Saved in sucesos.json.", "Encender o apagar los sucesos de este mundo (un suceso se anuncia a quien está cerca, avanza solo y premia a todos los que toman parte; la ficha enseña el que corre) para todos. Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en sucesos.json."); }, get encendida() { return tx("Events on.", "Sucesos encendidos."); }, get apagada() { return tx("Events off.", "Sucesos apagados."); }, interruptor: interruptorSucesos },
  { id: "espejo", get etiqueta() { return tx("Hermes mirror", "Espejo de Hermes"); }, get titulo() { return tx("Turn Hermes' health, the master lamp of this world's switch panel, on or off for everyone. The other features are switched with the panel's lamps (E or click). Only visible to, and changeable by, whoever directs here or is in charge. Saved in espejo.json.", "Encender o apagar la salud de Hermes, la lámpara maestra del panel de interruptores de este mundo, para todos. Las demás funciones se encienden con las lámparas del panel (E o clic). Solo lo ve y lo cambia quien dirige aquí o manda. Se guarda en espejo.json."); }, get encendida() { return tx("Hermes health on.", "Salud de Hermes encendida."); }, get apagada() { return tx("Hermes health off.", "Salud de Hermes apagada."); }, interruptor: interruptorEspejo },
], interruptoresFunciones, { subir: (f, campo) => soltar.subirFondo(f, campo), nivel: () => view.entorno.nivel }))); // t_45ef2f70: the builder's drawer mounts after the first frame. H4b: fondo y HDR subidos; H4/H8: environment and elements, inside the builder's «Entorno» drawer (ux2-dock)
// H7: the world's settings (title, picture, default avatar, people limit): the form below the switches (only who may), and the title in the tab follows the server
alPrimerCuadro(() => import("./ficha-mundo.ts").then((m) => m.montarFichaMundo({ ajustes: ajustesMundo, padre: constructorUI.cajon("entorno"), avatares: catalogoAvatares?.modelos.flatMap((x) => (x.id ? [{ id: x.id, nombre: x.nombre }] : [])) ?? [] })));
alPrimerCuadro(() => import("./burbuja.ts").then((m) => m.montarBurbuja({ burbujas, cartel: document.getElementById("burbuja-cartel")! }))); // burbujas v1: the small label while you are inside a bubble
let espaciosHud: Promise<unknown> | null = null; // Y50b: the card of MY space; the chunk is fetched only once the server says a space is mine (a world without spaces never loads it)
espacios.alCambiar((que) => { if (que === "tuyo" && espacios.mio().id) espaciosHud ??= import("./espacios.ts").then((m) => m.montarEspacios({ espacios })); });
alPrimerCuadro(() => import("./dados.ts").then((m) => m.montarDados({ dados, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), vista: view.dados }))); // dados v1: the dice card everyone near sees, the dice buttons beside a tower
let sucesosHud: Promise<unknown> | null = null; // Y48b: the card of the running event; the chunk is fetched only once the server publishes an event (a world without events never loads it)
sucesos.alCambiar((que) => { if (que === "lista" && sucesos.lista().length) sucesosHud ??= import("./sucesos.ts").then((m) => m.montarSucesos({ sucesos })); });
const contadoresPagina = montarContadores({ contadores, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) }); // D-044: the counters' panel (the sign in the world is the feature's own label)
alPrimerCuadro(() => import("./director.ts").then((m) => m.montarDirector({ dj: dirigir, ambiente, view, clase: misiones.clase }))); // N6: the Game Director (who may direct: STD-052 manage-rituals): scenes, narrator, summons
// ---- N16: «Gente» (L): go next to someone connected now; the light of every trip near you (none on tier D) ----
// ux2-gente: friends kept in this browser, the sheet of whoever you pick, and the small card when you click someone in the
// world (gente-tarjeta.ts). Silenciar = voz.ts drops their voice here; Bloquear = /bloquear; Denunciar = /denunciar.
const distanciaA = (q: number): number | null => { if (session.entity < 0) return null; const r = session.remotePositions().find((x) => x.id === q); if (!r) return null; const y = session.selfPosition(1); return Math.hypot(r.x - y.x, r.z - y.z); };
const llamarIA = montarLlamarIA({ llamar: llamarPagina, ia: iaPagina, burbuja: burbujaPagina, distancia: distanciaA, nombre: (q) => chatDePagina.nombres.get(q) ?? null, abrirAlEntrar: () => leerAjuste("llamar.abrirAlEntrar") === true, sinAbrirSolo: () => esTactil() || view.vr.active || view.ar.state !== "off", idioma: () => document.documentElement.lang });
/** Turn towards someone (the camera; the body follows it when you move) and wave: the house «saludar». «Gente» and the nearby list (V4) use this one door. */
const saludarA = (q: number) => {
  const r = session.remotePositions().find((x) => x.id === q), y = session.entity >= 0 ? session.selfPosition(1) : null;
  if (r && y) view.cam.mirarHacia(rumboHacia(y.x, y.z, r.x, r.z));
  return gestosDePagina.hacer("saludar");
};
const gente = montarGentePuerta({ viajar, llamar: { puede: llamarIA.puede, hablar: llamarIA.hablar }, barra: document.getElementById("barra-arriba"), orden: (t) => chatDePagina.decir(t),
  mundo: () => estado?.nombre ?? "",
  ia: iaPagina, idioma: () => document.documentElement.lang,
  baliza: (q, texto) => { const r = session.remotePositions().find((x) => x.id === q); if (!r) return { ok: false, why: tx("I don't know where they are from here.", "No sé dónde está desde aquí.") }; view.beacon(r.x, r.z, texto, 60_000); return { ok: true }; }, // ia-visible S7: where trips are off, «Ir hacia ella» marks where the AI is
  mirada: {
    avatar: (q) => avatarUI?.deQuien(q) ?? null,
    distancia: distanciaA,
    actividad: (q) => (pesca.flotadores().some((f) => f.quien === q) ? "Pescando" : gestosDePagina.deQuien(q) === "bailar" ? "Bailando" : null),
    nombre: (q) => chatDePagina.nombres.get(q) ?? null,
    baculo: (q) => baculo.lleva(q), // features/baculo: the staff badge next to the name of whoever directs
    burbuja: (q) => burbujas.de(q)?.etiqueta ?? null, // features/burbujas: the voice-bubble icon next to who is inside
  },
  voz: { silenciar: (q, si) => voz.silenciar(q, si), silenciado: (q) => voz.silenciado(q) },
  chat: (t) => cajaChat.abrir(t),
  saludar: saludarA,
  vista: view });
setTimeout(() => gente.pedir(), 3000); // once after joining: voices you silenced on an earlier visit stay silent
viajar.alDestello((d) => view.teletransporte.lanzar({ ...d, clave: d.quien === session.entity ? "self" : d.quien }));
const webPagina = montarWeb({ web: pantallasWeb, view }); // N17: web screens — iframe in the world (PC/phone), card + «Abrir fuera» in VR
const ancestrosPagina = montarAncestros({ ancestros, view }); // ancestros v1: the hall in 3D, the two panels, and the law + our rule on screen when the hologram answers you
// ---- mundo-hermes: the zones' floors and the switch lamps (/status `espejo`), and the card that opens when a thing is looked at ----
// mundo-hermes: entorno.json `tema: "black-and-white"` (told as /status `temaHud`) dresses the HUD; any other world never loads this
if (estado?.temaHud === "black-and-white") void Promise.all([import("./tema-byn.ts"), import("./mapa.ts")]).then(([t, m]) => { m.temaMapa(true); t.aplicarTemaByn(); }).catch((e) => console.warn(`[tema] no se pudo cargar el tema: ${(e as Error)?.message ?? e}`)); // i18n-ok: developer log / diagnostics report, not shown to the player
espejoCtl.configurar(estado?.espejo);
let espejoCard: Promise<unknown> | null = null;
// M6 the guide: loaded when the switch `guia` is on (nothing of it is in the start bundle); the frame loop below asks her for her step
let guiaPagina: { cuadro(dt: number): boolean } | null = null, guiaCarga = false;
const cargarGuia = (): void => { if (guiaCarga || !espejoCtl.interruptor.activa("guia") || !espejoCtl.vista()?.guia) return; guiaCarga = true; void import("./guia.ts").then((m) => { guiaPagina = m.montarGuia({ espejo: espejoCtl, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), forma: (k, f) => view.forma(k, f), mover: (k, x, z, r) => view.moverForma(k, x, z, r) }); }).catch((e) => { guiaCarga = false; console.warn(`[guia] no se pudo cargar: ${(e as Error)?.message ?? e}`); }); }; // i18n-ok: developer log / diagnostics report, not shown to the player
cargarGuia();
espejoCtl.alCambiar(() => cargarGuia());
// M7 embed mode: only when the page is framed AND `?embed=1` (or the world's /status says `espejo.embed`); a page that is not framed never downloads the bridge
if (window.parent !== window && (/[?&]embed=1\b/.test(location.search) || (estado?.espejo as { embed?: boolean } | null | undefined)?.embed)) void import("./espejo-embed.ts").then((m) => m.montarEmbed({ espejo: espejoCtl })).catch((e) => console.warn(`[embed] ${String(e)}`));
espejoCtl.alCambiar((que) => { if (que === "ficha" && espejoCtl.estado.ficha) espejoCard ??= import("./espejo.ts").then((m) => m.montarEspejo({ espejo: espejoCtl, viaje: viajar, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null) })).catch((e) => console.warn(`[espejo] no se pudo cargar la ficha: ${(e as Error)?.message ?? e}`)); }); // i18n-ok: developer log / diagnostics report, not shown to the player
// ---- pesca v1: nothing of it is in the start bundle; the HUD and the 3D arrive with the first fishing spot or float ----
let pescaHud: Promise<unknown> | null = null, pescaPagina: unknown = null; // N4: pescaPagina.manos (VR rod, gamepad) for the e2e
pesca.alCambiar(() => { if (!pesca.sitios().length) return; /* f2: fishing switched off: nothing to load */ pescaHud ??= import("./pesca.ts").then((m) => (pescaPagina = m.montarPesca({ pesca, view, session, hud: document.getElementById("pesca-hud")!, interaccion: () => interaccion }))).catch((e) => console.warn(`[pesca] no se pudo cargar la página de pesca: ${(e as Error)?.message ?? e}`)); }); // i18n-ok: developer log / diagnostics report, not shown to the player
// ---- dardos enlazados (E1): AR in ANY world shows the darts board of another one (the Alchemist Tower), through a second, light connection
// that exists only once something asks for it (./dardos-enlace.ts is its own chunk). What the link is = the engine's constant unless this world's
// dardos.json says otherwise (/status `dardosEnlace`); a world never links to itself nor when it has an AR board of its own. E2 puts the UI on it.
let ajusteEnlace = ajusteDeEstado(estado?.dardosEnlace);
let enlaceDardos: Promise<import("./dardos-enlace.ts").EnlaceDardosPagina> | null = null;
const dardosEnlace = {
  /** The link this page would use right now (`enlace` null + `motivo` when none): read-only, loads nothing. */
  vigente: () => enlaceVigente({ ajuste: ajusteEnlace, servidorActual: url, sitios: dardos.sitios() }),
  /** The link object (state, conectar, jugarEnPared, salir, cerrar, aceptar…), loading its chunk the first time; null when the link does not apply. */
  async enlace() {
    const v = dardosEnlace.vigente(); if (!v.enlace) return null;
    const e = v.enlace;
    return (enlaceDardos ??= import("./dardos-enlace.ts").then((m) => m.crearEnlaceDardos({ enlace: e, view, nombre: () => session.who?.nombre ?? tx("Guest", "Invitado"), mundo: () => nombreDelMundo || document.title })));
  },
};

// ---- dardos v1: the throwing view (mouse, flick, keys) and «En tu pared (AR)» arrive with the first dartboard ----
let dardosHud: Promise<unknown> | null = null;
dardos.alCambiar(() => { if (!dardos.sitios().length) return; /* f2: darts switched off: nothing to load */ dardosHud ??= import("./dardos.ts").then((m) => m.montarDardos({ dardos, view, session, hud: document.getElementById("dardos-hud")! })).catch((e) => console.warn(`[dardos] no se pudo cargar la página de dardos: ${(e as Error)?.message ?? e}`)); }); // i18n-ok: developer log / diagnostics report, not shown to the player

// ---- S6f: everything sounds through ONE door — the catalogue file if there is one, and if not the synthesised recipe; buttons,
// my steps, my jump and my landing are local, and what is shared (door, lock, machine, dice, darts, fish, teleport) is sent by the
// server. Lazy, so it stays out of the startup bundle. ----
alPrimerCuadro(() => import("./sonidos.ts").then(async (m) => { // t_45ef2f70: the house sounds (and the voice pool behind them) wait for the first frame; until then the notices keep their oscillator notes
  const { crearPuerta, ponerPuerta } = await import("../../packages/render/src/audio/sonar.ts");
  const puerta = ponerPuerta(crearPuerta());
  sonarServidor = (s) => puerta.sonar(s.id, { semilla: s.semilla, donde: s.donde ?? null });
  m.montarSonidos({ session, pesca, suelo: () => view.entorno.estado().suelo?.tipo ?? null, misiones }, puerta);
  // The ambient BED: only if the world asks for it in its sheet (`audio.ambiente`), and with the gain it says
  // (×0.042 by default, the volume its author wanted). On top rules the player's «ambiente» slider: at zero,
  // it does not even start. The SYNTHESISED beds and layers stay off except those the world names in `ambiente_sintetizado`.
  // The Director's scene can bring a bed of its own (escena@1 `ambiente`): it replaces the world's while the scene is on, and a
  // scene without one gives the world's back. Applied now (a scene may already be on) and at every scene change.
  const a = (await estadoP)?.audio;
  const ponerAmbiente = () => { if (a || dirigir.ambienteActual()) puerta.ambiente(ambienteDeEscena(dirigir.ambienteActual(), a)); };
  ponerAmbiente();
  dirigir.alCambiar((que) => { if (que === "actual") ponerAmbiente(); });
}).catch((e) => console.warn(`[sonidos] no se pudieron montar: ${(e as Error)?.message ?? e}`))); // i18n-ok: developer log / diagnostics report, not shown to the player

// ---- U10: the microphone (button or Q): your voice to who is near; theirs from where they stand ----
const subtitulos = montarSubtitulosPuerta({
  activo: () => leerAjuste("accesibilidad.subtitulosVoz") === true,
  nombre: (q) => chatDePagina.nombres.get(q) ?? null,
  relativa: (q) => { const r = session.entity < 0 ? undefined : session.remotePositions().find((x) => x.id === q); if (!r) return null; return { yaw: view.cam.yaw(), yo: session.selfPosition(1), otro: r }; },
  campoH: () => (360 / Math.PI) * Math.atan(Math.tan(Math.PI / 6) * (innerWidth / Math.max(1, innerHeight))), // vertical field assumed 60°
});
const voz = montarVoz({ subtitulos, session, view: { label: (t, text, ms) => view.label(t, text, ms), cam: view.cam, voz: (id, nivel) => view.voz(id, nivel) }, escribiendo, ajuste: leerAjuste, vr: { activo: () => view.vr.active, cerrada: () => condiciones.cerrada(), nota: (t) => view.vr.nota(t) }, decir: (t) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } } });

// ---- M18b: the Graboso (button or K): out = recording what your camera sees + your microphone, 30–60 s hard cap, then a clip to download ----
const graboso = montarGraboso({ lienzo: view.renderer.domElement, view, xr: { presentando: () => view.renderer.xr.isPresenting, espejo: view.espejoGrabar }, barra: document.getElementById("barra-arriba"), permiso: { libre: () => inventarioCtl.grabosoLibre(), alCambiar: inventarioCtl.alCambiar }, qa: { activa: () => qaAhora().activa, billete: () => localStorage.getItem(GUARDA) }, decir: (t) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } } });

// ---- J3: the chat box (Enter opens, Enter sends, Escape closes; a «Chat» button on touch screens) ----
const cajaChat = montarChat(chatDePagina, document.getElementById("chat")!);
montarPensando({ ia: iaPagina, nombre: (q) => chatDePagina.nombres.get(q) ?? null, distancia: distanciaA, idioma: () => document.documentElement.lang, raiz: document.getElementById("chat")! }); // t_466efdb8: «Ada está pensando…» with a tiny orb, under the chat list

// ---- M18 (trozos 2 y 3): «Compartir pantalla» (button or P): your screen on the nearest video screen of the world, seen by
// everyone near it through the server's relay (apps/plaza/pantalla-red.ts, WebCodecs), or in a floating window only you see ----
const decirPantalla = (t: string) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } };
montarVozQA({ activa: () => qaAhora().activa, billete: () => localStorage.getItem(GUARDA), decir: decirPantalla }); // QA: voice of the whole session; starts at the first gesture, only while QA is on
// The network side is a lazy chunk (first-load budget): it is fetched the first time a share is announced to this page or this page starts
// one. What arrives meanwhile is kept (a few hundred messages at most) and replayed to it in order; a viewer then waits for a key frame.
type PantallaRed = ReturnType<typeof MontarPantallaRed>;
let pantallaRedCargada: PantallaRed | null = null, pantallaRedPromesa: Promise<PantallaRed> | null = null;
const pantallaRedCola: ((r: PantallaRed) => void)[] = [];
const cargarPantallaRed = (): Promise<PantallaRed> => pantallaRedPromesa ??= import("./pantalla-red.ts").then((m) => {
  const r = m.montarPantallaRed({ session, view, decir: decirPantalla, nombreDe: (key) => String(constructor.objeto(key)?.nombre ?? ""), alPararPropia: (key) => compartir.alPararPropia(key) });
  pantallaRedCargada = r;
  for (const f of pantallaRedCola.splice(0)) f(r);
  return r;
});
const alCargar = (f: (r: PantallaRed) => void) => { if (pantallaRedCargada) { f(pantallaRedCargada); return; } if (pantallaRedCola.length < 300) pantallaRedCola.push(f); void cargarPantallaRed(); };
session.onPantallaEstado = (e) => alCargar(() => session.onPantallaEstado?.(e));
const pantallaRed = { get estado() { return pantallaRedCargada?.estado ?? { enviando: null, viendo: 0, tramasEnviadas: 0, saltadas: 0, bytesEnviados: 0, tramasVistas: 0, error: "" }; } };
const compartir = montarPantalla({
  view, escribiendo, construyendo: () => construyendo(view), red: { empezar: (k, s) => cargarPantallaRed().then((r) => r.empezar(k, s)), parar: () => { if (pantallaRedPromesa) void pantallaRedPromesa.then((r) => r.parar()); } },
  yo: () => (session.entity >= 0 ? session.selfPosition(1) : null),
  nombreDe: (key) => String(constructor.objeto(key)?.nombre ?? ""),
  decir: (t) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); const c = document.getElementById("chat-estado"); if (c) { c.textContent = t; setTimeout(() => { if (c.textContent === t) c.textContent = ""; }, 6000); } },
});

// ---- «Watch full screen»: seated before a 3D screen that shows a share or a video, an extra button (F) opens that picture full screen; local only, not offered in VR ----
// Lazy: its code is a chunk fetched the first time you sit while a screen shows something; a world without screens never downloads it.
{
  const sentadoAhora = () => { const k = asiento.mio(), v = k ? asiento.lista().find((c) => c.id === k) : undefined; return v ? { x: v.x, z: v.z, mira: v.mira } : null; };
  const espera = setInterval(() => {
    if (!sentadoAhora() || view.pantallasMostrando().length === 0) return;
    clearInterval(espera);
    void import("./pantalla-completa.ts").then((m) => {
      const pc = m.montarPantallaCompleta({
        view, escribiendo, sentado: sentadoAhora,
        teclaLibre: () => pesca.estado().fase === "nada" && document.getElementById("panel-construir")?.hidden !== false && !document.body.classList.contains("modo-foto") && !document.body.classList.contains("rueda-abierta"), // F reels while fishing, frames in the builder and the photo mode, and the wheel takes it
      });
      (globalThis as unknown as { __numinia?: Record<string, unknown> }).__numinia ??= {}; (globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia.pantallaCompleta = pc;
    });
  }, 500);
}

// ---- J4/J5: what you can use from close by (E, a click, the prompt button), conversations, the quest book (J) ----
const interaccion = montarInteraccion({ session, view, boton: document.getElementById("interactuar") as HTMLButtonElement, ofrece: (f, k) => misiones.ofrece(f, k) && pesca.ofrece(f, k) && dardos.ofrece(f, k) && cerradurasPagina.ofrece(f, k) && lucha.ofrece(f, k), ocupado: () => !!misiones.dialogo(), locales: (x, z, y) => [...asiento.cerca(), ...huecos.cerca(x, z, y), ...cerradurasPagina.cerca(x, z), ...videoMandos.cerca(x, z), ...llamarIA.cerca()], pinchar: (key) => huecos.pinchar(key) || enlaces.pinchar(key),
  persona: (x, y) => { const q = view.pickPerson(x, y); return q !== null && gente.tarjeta(q); } }); // ux2-gente: a click on someone = their card
misiones.alCambiar(() => interaccion.mirar()); // a conversation opens or a step changes: the prompt follows at once
acciones.conectar((r) => session.report(r)); // read at call time: the «Enviar el informe de la sesión» switch (menu-ajustes.ts) silences these too
// QA in the world: an answer of the QA adventure carries a verdict (pnj@1 option `qa`); the server tells this page and it goes to the session log as a `prueba` report.
// Marked `qa` whenever the server allows QA (the lenses when QA mode is on): the server keeps the report only in QA mode, so on any other server nothing is written.
misiones.alPrueba((prueba, veredicto) => { const q = qaAhora(); if (q.permitida) session.report({ k: "prueba", clave: prueba, veredicto, qa: marcaQA(q).qa ?? "prueba" }); });
view.manos.on((e) => { if (e.tipo === "soltar") acciones.registrar("soltar", { detalle: e.que }); else if (e.tipo === "salto") acciones.registrar("salto-manos"); });
{ const soltar = inventarioCtl.soltar.bind(inventarioCtl); inventarioCtl.soltar = (id, n) => { const r = soltar(id, n); if (r.ok) acciones.registrar("soltar", { detalle: "bolsa" }); return r; }; } // the Bolsa's «Soltar» (the panel and the VR card go through this)
{ const tirar = dados.tirar.bind(dados); dados.tirar = (expresion, sitio, oculta) => { const r = tirar(expresion, sitio, oculta); if (r.ok) acciones.registrar("dados", { detalle: expresionDeDados(expresion), activo: oculta === true }); return r; }; }
const xr = montarXR({ session, view, misiones, interaccion, enlaces, huecos }); // J4: + the ray points at things with a link and the trigger asks before opening // J10: hands in VR take, point and answer; what you took is in your hand
let condicionesXR: { tick(): void } | null = null; // condiciones/c4: the bubble inside the headset — loaded with the VR chunk below, only where the browser can present VR
montarDialogo(misiones, document.getElementById("dialogo")!, view, { // 11-11: the box stays beside whoever talks to you
  donde: (pnj) => { const v = session.features.stateOf("pnj").get(pnj); return v ? view.puntoEnPantalla(Number(v.x), Number(v.y ?? 0) + 1.7, Number(v.z)) : null; },
});
montarFlecha({ misiones }); // T3: idle costs nothing; with a step that points at a button it follows the button
const nombres = montarVerNombres(view); // U22: Alt / «Nombres» button / gamepad Back: every name; otherwise only who you look at and who speaks
misiones.alCambiar((que) => { if (que === "dialogo") view.hablando(misiones.dialogo() ? `pnj:${misiones.dialogo()!.pnj}` : null); }); // U22: the one you talk to shows its name
const libroUI = montarLibro(misiones, {
  boton: document.getElementById("misiones") as HTMLButtonElement, panel: document.getElementById("libro")!, linea: document.getElementById("mision-seguida")!,
  nota: document.getElementById("mision-nota")!, view, here: () => (session.entity >= 0 ? session.selfPosition(1) : null),
  oir: (fn) => session.features.tap(fn), ajuste: leerAjuste, // U14 (3): it opens by itself on accepting; a step done = a short sound
  banner: document.getElementById("mision-completada")!, // U14 (6): «Misión completada»
  evaluacion: document.getElementById("evaluacion")!, // P13: the end evaluation card
  ahora: document.getElementById("mision-ahora")!, // H3: the quest card while building
});
{ // 11-11: the quest card stays beside the person who gives the quests (the nearest person of the world), never over a panel
  const card = document.getElementById("mision-ahora")!;
  const quien = (): { x: number; y: number } | null => {
    const yo = session.entity >= 0 ? session.selfPosition(1) : null; let mejor: { x: number; y: number; z: number } | null = null, d2 = Infinity;
    for (const v of session.features.stateOf("pnj").values()) {
      if (v.oculto === true) continue; // a hidden person does not anchor the quest card
      const x = Number(v.x), z = Number(v.z), d = yo ? (x - yo.x) ** 2 + (z - yo.z) ** 2 : 0;
      if (d < d2) { d2 = d; mejor = { x, y: Number(v.y ?? 0), z }; }
    }
    return mejor ? view.puntoEnPantalla(mejor.x, mejor.y + 1.7, mejor.z) : null;
  };
  const a = anclar(card, quien, () => !card.hidden);
  new MutationObserver(() => { if (!card.hidden) a.seguir(); }).observe(card, { attributes: true, attributeFilter: ["hidden"] });
  if (!card.hidden) a.seguir();
}

// ---- Y1: the Inventario panel (L, «Inventario»): what you carry and your Reserva; the sheet shows its summary ----
const inventario = montarInventarioPuerta(inventarioCtl, document.getElementById("inventario-abrir") as HTMLButtonElement);

// ---- J5: minimap (corner), big map (M, «Mapa») and player sheet (I, «Ficha»); other branches' contracts are read
// from __numinia when present (misiones.objetivos/resumen, ajustes.abrir, chat.nombres) ----
const otros = () => (globalThis as unknown as { __numinia?: Record<string, unknown> }).__numinia ?? {};
// MIS-257 (t_fb535386): the map's «Ir» walks you there. ir-andando.ts only decides the direction each tick; readAxes below feeds it
// to the simulation as the stick, so walls and slopes work as for a person, and any hand on the controls stops it.
const andar = crearIrAndando({
  ahora: () => performance.now(),
  alTerminar: (f) => { if (f.motivo !== "cancelado" && f.motivo !== "llegada") anunciar(frase(f.motivo, f.destino.nombre)); mapa.andandoTermino(f); }, // the arrival is said by the map (quitarDestino)
});
let andarCorrer = false;
/** The id of a world object from a map marker's id (`c:objetos:<id>`); "" for anything else (a person, a mission, a spot). */
const idDeObjeto = (marca: string): string => (marca.startsWith("c:objetos:") ? marca.slice("c:objetos:".length) : "");
const mapa = montarMapaPuerta({ session, view, otros,
  andar: { ir: (d) => { const yo = session.entity >= 0 ? session.selfPosition(1) : null; return yo ? andar.empezar(d, yo) : { ok: false, motivo: "invalido" as const }; }, parar: () => andar.cancelar(), activo: () => andar.activo() },  alAgente: (q) => { mapa.cerrar(); if (view.personaEnPantalla(q) && gente.tarjeta(q)) return; gente.elegir(q); }, /* the big map is a modal dialog: close it so the card shows; an AI behind the camera gets her sheet in «Gente» instead */ alIr: (donde) => { constructorUI.alIr({ id: donde.id.replace(/^c:objetos:/, "") }); },
  /* MIS-240: a thing of the world picked on the map: «Editar» opens Construir on it (only when you may build and it is an object, not a person or a mission) */
  puedeEditar: (donde) => { const id = idDeObjeto(donde.id); return id !== "" && constructorUI.puedeEditar(id); }, alEditar: (donde) => constructorUI.editar(idDeObjeto(donde.id)), teletransporte: { activo: () => viajar.activo(), ir: (x, z, nombre) => viajar.irAPunto(x, z, nombre) } });
const cercanos = montarCercanos({ mapa, session, view, saludar: saludarA }); // V4: built from the map's markers (the same data an agent reads from the cards); `__numinia.cercanos.lista()` for agents and checks
// ---- N13: photo mode (P or the camera button): the photo owns the screen and the keys; your avatar stands still ----
const foto = montarFotoPuerta({ view, yo: () => (session.entity >= 0 ? session.selfPosition(1) : null), mapa, boton: document.getElementById("foto-abrir") as HTMLButtonElement, volverA: () => document.getElementById("camara-abrir"), ocupado: () => dardos.tirando(), registrar: (d) => acciones.registrar("foto", d),
  misiones, // P10: a quest's `foto` step hears the camera's pose (the server decides); a world without one never hears of it
  aparecer: { puede: () => (viajar.estado.recibido ? viajar.foto() : null), pedir: (s) => { viajar.aparecerEnFoto(s.x, s.y, s.z); } }, // N16: the world may put you at the photo's place
  portada: { puede: () => ajustesMundo.estado.puede && ajustesMundo.actual() !== null, usar: (f) => import("./foto-portada.ts").then((m) => m.ponerPortada(ajustesMundo, soltar.subirImagen, f)) }, // MIS-265: the photo as the world's cover
  decir: (t) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); } });
montarObjetivo({ lucha, interaccion });
montarCombate({ lucha, reducido: () => leerAjuste("accesibilidad.menosMovimiento") === true }); // combate nivel 2: the three skill slots (keys 1–3), with their cooldown shade — hidden until the page hears of fighting
const fuentesLucha = fuentesDeLucha(lucha); // the character HUD's Estado and Carga come from the lucha client (hud-personaje.ts reads them from __numinia)
// ux2-barra: your sheet (C, keymap v1) opens from your card, top left (hud-personaje.ts); no «Ficha» under the minimap any more
// «Tú» (C): the avatar you wear (its portrait: tu-logica.ts) and the world's name, read when the sheet draws
const botonFicha = document.getElementById("hud-personaje-abrir") as HTMLButtonElement;
{ // keymap v1: its name says the key in effect (Yours or Default), in both languages, so the language switch keeps it
  const rotularTu = (): void => {
    const k = teclas.etiqueta("ficha"), en = k ? `You (${k})` : "You", es = k ? `Tú (${k})` : "Tú", ahora = document.documentElement.lang === "es" ? es : en; // i18n-ok: both languages are stored side by side (data-en/data-es) so the language switch keeps the key
    for (const a of ["title", "aria-label"]) { botonFicha.setAttribute(`data-en-${a}`, en); botonFicha.setAttribute(`data-es-${a}`, es); botonFicha.setAttribute(a, ahora); }
  };
  rotularTu(); teclas.alCambiar(rotularTu);
}
let nombreDelMundo = estado?.nombre ?? "";
ajustesMundo.alCambiar((a) => { if (a.nombre) { nombreDelMundo = a.nombre; document.title = a.nombre; } }); // H7: the owner renames the world → every tab
// IA8 (M-11 groundwork): `?veria` opens a read-only panel that shows what an AI near you perceives (the bridge's `mirar`/`oir`, rebuilt from this page's own state). Off: nothing is loaded.
if (params.has("veria")) void import("./ver-ia.ts").then((m) => m.montarVerIA({
  ias: () => iaPagina.lista().map((x) => x.quien), escuchar: (fn) => session.features.tap(fn), anunciar: (t) => anunciar(t), idioma: () => document.documentElement.lang,
  fuente: () => { const p = session.selfPosition(1); return {
    mundo: location.host, ficha: nombreDelMundo || null, yo: { id: session.entity, x: p.x, y: p.y, z: p.z }, figuras: session.remotePositions().map((r) => ({ id: r.id, x: r.x, y: r.y, z: r.z })),
    nombre: (q) => (q === session.entity ? session.who?.nombre ?? null : chatDePagina.nombres.get(q) ?? null), ia: (q) => iaPagina.de(q), cosas: session.features.cards(),
    alcanzables: (x, z, y) => session.features.reachable(x, z, y), objetos: session.features.stateOf("objetos"), idModelo: (sha) => constructor.biblioteca.find((b) => b.modelo === sha)?.id ?? "subido",
  }; },
}).abrir(params.get("veria") === "abierto")).catch((e) => console.warn(`[veria] ${String(e)}`));
const miAvatar = () => avatarQueLlevas(catalogoAvatares?.modelos, avatarUI?.eleccion("yo"), session.entity);
const ficha = montarFicha({ session, view, desde: () => informe.bienvenidaMs, otros, avatar: miAvatar, mundo: () => nombreDelMundo,
  ...(catalogoAvatares?.modelos.length ? { cambiarAvatar: () => avatarUI?.abrir() } : {}) }, botonFicha);
montarBienes({ bienes, comprobar, ficha, boton: botonFicha, vitrina: (cv, model) => view.vitrina(cv, model) }); // N10: the sheet's «Inventario» = your goods, their receipts
// ---- U24: the phone layout (six controls while playing): only a phone profile loads it, desktop and VR never see it ----
if (enMovil) import("./movil.ts").then((m) => m.montarMovil({ interaccion, acciones: acts, ocultos: () => ocultos, saltar: pedirSalto, cajaChat, mapa, misiones, pesca, nombres, simulada: perfil().forzado && !matchMedia("(pointer: coarse)").matches })).catch((e) => console.warn(`[movil] no se pudo montar la disposición móvil: ${(e as Error)?.message ?? e}`)); // i18n-ok: developer log / diagnostics report, not shown to the player

// ---- determinism probe: replay the reference run here and compare with the server's number ----
const probe = { browser: -1, server: -1, ms: 0, done: false };
const runProbe = () => {
  const w = session.welcome!;
  const t0 = performance.now();
  probe.browser = replayFingerprint(referenceRecording(w.ref.seed, w.ref.ticks, w.ref.n));
  probe.ms = Math.round(performance.now() - t0);
  probe.server = w.ref.hash; probe.done = true;
};

// ---- input: keyboard and a touch joystick, both reduced to two int8 axes ----
const keys = new Set<string>();
addEventListener("keydown", (e) => { if (!escribiendo(e)) keys.add(e.code); }); // J3: typing never moves you
addEventListener("keyup", (e) => keys.delete(e.code)); // always: a key let go inside a box must not stay held
addEventListener("blur", () => keys.clear());
const joy = document.getElementById("joy")!, knob = document.getElementById("knob")!;
const JOY = enMovil ? { d: 130, k: 54, max: 52 } : { d: 110, k: 40, max: 45 };
if (enMovil) view.cam.ajustar({ zonaAndar: ZONA_ANDAR_MOVIL });
let touch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" || touch || view.cam.tieneDedo(e.pointerId)) return; // N1: right-half fingers turn the camera
  if (enMovil && !enZonaAndar(e.clientX, 0, innerWidth, ZONA_ANDAR_MOVIL)) return; // U24: outside the left third only the camera listens
  touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  joy.style.display = "block"; joy.style.left = `${e.clientX - JOY.d / 2}px`; joy.style.top = `${e.clientY - JOY.d / 2}px`;
});
addEventListener("pointermove", (e) => {
  if (!touch || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y, len = Math.hypot(dx, dy), max = JOY.max, k = len > max ? max / len : 1;
  touch.dx = (dx * k) / max; touch.dy = (dy * k) / max;
  knob.style.left = `${(JOY.d - JOY.k) / 2 + touch.dx * max}px`; knob.style.top = `${(JOY.d - JOY.k) / 2 + touch.dy * max}px`;
});
const endTouch = (e: PointerEvent) => { if (touch && e.pointerId === touch.id) { touch = null; joy.style.display = "none"; } };
addEventListener("pointerup", endTouch); addEventListener("pointercancel", endTouch);
/** Let go of everything the flat page holds (keys, the touch stick): the headset took over or the tab went away. */
function soltarEntradaPlana(): void {
  if (keys.size) keys.clear();
  if (touch) { touch = null; joy.style.display = "none"; }
}
addEventListener("visibilitychange", () => { if (document.hidden) soltarEntradaPlana(); });

// ---- J7b: the movement wheel (hold G, «Movimientos» on touch, Y on a gamepad); while open nobody walks ----
const avisar = (t: string) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); };
const rueda = montarRueda({ gestos: gestosDePagina, favoritosIniciales: FAVORITOS_INICIALES, aviso: avisar,
  haciendo: () => view.avatares().lista.find((a) => a.id === "yo")?.movimiento ?? null,
  // t_3f0e5846: the files of the move being pointed at are fetched while the person decides, so the first time it plays it does not wait
  alVer: (id) => view.precargarMovimientos(gestosDePagina.lista.find((m) => m.id === id)?.clips ?? []) });

/** P7/P15: the touch «Movimientos» button and the bar's buttons («Saludar», «Bailar», «Recoger», «Soltar») follow the world's `interfaz.ocultar` (the keys G, H, F and Q still work). */
const ponerOcultos = (nuevos: ReadonlySet<Ocultable>): void => {
  ocultos = nuevos;
  const si = ocultos.has("gestos"), rb = document.getElementById("rueda-boton"); if (rb && rb.hidden !== si) rb.hidden = si;
  if (interfazMundo) document.getElementById("mas")?.setAttribute("aria-label", interfazMundo.rotuloMas(nuevos)); // P15 c: the phone's «…» names only what it offers, also when a late /status hides the gestures after it was built
  versionAcciones = -1; refrescarAcciones();
};
ponerOcultos(ocultos);

/** MIS-257: is a hand on the controls (a key, the touch stick, the pad, the headset's stick, a jump)? Then the walk-by-itself gives way. */
function manoEnMandos(): boolean {
  const pad = view.cam.mando();
  return teclas.sujeta(keys, "adelante") || teclas.sujeta(keys, "izquierda") || teclas.sujeta(keys, "atras") || teclas.sujeta(keys, "derecha")
    || teclas.sujeta(keys, "saltar") || saltoPendiente || touch !== null || !!(pad && (pad[0] || pad[1])) || (view.vr.active && Math.hypot(...view.vr.axes()) > 0.2);
}
// RUN_EDGE close to 1: most of the stick's travel walks, only the very end runs
// (was 0.9 — reached with barely half the throw, so there was no way to just walk).
const RUN_EDGE = 0.97;
/** This tick's run flag from the flat-screen pace (readAxes sets it, readButtons sends it). */
let ritmoCorrer = false;
const rumboImpulso = crearRumbo(); // dash: the last way you pushed (or the camera's front)
impulsoDePagina.rumbo = () => rumboImpulso.dar(view.cam.yaw());
function readAxes(): [number, number] {
  andarCorrer = false; ritmoCorrer = false;
  if (andar.activo() && (condiciones.cerrada() || foto.activo())) andar.cancelar();
  if (andar.activo() && !rueda.abierta()) {
    const yo = session.entity >= 0 ? session.selfPosition(1) : null, e = yo ? andar.ejes(yo, manoEnMandos()) : null;
    if (e) { andarCorrer = e.correr; return [Math.round(e.x * STICK_MAX), Math.round(e.z * STICK_MAX)]; }
  }
  if (condiciones.cerrada()) { soltarEntradaPlana(); return [0, 0]; } // condiciones/c3: inside the bubble nobody walks (the server holds them too)
  if (rueda.abierta()) return [0, 0]; // J7b: choosing a move never walks (walking would end it)
  // motor-vr t_ab71cff0: while the headset presents, ITS input is the only source of movement. A flat-page input
  // left held when the headset took over (a touch whose pointerup never comes, a stale Gamepad-API pad, a key)
  // used to keep driving you whenever the VR stick sat at zero: measured on Pablo's Quest, 7.9 m/s in one fixed
  // direction with the controllers asleep and his hands tracked, until the world's edge. Drop them on the way in.
  if (foto.activo()) { soltarEntradaPlana(); return [0, 0]; } // N13: framing a photo, you stand still (the camera moves instead)
  if (view.vr.active) {
    soltarEntradaPlana();
    const [vx, vz] = view.vr.axes();
    return [Math.round(vx * STICK_MAX), Math.round(vz * STICK_MAX)];
  }
  let x = 0, z = 0;
  if (teclas.sujeta(keys, "izquierda")) x -= 1;
  if (teclas.sujeta(keys, "derecha")) x += 1;
  if (teclas.sujeta(keys, "adelante")) z -= 1;
  if (teclas.sujeta(keys, "atras")) z += 1;
  if (touch) { x = touch.dx; z = touch.dy; }
  const pad = view.cam.mando(); // N1: a gamepad's left stick
  if (pad && (pad[0] || pad[1])) { x = pad[0]; z = pad[1]; }
  [x, z] = haciaMundo(x, z, view.cam.yaw()); // N1: W walks where the camera looks
  if (view.ar.state === "placed") { const [ax, az] = view.ar.axes(); if (ax || az) { x = ax; z = az; } } // J8b: walk on the table
  else if (!session.volando()) { // the person's «Pace» (controles.ritmo): a shorter push, or the run flag with one; flying keeps Shift's meaning
    const { andar: an, correr: co } = session.ritmoMundo();
    const ritmo = String(leerAjuste("controles.ritmo") ?? "normal");
    // the touch stick is analog: a dead zone, then in proportion up to the pace, then a smooth ramp to the run at the edge (no step between the two); Shift still runs
    const shift = teclas.sujeta(keys, "correr"), conTecla = ritmoConTecla(ritmo, shift); // under «Always run», Shift walks
    const e = touch && !(pad && (pad[0] || pad[1])) && !shift ? empujePalanca(x, z, ritmo, an, co) : empujeRitmo(x, z, conTecla.ritmo, conTecla.corriendo || !!(touch && Math.hypot(touch.dx, touch.dy) >= RUN_EDGE), an, co);
    x = e.mx; z = e.mz; ritmoCorrer = e.correr;
  }
  return [Math.round(x * STICK_MAX), Math.round(z * STICK_MAX)];
}

// ---- J2: Space jumps (again in the air: higher), Shift held runs; on touch screens a «Saltar» button and the stick
// pushed to its edge runs; in VR, A or X jumps and the stick at its edge runs. A tap waits for the next 20 Hz tick ----
let saltoPendiente = false;
const saltoSostenido = crearSaltoSostenido(); // sim 5: held to the top = full jump, let go early = a shorter one
addEventListener("keydown", (e) => {
  if (!teclas.es(e, "saltar") || escribiendo(e)) return;
  e.preventDefault(); // no scrolling, no clicking the focused button
  if (!e.repeat) { saltoPendiente = true; saltoSostenido.tecla(true); }
});
addEventListener("keyup", (e) => { if (teclas.es(e, "saltar")) saltoSostenido.tecla(false); });
addEventListener("blur", () => saltoSostenido.tecla(false));
const pedirSalto = (): void => { saltoPendiente = true; }; // U24: the phone's big button (when nothing is near) and «…» jump through this
if (esTactil()) {
  const b = document.createElement("button");
  b.type = "button"; b.id = "saltar"; ligar(b, "textContent", "Jump", "Saltar"); ligar(b, "title", "Jump (again in the air: higher)", "Saltar (otra vez en el aire: más alto)");
  let porToque = false;
  b.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); porToque = true; saltoPendiente = true; saltoSostenido.boton(true); }); // not a joystick touch
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => saltoSostenido.boton(false));
  b.addEventListener("click", () => { if (!porToque) saltoPendiente = true; porToque = false; }); // screen readers click
  document.getElementById("acciones")!.prepend(b);
}
function readButtons(): number {
  let b = 0;
  if (condiciones.cerrada()) { saltoPendiente = false; return 0; } // condiciones/c3
  if (foto.activo()) { saltoPendiente = false; return 0; } // N13
  const saltoVrAr = view.vr.takeJump() || view.ar.takeJump(); // takeJump() is a once-only read: take it once
  if (saltoVrAr) saltoSostenido.otro(); // a VR / AR press cannot be held
  if (saltoVrAr || saltoPendiente) { saltoPendiente = false; if (!rueda.abierta()) b |= BTN_JUMP; }
  if (saltoSostenido.soltado() && !session.volando()) b |= BTN_JUMP_RELEASED; // sim 5: the key or button is up: a rise is cut short
  if (andarCorrer) b |= BTN_RUN; // MIS-257: a long walk-by-itself runs (ir-andando.ts), the last stretch walks
  if (view.vr.active) { if (view.vr.correr()) b |= BTN_RUN; return b; } // in VR only the headset's stick runs: its edge (RUN_EDGE, packages/render/src/vr-paso.ts) or a speed above 100 %
  if (ritmoCorrer) b |= BTN_RUN; // readAxes decided it this same tick: Shift, the touch stick's edge or a pace above the walk
  else if (session.volando() || view.ar.state === "placed") { const alBorde = touch && Math.hypot(touch.dx, touch.dy) >= RUN_EDGE; if (teclas.sujeta(keys, "correr") || alBorde) b |= BTN_RUN; }
  b |= botonesDeVuelo({ has: (c: string) => (c === "Space" ? teclas.sujeta(keys, "saltar") : keys.has(c)) }, session.volando() && !rueda.abierta()); // H2: while flying a held Space climbs and a held Ctrl descends (on foot Space jumps once per press, above); the server decides who flies
  return b;
}

// ---- AR (J8): the button exists only where the device can do immersive-ar; no WebXR (iPhone) = no button ----
const arBtn = document.getElementById("ar") as HTMLButtonElement;
// MIS-200 (t_9687b5fc): both entry buttons wait while the world still loads (boton-listo.ts); once it is ready they stay ready
const listoEntrada = crearListo();
const entradaLista = (): boolean => listoEntrada.actualizar(view.cargando(), performance.now());
const arLabel = (): Record<"off" | "searching" | "ready" | "placed" | "mezclada", string> => ({ off: tx("Enter AR", "Entrar en AR"), searching: tx("Look at a table or the floor… (leave)", "Mira una mesa o el suelo… (salir)"), ready: tx("Tap to place the plaza (leave)", "Toca para poner la plaza (salir)"), placed: tx("The plaza on your table · tap to move it (leave)", "La plaza en tu mesa · toca para moverla (salir)"), mezclada: tx("Mixed reality (via VR)", "Realidad mezclada (por VR)") });
const decirAviso = (t: string) => { const box = document.getElementById("avisos")!; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); };
view.arSupported().then((ok) => {
  if (!ok) return;
  arBtn.hidden = false; // the hidden ATTRIBUTE, not a style: the icon bar (tema.css) sets display on its buttons
  // the miniature (the plaza on your table): `enter()` must start the session in the click's own call stack (ar.ts), so nothing is awaited before it
  const entrarMiniatura = (): void => { void view.ar.enter().then((ok) => { if (!ok) { session.report({ k: "xr", modo: "ar", accion: "falla", detalle: view.ar.lastError }); decirAviso(mensajeFalloAR(view.ar.lastErrorName)); } }); };
  // dardos enlazados (E2): where the world has a link, the button opens a little chooser (the Tower's darts on your wall / the miniature). The
  // chooser is its own chunk, prefetched here so that opening it needs no wait; the darts' connection and norms are settled INSIDE it, before the
  // click that enters AR (ar-elegir.ts). No link (the Tower itself, `enlace: false`, an own AR board): the button is what it always was.
  let elegirAR: Promise<import("./ar-elegir.ts").ElegirAR> | null = null;
  const cargarElegir = (): Promise<import("./ar-elegir.ts").ElegirAR> => (elegirAR ??= Promise.all([import("./ar-elegir.ts"), import("./condiciones.ts")]).then(([m, c]) => m.crearElegirAR({
    enlace: dardosEnlace, view, condiciones: c.montarCondiciones, alMiniatura: entrarMiniatura, movil: () => enMovil, decir: decirAviso,
    falloAR: () => mensajeFalloAR(view.ar.lastErrorName), informarFallo: () => session.report({ k: "xr", modo: "ar", accion: "falla", detalle: view.ar.lastError }),
  })).catch((e) => { elegirAR = null; throw e; }));
  const sinElegir = (): void => { console.warn("[ar] no se pudo cargar la elección de AR: se entra con la maqueta"); }; // i18n-ok: developer log / diagnostics report, not shown to the player
  arBtn.onclick = () => {
    if (view.ar.state !== "off") { void view.ar.exit(); return; }
    if (!entradaLista()) { decirAviso(MOTIVO_PREPARANDO); return; }
    if (!dardosEnlace.vigente().enlace) { entrarMiniatura(); return; }
    // a link applies: the chooser. Its chunk is normally here already (prefetched below); if not, the chooser opens as soon as it has loaded (it enters AR on a later click anyway)
    void cargarElegir().then((c) => { if (view.ar.state === "off") void c.abrir(); }, sinElegir);
  };
  setTimeout(() => { if (dardosEnlace.vigente().enlace) void cargarElegir().catch(() => {}); }, 2500); // prefetch (the chunk only; nothing is connected)
});
setInterval(() => { // dardos v1: a minigame may hold the AR session
  const espera = !view.ar.jugando && view.ar.state === "off" && !entradaLista();
  const asp = aspectoBoton(!espera, view.ar.jugando ? tx("Darts on your wall (leave)", "Dardos en tu pared (salir)") : arLabel()[view.ar.state]);
  arBtn.textContent = asp.texto; arBtn.setAttribute("aria-disabled", String(asp.ariaDisabled));
  if (asp.titulo) arBtn.title = asp.titulo; else arBtn.removeAttribute("title");
}, 250);

// ---- VR (J6): same idea; the stick becomes the same two int8 intentions as keyboard and touch ----
const vrBtn = document.getElementById("vr") as HTMLButtonElement;
view.vrSupported().then((ok) => {
  if (!ok) return;
  vrDisponible = true;
  vrBtn.hidden = false;
  vrBtn.onclick = () => {
    if (view.vr.state !== "off") { void view.vr.exit(); return; }
    if (!entradaLista()) { decirAviso(MOTIVO_PREPARANDO); return; } // MIS-200 (t_9687b5fc): the world is still loading
    void view.vr.enter().then((ok) => { if (!ok) session.report({ k: "xr", modo: "vr", accion: "falla", detalle: view.vr.lastError }); });
  };
});
setInterval(() => { // the «…» menu's «Entrar en VR» clicks this button, so the gate above covers it too
  const espera = !view.vr.active && view.vr.state === "off" && !entradaLista();
  const asp = aspectoBoton(!espera, view.vr.active ? "Salir de VR" : "Entrar en VR");
  vrBtn.textContent = asp.texto; vrBtn.setAttribute("aria-disabled", String(asp.ariaDisabled));
  if (asp.titulo) vrBtn.title = asp.titulo; else vrBtn.removeAttribute("title");
}, 250);

// ---- AR ⇄ VR from the wrist menu (xr-cambio.ts): the menu ends one session and starts the other in the same press. If the browser wants a
// click for the new session (no activation survived the change) the change is left pending and this big flat button finishes it: its click is the activation.
{
  const b = document.createElement("button");
  b.id = "xr-reanudar"; b.type = "button"; b.hidden = true;
  b.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;padding:18px 28px;font:600 20px system-ui,sans-serif;border-radius:14px;border:0;background:#2fb8b0;color:#06222a;cursor:pointer";
  b.onclick = () => { void view.xr.reanudar().then((r) => { if (!r.ok) decirAviso(r.why); }); };
  document.body.appendChild(b);
  view.xr.alPendiente((a) => { b.hidden = a === null; if (a) b.textContent = a === "vr" ? tx("Enter VR", "Entrar en VR") : tx("Enter AR", "Entrar en AR"); });
}

// ---- the version, at the foot of the settings (16-10: «la versión, 0.1…, sin branding»): the semantic version
// of package.json (docs/VERSIONES.md, STD-019), nothing else on screen; the server's build (/status `version`, «<commit>
// <date>», what /health, the installer and the world zip carry) only as the tooltip, for whoever helps with a fault ----
const versionMotor = document.getElementById("version-motor");
if (versionMotor) versionMotor.textContent = `v${versionPaquete}`;
montarNovedades(versionPaquete); // t_bdc2c2db: «what's new», once per version this tab has not seen
void estadoP.then((st) => {
  if (!st) return;
  if (st.nombre) nombreDelMundo = st.nombre;
  if (st.idioma && st.idioma !== estado?.idioma) ponerIdiomaMundo(st.idioma); // late /status: the world's language is the default (a stored choice still wins)
  if (st.espejo && !estado?.espejo) espejoCtl.configurar(st.espejo); // late /status: same
  ajusteEnlace = ajusteDeEstado(st.dardosEnlace); // dardos enlazados: the link this world's server says (late /status: same)
  if (st.nombre) document.title = st.nombre; // ADR-074: the world's name (its aventura/ficha.json), also when Caddy or vite serve the page
  if (st.tema) aplicarTema(st.tema, document.documentElement); // its look: CSS variables tema.css reads; none = the house's
  if (st.interfaz) void import("./interfaz-mundo.ts").then((m) => { interfazMundo = m; const nuevos = m.ocultosDe(st.interfaz); if (nuevos.size !== ocultos.size || [...nuevos].some((g) => !ocultos.has(g))) ponerOcultos(nuevos); }); // a /status that came after the 1.5 s wait: the same buttons go away now
  if (versionMotor && st.version) versionMotor.title = `build ${st.version}`;
}).catch(() => {});

// ---- N1: full screen — a real button where the browser can do it (not iPhone), hidden while XR presents ----
const pantalla = document.getElementById("pantalla") as HTMLButtonElement;
if (document.fullscreenEnabled) {
  const pintar = () => {
    const oculto = view.vr.active || view.ar.state !== "off", texto = document.fullscreenElement ? tx("Exit full screen", "Salir de pantalla completa") : tx("Full screen", "Pantalla completa");
    if (pantalla.hidden !== oculto) pantalla.hidden = oculto;
    if (pantalla.title !== texto) { pantalla.title = texto; pantalla.innerHTML = `${icono(document.fullscreenElement ? "corners-in" : "corners-out")}<span class="solo-lector">${texto}</span>`; } // U11: an icon; ux2-barra: an entry of «Menú»
  };
  pantalla.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  pantalla.classList.add("solo-icono");
  pantalla.onclick = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); else void document.documentElement.requestFullscreen().catch(() => {}); };
  addEventListener("fullscreenchange", pintar);
  cadaVisible(pintar, 1000);
  alCambiarIdioma(() => { pantalla.title = ""; pintar(); }); // the new language rewrites the label at once
}

// ---- T1: tell the server how this player entered and how it is going (device, browser, XR, frames, ping,
// battery; no personal data). The server keeps it per session: GET /sesiones, npm run sesiones. ?pulso=ms ----
const PULSO_MS = Math.max(1000, Number(params.get("pulso")) || 10_000);
const medidorUI = montarMedidor({ activo: params.has("medidor"), view });
const medidor = medidorDeCuadros();
medidor.vigilar(); // B5: a hidden or frozen page is a pause, not a freeze; Long Animation Frames where the browser has them
const informe: { entrada: boolean; bienvenidaMs: number; primerCuadroMs: number; oculta: boolean; pulsos: number; carga?: { ocultaMs: number; msDesdeWelcome: number; piezas: number; pendientes: number; tope: boolean } } = { entrada: false, bienvenidaMs: 0, primerCuadroMs: 0, oculta: false, pulsos: 0 }; // C: `carga` = how the loading screen left (when, with how many pieces not ready, by the cap or not)
let bateria: { nivel: number; cargando: boolean } | null = null;
const modo = () => (view.vr.active ? "vr" : view.ar.state !== "off" ? "ar" : "plano");
const enviarEntrada = async () => {
  informe.entrada = true;
  const [vr, ar] = await Promise.all([view.vrSupported(), view.arSupported()]);
  const aparato = await leerAparato({ backend: view.backend, gpu: await view.gpu(), xr: { vr, ar } });
  const r: Record<string, unknown> = { k: "entrada", ...aparato, tiempos: { bienvenidaMs: informe.bienvenidaMs, primerCuadroMs: informe.primerCuadroMs, huellaMs: probe.ms }, huellaIgual: probe.browser === probe.server, origen: location.protocol.replace(":", ""), motorPagina: "plaza", ...marcaQA(qaAhora()) };
  if (!session.report(r)) session.report({ ...r, ua: String(r.ua).slice(0, 60), gpu: String(r.gpu).slice(0, 60) }); // too long: shorter texts
};
setInterval(async () => {
  if (!informe.entrada) return;
  bateria = (await leerBateria()) ?? bateria;
  const s = session.stats, mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  session.report({
    k: "pulso", modo: modo(), ...medidor.ventana(), objetivoFps: view.vr.active || view.ar.state !== "off" ? view.xrHz() || 72 : view.power.stats.targetFps,
    hzXR: view.xrHz(), escala: view.power.scale, modoBateria: view.power.battery, rttMs: s.rttMs, correcciones: s.corrections, visibles: s.visible,
    oculta: informe.oculta || document.hidden, bateria: bateria ?? undefined, errores: consola.resumen().errores, memoriaMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : undefined, ...marcaQA(qaAhora()),
  });
  informe.oculta = document.hidden; informe.pulsos++;
}, PULSO_MS);
addEventListener("visibilitychange", () => { if (document.hidden) informe.oculta = true; });
let modoAntes = "plano";
setInterval(() => { const m = modo(); if (m !== modoAntes) { session.report({ k: "xr", modo: m === "plano" ? modoAntes : m, accion: m === "plano" ? "sale" : "entra", detalle: m === "plano" ? "" : `${view.xrHz() || "?"} Hz` }); modoAntes = m; } }, 250);
// QA gap 4: what the page's console tells the session log. Every player: 5 errors of 160 characters. With `?qa=consola`: 50 of each, a stack, and the warnings.
const consola = crearCapturaConsola({ ...(modoCompleto(location.search) ? COMPLETO : POR_DEFECTO), report: (r) => session.report(r) });
addEventListener("error", (e) => consola.error(e.message, `${(e.filename ?? "").split("/").pop()}:${e.lineno}`, (e.error as { stack?: unknown } | null)?.stack));
addEventListener("unhandledrejection", (e) => { const r = e.reason as { message?: unknown; name?: unknown; stack?: unknown } | null | undefined; consola.error(r === undefined || r === null ? `rechazo sin motivo (${modo()})` : r.message ?? r.name ?? r, "promesa", r?.stack); }); // i18n-ok: developer log / diagnostics report, not shown to the player
if (consola.resumen().completo) { const avisar = console.warn.bind(console); let dentro = false; console.warn = (...a: unknown[]) => { avisar(...a); if (dentro) return; dentro = true; try { consola.aviso(a.map((x) => (typeof x === "string" ? x : x instanceof Error ? x.message : String(x))).join(" ")); } finally { dentro = false; } }; }
let lastDrawAt = 0;

// ---- loop: fixed 20 Hz client ticks inside the display loop, drawing blends between ticks ----
const TICK_MS = 1000 / TICK_HZ;
let lastActive = 0, lastSig = "", cost: { calls: number; triangles: number; cpuMs?: number } = { calls: 0, triangles: 0 };
const signature = () => { const s = session.entity >= 0 ? session.selfPosition(0) : null; let h = s ? s.x + s.z + s.y * 7 : 0; for (const r of session.remotePositions()) h += r.x * 3 + r.z + r.y * 5; return h.toFixed(2); };
let last = performance.now(), acc = 0, frames = 0, fps = 0, fpsT = last;
const rafaga = crearRafagaTicks(TICK_MS, last); // E2E3: at most RAFAGA_MAX_TICKS client ticks back to back, by the wall clock
setInterval(() => session.ping(), 1000);
// t_9cb3f636: the heartbeat. A background tab says so (its timers run slowly there), and says «I am back» the moment it is shown.
setInterval(() => session.latido(document.hidden), LATIDO_MS);
addEventListener("visibilitychange", () => session.latido(document.hidden));
// t_9cb3f636: the SERVER went silent (nothing received for ~1.5 s while the page is running and shown): say so in the world's connection
// notice (#mundo-lleno, role=alert) and take it away when traffic returns. The server itself waits 15 s before it lets go of a page, so
// a short stall heals by itself. When the socket does close, the page reconnects by itself (U1R, reconexion-ui.ts).
{
  const vigia = new VigiaServidor(performance.now());
  let visto = session.oidoEn, mostrado = false;
  setInterval(() => {
    if (conexionCerrada || session.entity < 0 || reconexion.activa()) return; // U1R: a lost socket has its own notice
    const ahora = performance.now();
    if (session.oidoEn > visto) { visto = session.oidoEn; vigia.recibido(visto); }
    vigia.barrer(ahora, document.hidden);
    if (vigia.callado === mostrado) return;
    mostrado = vigia.callado;
    const aviso = document.getElementById("mundo-lleno")!;
    if (mostrado) { aviso.textContent = tx("No answer from the world… waiting for the connection to come back.", "Sin respuesta del mundo… esperando a que vuelva la conexión."); aviso.hidden = false; }
    else aviso.hidden = true;
  }, BARRIDO_MS);
}
let mallaLista = false; // H4
let cargaOculta = false;
// B5: does the shared state ask for a ground (naturaleza / espacio base) that the view has not finished building? (`activa` of the view is true only after `aplicar` produced it)
const suelosPedidos = () => {
  let pideNaturaleza = false, pideBase = false;
  for (const [k, v] of session.features.allState()) {
    if (k === "naturaleza:mundo") pideNaturaleza = (v as { activa?: boolean } | null)?.activa !== false;
    else if (k === "espacio-base:mundo") pideBase = (v as { activa?: boolean } | null)?.activa !== false;
  }
  return { pideNaturaleza, pideBase };
};
view.cam.malla(session.barridoCamara); // P1: the camera sphere also stops at the world's collision mesh (houses), not only at boxes
let bienvenidaVista: unknown = null;
view.loop((now) => {
  const dt = Math.min(250, now - last); last = now;
  if (session.welcome && session.welcome !== bienvenidaVista) { bienvenidaVista = session.welcome; view.cam.llegar(); } // P1: each arrival starts in the world's view, facing its heading
  acc += dt;
  rafaga.rellenar(performance.now());
  if (acc >= TICK_MS) view.vr.ritmoMundo = session.ritmoMundo(); // VR asks for its human pace in the world's own (vr-paso.ts)
  while (acc >= TICK_MS) { if (rafaga.tomar()) { const [mx, mz] = readAxes(); mandoSostenido = mx !== 0 || mz !== 0; rumboImpulso.ejes(mx, mz); session.tick(mx, mz, readButtons()); } acc -= TICK_MS; } // E2E3: never more than RAFAGA_MAX_TICKS back to back (a stall's catch-up overflowed the server's input queue)
  // v9: the determinism probe (a replay, ~60 ms on a PC, ~230 ms at 4x slower CPU) runs after the first frame, not before it
  if (session.welcome && !probe.done && (informe.primerCuadroMs || document.hidden)) runProbe();
  if (session.welcome && !informe.bienvenidaMs) { informe.bienvenidaMs = Math.round(performance.now()); carga.etapa("bienvenida"); }
  const pedidos = cargaOculta ? null : suelosPedidos();
  const pendiente = pedidos ? sueloPendiente({ ...pedidos, naturalezaLista: view.naturaleza.activa, baseLista: view.espacioBase.activa }) : false; // B5: before this frame is drawn
  if (informe.bienvenidaMs && !mallaLista && !cargaOculta && carga.conMalla() && !pendiente && (view.espacioBase.activa || view.naturaleza.activa)) { mallaLista = true; carga.etapa("mundo"); } // H4 + B5: the ground (base or nature) is built
  if (probe.done && informe.primerCuadroMs && !informe.entrada) void enviarEntrada();
  // power policy (P2): skip the draw when hidden or when nothing changes; the 20 Hz ticks above never skip
  condicionesXR?.tick(); // condiciones/c4: the bubble inside the headset (nothing to do unless the bubble is up and VR is presenting)
  presencia.cuadro(now);
  const guiaMueve = guiaPagina?.cuadro(dt) ?? false; // M6: the guide's step (false and free when she is off)
  const enSecuencia = misiones.cuadro() || guiaMueve; // U14 (5): a sequence only this player sees moves its people (no work when none plays)
  const sig = lastSig; lastSig = signature();
  if (sig !== lastSig || keys.size > 0 || touch || view.vr.active || view.ar.state !== "off" || view.busy() || enSecuencia) lastActive = now;
  const active = now - lastActive < 600;
  const congelado = pausaCuadros > 0; if (congelado) pausaCuadros--; // Y25: the hit pause holds the last picture for a few frames (the ticks above went on)
  if (!congelado && (view.vr.active || view.ar.state !== "off" || view.power.shouldDraw(now, { hidden: document.hidden, active }))) {
    view.sync(session.entity >= 0 ? session.selfPosition(acc / TICK_MS) : null, session.remotePositions(now));
    view.sueloTerreno(session.sueloTerreno()); // avatares/suelo-relieve: hills count as ground for the avatars' clips and feet
    view.solidos(session.solidos()); // N1b: the camera does not go through solid things; avatars stand on them
    const t0 = performance.now();
    view.draw(dt / 1000);
    cost = view.lastFrame(); cost.cpuMs = Math.round((performance.now() - t0) * 100) / 100;
    if (view.power.reportCost(cost.cpuMs, dt, view.vr.active || view.ar.state !== "off")) view.applyPixelRatio(); // E1: in XR the headset owns the image size
    view.reguladorXR.cuadro(dt, cost.cpuMs); // E2: the image size inside the headset (does nothing outside XR)
    frames++;
    // T1: interval between draws against the target of the moment. A gap of 1 s or more is a freeze, counted apart
    // (B5), unless the page was hidden or frozen meanwhile; draw calls, triangles, programs and pixel ratio ride along
    const xr = view.vr.active || view.ar.state !== "off";
    const programas = view.programas(); // the pulse never carried the programs: `cost.programs` was never set (the live meter reads them from three)
    if (lastDrawAt) medidorUI.cuadro({ dtMs: now - lastDrawAt, cpuMs: cost.cpuMs, llamadas: cost.calls, triangulos: cost.triangles, programas, compilesTardios: view.compiles().tardias });
    medidorUI.pintar(now, { reposo: !active && !xr, topeFps: xr ? view.xrHz() || 72 : view.power.targetFps(active) }); // rest is on purpose: the meter says so
    if (lastDrawAt) medidor.cuadro(now - lastDrawAt, cost.cpuMs, xr ? view.xrHz() || 72 : view.power.targetFps(active), { dc: cost.calls, tri: cost.triangles, programas, ratio: xr ? view.reguladorXR.escala : view.power.pixelRatio(), xr, compilesTardios: view.compiles().tardias });
    if (lastDrawAt) view.posproceso.vigilar(now - lastDrawAt, active); // H12b: the effects' cost gate (level A only; a no-op when they are off)
    lastDrawAt = now;
    if (session.welcome && !informe.primerCuadroMs) { informe.primerCuadroMs = Math.round(performance.now()); primerCuadroDado(); }
    // MVL3 step 1 + B5 + C: fade the "Cargando" screen away once a frame was drawn with the ground built AND every piece within view
    // is ready (model, textures, shaders — view.cargaMundo()), or after the cap. The count is also what the screen writes («n de N piezas»).
    if (!cargaOculta) {
      const mundo = view.cargaMundo();
      const tot = tienda.totales(IMAGEN_PX[view.entorno.nivel]).arranque, est0 = tienda.estadisticas();
      carga.piezas({ listas: mundo.listas, total: mundo.total, ...(tot > 0 ? { bytes: { listos: est0.bytesDescargados + est0.bytesDeCache, total: tot } } : {}) }); // M16: its bytes, from the manifest
      const msDesdeWelcome = informe.bienvenidaMs ? Math.round(performance.now()) - informe.bienvenidaMs : 0;
      const est = estadoCarga({ welcome: !!session.welcome, mundoRecibido: session.stats.snapshots > 0, primerCuadro: true, sueloPendiente: pendiente, piezasPendientes: piezasPendientes(mundo), msDesdeWelcome });
      if (est !== "esperando") {
        cargaOculta = true; carga.ocultar(); view.cargaOculta();
        const pend = piezasPendientes(mundo);
        informe.carga = { ocultaMs: Math.round(performance.now()), msDesdeWelcome, piezas: mundo.total, pendientes: pend, tope: est === "tope" };
        if (est === "tope") console.warn(`[carga] the cap (${TOPE_CARGA_MS / 1000} s) fired: the loading screen left with ${pend} of ${mundo.total} pieces still not ready${pendiente ? " and the ground still pending" : ""}`); // i18n-ok: developer log
        session.report({ k: "carga", ...informe.carga });
      }
    }
  }
  if (now - fpsT >= 500) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; drawHud(); }
});

function drawHud() {
  const s = session.stats;
  const det = !probe.done ? "calculando…"
    : probe.browser === probe.server ? `<b>${hex(probe.browser)} = ${hex(probe.server)} ✓</b> (${probe.ms} ms)`
    : `${hex(probe.browser)} ≠ ${hex(probe.server)} ✗`;
  // Mobile UI audit: each line is its own block (before, a single 4-line <pre> ran off
  // the screen at 390 px — "white-space: pre" never wraps — leaving it cut off behind the minimap).
  // Each .linea clips with "…" instead of overflowing; the browser=server fingerprint (debugging, not
  // essential for playing) is hidden on narrow or touch screens via CSS (.detalle).
  const bateria = view.power.battery ? tx(" · battery mode", " · modo batería") : "", resolucion = view.power.scale < 1 ? tx(` · resolution ${Math.round(view.power.scale * 100)} %`, ` · resolución ${Math.round(view.power.scale * 100)} %`) : "";
  const rotuloTu = tx("You", "Tú"), rotuloVista = tx("connected in view", "conectados a la vista"), rotuloCorr = tx("corrections of your prediction", "correcciones de tu predicción"), rotuloHuella = tx("Fingerprint browser = server", "Huella navegador = servidor");
  if (!hud.hidden) hud.innerHTML = // U23: statistics are off by default; a hidden block is not rewritten twice a second
    `<div class="linea">Render: <b>${view.backend}</b> · ${fps} fps${bateria}${resolucion}</div>` +
    `<div class="linea">${rotuloTu}: ${session.who?.nombre ?? "…"} (avatar ${session.entity}) · ${rotuloVista}: ${s.visible + 1}</div>` +
    `<div class="linea">Ping: ${s.rttMs < 0 ? "—" : s.rttMs + " ms"} · ${rotuloCorr}: ${s.corrections}</div>` +
    `<div class="linea detalle">${rotuloHuella}: ${det}</div>`;
  if (view.vr.active) view.vr.setPanel([...xr.lineasPanel(), `${fps} fps · ${s.visible + 1} conectados · ping ${s.rttMs < 0 ? "—" : s.rttMs + " ms"}`, ...medidorUI.lineaVR()]); // J10: the quest first
}

// handle for automated checks (tools/e2e.mjs)
(globalThis as unknown as { __numinia: unknown }).__numinia = { conexion: reconexion.estado, pintar, gemelos, cercanos, ajustesMundo, session, view, condiciones, probe, espacios, sucesos, cost: () => cost, informe, constructor, constructorUI, chat: chatDePagina, cajaChat, misiones, interaccion, huecos, enlaces, videoMandos, mapa, andar, ficha, miAvatar, ambiente, elementos, voz, compartir, xr, baculo, burbujas, pesca, lucha, estado: fuentesLucha.estado, carga: fuentesLucha.carga, bienes, dardos, dardosEnlace, dados, contadores, contadoresPagina, pescaPagina: () => pescaPagina, dirigir, foto, viajar, ia: iaPagina, burbuja: burbujaPagina, presencia, llamar: { ...llamarPagina, ...llamarIA }, gente, web: pantallasWeb, webPagina, disparadores, cable, graboso, inventario: { ...inventarioCtl, abrir: inventario.abrir, cerrar: inventario.cerrar }, gestos: gestosDePagina, rueda, ancestros, ancestrosPagina, funciones: interruptoresFunciones, medidorVivo: medidorUI, espejo: espejoCtl, pantallaRed, libro: { abrir: libroUI.abrirEn, cerrar: () => libroUI.abrir(false) } }; // libro.abrir("insignias"), libro.cerrar(): the traveller's book on one section

// ---- t_5cff4f06: back to the city — hidden unless this world's mundo.ajustes.json sets ciudadUrl; ux2-barra: an entry
// of the bar's «Menú» (O), no longer a corner button ----
const ciudad = montarCiudad({ mundo: mundoPlaza, boton: document.getElementById("volver-ciudad") as HTMLButtonElement, icono });

// ---- rediseño v2 (story E): in VR, the wrist watch and the menu panel show what the computer's panels show. MIS-253: the three VR
// modules (menu, builder with the controller's ray, conditions panel) are one lazy chunk, fetched only where the browser can present
// VR: a computer or a phone without a headset never downloads them. `__numinia.menuVR` / `.constructorVR` appear when it lands ----
void view.vrSupported().then(async (ok) => {
  if (!ok) return;
  const [{ montarMenuVR }, { montarConstructorVR }, { montarCondicionesXR }, { montarPintarVR }, { montarEscribirVR }] = await Promise.all([import("./xr-menu.ts"), import("./constructor-xr.ts"), import("./condiciones-xr.ts"), import("./pintar-vr.ts"), import("./escribir-vr.ts")]);
  const n = (globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia;
  // J3c: typing in VR — the chat box as the system keyboard, or dictation; offered by what the browser can do, never by its name
  const cajaTexto = document.getElementById("chat-texto") as HTMLInputElement | null;
  const escribirVR = montarEscribirVR({ caja: cajaChat, input: cajaTexto, cajaEl: cajaTexto, enFoco: () => document.activeElement, decir: (t) => chatDePagina.decir(t, "cerca"), nota: (t) => { try { view.vr.nota(t); } catch { /* VR off */ } }, inmersivo: () => view.vr.active,
    env: () => { const w = window as unknown as { SpeechRecognition?: never; webkitSpeechRecognition?: never }; return { virtualKeyboard: (navigator as unknown as { virtualKeyboard?: unknown }).virtualKeyboard, cajaEnfocable: !!cajaTexto, SpeechRecognition: w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null, idioma: () => document.documentElement.lang }; } });
  const constructorVR = montarConstructorVR(constructor, view); // M22b-3: the same builder, picked and moved with a VR controller's ray
  const pintarVR = montarPintarVR({ pintar, view, puede: () => constructor.estado.puede, deshacer: () => constructor.deshacer() }); // J18b story 4: the controller's trigger paints (lazy chunk with the other VR modules)
  const menuVR = montarMenuVR({ vr: view.vr, n: () => n, ciudadUrl: ciudad.url, puedeConstruir: () => constructor.estado.puede, construirVR: constructorVR, pintarVR, escribir: escribirVR,
    nombre: () => session.who?.nombre ?? "Invitado",
    obra: { hueco: (id) => constructor.huecos().find((h) => h.id === id) ?? null, imagenes: () => constructor.imagenes(), poner: soltar.rellenarYa },
    // the same line «Tú» shows on the computer (avatar · world · how long), never the guest's raw id
    linea: () => lineaDeTu({ avatar: miAvatar()?.nombre, mundo: nombreDelMundo, ms: informe.bienvenidaMs > 0 ? performance.now() - informe.bienvenidaMs : 0 }),
    retrato: () => { const id = miAvatar()?.id ?? idAvatarDe(avatarUI?.eleccion("yo"), estado?.avatar); return id ? `/retratos/${id}-cuerpo.webp` : null; } });
  elegirObraVR = menuVR.elegirObra;
  condicionesXR = montarCondicionesXR({ condiciones, vr: view.vr as never, mundo: () => nombreDelMundo, soportado: () => vrDisponible }); // condiciones/c4
  Object.assign(n, { menuVR, constructorVR, pintarVR, escribirVR });
});

// ---- U11 + ux2-barra: the bar, top right — one thing, one place, one key. Left to right: Micrófono (Q) · Gente (L) ·
// Bolsa (I) · Cámara (P: foto, grabar, compartir pantalla) · Construir (B, builders only) | Avisos (N) · Menú (O: ajustes,
// pantalla completa, volver a la ciudad, teclas y ayuda). The order is CSS (`order`, tema.css ux2-barra): modules add
// their own buttons at different moments. The menus move the modules' own buttons in (menu-barra.ts): same ids, same
// handlers, same `hidden` rules ----
{
  const barra = document.getElementById("barra-arriba")!;
  const gear = document.getElementById("ajustes-abrir")!;
  // v2 paridad: icon, name and tooltip of every section come from the world's one list (menu-secciones.ts), the VR menu's too
  gear.classList.add("solo-icono"); rotularBoton(gear, "ajustes"); gear.title = nombreDe("ajustes"); // its key (O) is the «Menú»'s
  const mis = document.getElementById("misiones")!;
  rotularBoton(mis, "misiones", { visible: true, px: 18 });
  const invB = document.getElementById("inventario-abrir")!;
  invB.classList.add("solo-icono"); rotularBoton(invB, "bolsa");
  for (const id of ["construir", "microfono", "gente-abrir", "inventario-abrir", "vr", "ar"]) { const e = document.getElementById(id); if (e) barra.appendChild(e); }
  barra.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  const separador = document.createElement("span"); separador.className = "separador"; separador.setAttribute("aria-hidden", "true");
  barra.appendChild(separador);
  const botonBarra = (id: string, seccionId: string) => {
    const b = document.createElement("button"); b.type = "button"; b.id = id; b.className = "solo-icono";
    const tecla = seccion(seccionId).tecla; if (tecla) b.setAttribute("aria-keyshortcuts", tecla);
    rotularBoton(b, seccionId);
    barra.appendChild(b); return b;
  };
  const libre = () => !document.body.classList.contains("construyendo") && !document.querySelector("dialog[open]") && !foto.activo() && !dardos.tirando();

  // «Cámara» (P): photo, record (K still records on its own), share the screen (where the browser can)
  const camaraB = botonBarra("camara-abrir", "camara");
  const camara = montarMenuBarra({
    id: "camara-menu", barra, boton: camaraB, get etiqueta() { return tx("Camera", "Cámara"); }, tecla: "KeyP", accion: "camara", puedeTecla: libre,
    entradas: [document.getElementById("foto-abrir"), graboso.boton, document.getElementById("compartir-pantalla")].filter((b): b is HTMLButtonElement => b instanceof HTMLButtonElement),
  });
  // the camera button says what is running behind it: recording (red) or sharing (sea green)
  const pintarCamara = () => {
    const e = estadoCamara({ grabando: graboso.boton.getAttribute("aria-pressed") === "true", compartiendo: compartir.estado.compartiendo });
    if ((camaraB.dataset.estado ?? null) !== e) { if (e) camaraB.dataset.estado = e; else delete camaraB.dataset.estado; }
    const t = e === "grabando" ? tituloDe("camara") + ": " + tx("recording", "grabando") : e === "compartiendo" ? tituloDe("camara") + ": " + tx("sharing your screen", "compartiendo tu pantalla") : tituloDe("camara");
    if (camaraB.title !== t) camaraB.title = t;
  };
  new MutationObserver(pintarCamara).observe(graboso.boton, { attributes: true, attributeFilter: ["aria-pressed"] });
  cadaVisible(pintarCamara, 500); pintarCamara();

  // «Teclas y ayuda»: the keys of this page, from the help line (#help) every module already writes into
  const ayudaB = document.createElement("button"); ayudaB.type = "button"; ayudaB.id = "teclas-abrir";
  rotularBoton(ayudaB, "teclas");
  const ayudaDlg = crearDialogo({ id: "teclas", titulo: () => tx("Keys and help", "Teclas y ayuda"), tecla: "F1", accion: "ayuda", boton: ayudaB, alAbrir: () => {
    // keymap v1: the keys in effect (Yours if set, else the Default), from the one table of teclas.ts; the page's own help line adds what an object offers
    const lista = document.createElement("dl"); lista.className = "teclas-lista";
    let grupo = "";
    for (const f of filasDeTeclas()) {
      if (f.grupo !== grupo) { grupo = f.grupo; const h = document.createElement("dt"); h.className = "grupo"; h.textContent = grupo; const v = document.createElement("dd"); v.className = "grupo"; lista.append(h, v); }
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = f.tecla; dd.textContent = f.nombre; lista.append(dt, dd);
    }
    ayudaDlg.cuerpo.replaceChildren(lista);
  } });
  ayudaB.hidden = !!enMovil; // a phone names no key

  // «Menú» (O): settings, full screen, back to the city (only where the world names one), the keys
  const menuB = botonBarra("menu-abrir", "menu");
  montarMenuBarra({
    id: "menu-lista", barra, boton: menuB, get etiqueta() { return tx("Menu", "Menú"); }, tecla: "KeyO", accion: "menu", puedeTecla: () => !document.querySelector("dialog[open]"),
    entradas: [gear, document.getElementById("pantalla"), document.getElementById("volver-ciudad"), ayudaB].filter((b): b is HTMLButtonElement => b instanceof HTMLButtonElement),
  });
  Object.assign((globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia, { barra: { camara, menu: { abrir: () => document.getElementById("menu-abrir")?.click() } }, avatar: avatarUI });
}

// ---- N2: settings and capabilities (menu-ajustes.ts): gear + O, window.__numinia.ajustes / .capacidades. Applied here,
// before the first frame: the display loop above only draws from the next animation frame on ----
montarAjustes({ idiomaMundo: estado?.idioma, qaPermitida: qaServidor, view, session, params, funciones, numinia: (globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia });
vestirPaneles(); // the screens pack: the same frame on the book and the settings, now that both are mounted
alPrimerCuadro(() => import("./libro-codice-vigia.ts").then((m) => m.vigilarCodice(() => session))); // the book's Codex marks what you stood near (every 4 s, nothing while you stand still)
montarPulsaciones({ ajuste: leerAjuste });
// QA1: `__numinia.qa` for agents (the entry and pulse reports carry the mark only when QA is on).
Object.assign((globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia, { qa: { get permitida() { return qaAhora().permitida; }, get activa() { return qaAhora().activa; }, get lentes() { return qaAhora().lentes; }, get ignoradas() { return qaAhora().ignoradas; }, estado: qaAhora } });
if (qaAhora().ignoradas.length || qaAhora().pedidaSinPermiso) console.warn(qaAhora().pedidaSinPermiso ? "[qa] ?qa= ignored: this server does not allow QA mode (start it with MOTOR_QA=1)" : `[qa] unknown lenses ignored: ${qaAhora().ignoradas.join(", ")}; known: ${LENTES_QA.join(", ")}`); // i18n-ok: developer log
// D-076: the sun that follows the real one, only for a world that offers it AND a player who accepted (sol-real.ts)
const solReal = montarSolReal({ view, ajustes: (globalThis as unknown as { __numinia: { ajustes: Parameters<typeof montarSolReal>[0]["ajustes"] } }).__numinia.ajustes, decir: (t) => { const box = document.getElementById("avisos"); if (!box) return; const p = document.createElement("p"); p.textContent = t; box.appendChild(p); while (box.childElementCount > 3) box.firstElementChild!.remove(); } });
Object.assign((globalThis as unknown as { __numinia: Record<string, unknown> }).__numinia, { solReal });

