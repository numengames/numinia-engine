// objetos — declaration (H1, parity with Hyperfy2's blueprints + entities). Things placed in the world that stay:
// a model (by its sha256), where it is, how it is turned and scaled, its name. Built live by whoever may build
// (api.puede: the world's roles, H3; whether @todos builds is stored in the world — /construir todos|nadie).
// The zone's list reaches everyone who enters (no `at`: scenery is seen from afar); changes go to the whole zone.
import { defineFeature } from "../../packages/feature/src/index.ts";
import type { Fields } from "../../packages/feature/src/index.ts";
import { textoObjetos } from "./textos.ts";

export const PASO = { pos: 0.01, grados: 0.1, escala: 0.01 } as const;
/** Most things one zone holds (the whole list reaches whoever enters: measured in test/objetos.test.ts). */
export const OBJETOS_MAX = 2000;
/** The solid things the simulation honours (packages/sim SOLIDS_MAX; features cannot import sim, test/solidos-tope.test.ts keeps the two equal): a builder who
 * makes one more solid is told it will not stop anyone (`aviso`), the thing still lands. */
export const SOLIDOS_TOPE = 512;
/** J18b story 6 — what the SERVER lets a brush put in a world (objetos `colocar`/`duplicar`, features/objetos/server.ts; limits.json `strokes_per_builder` and
 * `stroke_world_triangles_server`): live strokes per person; stroke triangles in the whole world (points × 16: 8 sides, 2 triangles a segment, flat caps);
 * `puntosMax` is a file's most points (packages/net/src/ficheros.ts TRAZO.puntosMax; features cannot import net, a test keeps the two equal), what an unreadable file counts as. */
export const TRAZOS = { porConstructor: 40, triangulosPorPunto: 16, triangulosMundo: 300_000, puntosMax: 600 } as const;
/** Changes each builder can undo. */
export const DESHACER_MAX = 50;
/** IA4: an inhabitant AI builds on a person's request (intent `encargo`): how long one lasts (ticks, 20 Hz; the AI renews it), the farthest the person may stand from the AI (m) and the most things a day the world's file may allow per person. */
export const ENCARGO_TICKS = 200;
export const ENCARGO_DISTANCIA_M = 60;
export const ENCARGO_TOPE_MAX = 1000;

const X = { kind: "fixed", min: -2000, max: 2000, step: PASO.pos } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: PASO.pos, default: 0 } as const;
const GIRO = { kind: "fixed", min: -180, max: 180, step: PASO.grados, default: 0 } as const;
const ESCALA = { kind: "fixed", min: 0.05, max: 50, step: PASO.escala, default: 1 } as const;
const ID = { kind: "text", maxBytes: 16 } as const;
const NOMBRE = { kind: "text", maxBytes: 60, default: "" } as const;
/** M22c: a tag the page puts on every message of ONE group action (move several, delete several together); the
 * server folds every message with the same tag (within the same instant) into a single undo step. "" = no group. */
const LOTE = { kind: "text", maxBytes: 16, default: "" } as const;
/** M22: what a transform may hold (the schema's own numbers), for builders that clamp before asking. */
export const LIMITES = { x: [X.min, X.max], y: [Y.min, Y.max], z: [X.min, X.max], giro: [GIRO.min, GIRO.max], escala: [ESCALA.min, ESCALA.max] } as const;

/** Where a thing is and how it is turned (degrees: yaw ry, then pitch rx, then roll rz) and scaled. */
const DONDE: Fields = { x: X, y: Y, z: X, rx: GIRO, ry: GIRO, rz: GIRO, sx: ESCALA, sy: ESCALA, sz: ESCALA };

/** U10: what a thing is. modelo = a .glb; imagen = a picture on a plane (png, jpg, webp); video = a screen that plays a
 * looped video (mp4, webm); sonido = a sphere of sound (mp3, ogg): inside it you hear the file, its radius is the scale;
 * J18b: trazo = a brush stroke painted in VR (a .trazo file, trazo@1 in packages/net/src/ficheros.ts; the renderer draws it in a later story). */
export const TIPOS = ["modelo", "imagen", "video", "sonido", "trazo"] as const;
export type Tipo = (typeof TIPOS)[number];
/** Which file extensions each kind takes (the server checks /a/<sha256>.<ext> exists). */
export const EXTENSIONES: Record<Tipo, readonly string[]> = { modelo: ["glb"], imagen: ["png", "jpg", "webp"], video: ["mp4", "webm"], sonido: ["mp3", "ogg"], trazo: ["trazo"] };
const TIPO = { kind: "enum", values: TIPOS, default: "modelo" } as const;
const EXT = { kind: "text", maxBytes: 5, default: "glb" } as const; // 5: «trazo» (J18b)
const VOLUMEN = { kind: "fixed", min: 0, max: 1, step: 0.01, default: 1 } as const;
/** U11: who hears a sound or a video: only inside its bubble, the whole zone, or everyone in the world. */
export const ALCANCES = ["burbuja", "zona", "todos"] as const;
const ALCANCE = { kind: "enum", values: ALCANCES, default: "burbuja" } as const;
/** H5: which mixer group a sound or a video belongs to (the sliders of Ajustes → Sonido): «musica» lowers with the music
 * volume, «efectos» with the effects one, «ambiente» is the bed of a place. «auto» = the engine's default (a long loop is
 * ambient, a short sound is an effect, a video is music). */
export const GRUPOS = ["auto", "musica", "efectos", "ambiente"] as const;
export type Grupo = (typeof GRUPOS)[number];
const GRUPO = { kind: "enum", values: GRUPOS, default: "auto" } as const;
/** U11: a video's bubble of sound, in metres (a sphere of sound uses its scale as its radius). */
const RADIO = { kind: "fixed", min: 0.5, max: 200, step: 0.1, default: 8 } as const;
/** U10: a box in metres (the solid's world box in the state; the model's own box, unscaled, in `ajustar`). */
const CAJA_V = { kind: "fixed", min: -2000, max: 2000, step: PASO.pos, default: 0 } as const;
const CAJA: Fields = { bx0: CAJA_V, by0: CAJA_V, bz0: CAJA_V, bx1: CAJA_V, by1: CAJA_V, bz1: CAJA_V };

/** M6: how a thing collides with people. ninguna = walked through; caja = its world box (what `solido: true` meant up
 * to version 5, and still means: `solido` stays as the box flag the simulation reads); malla = the model's own
 * triangles (M6 h3-h7 build the mesh collider; until then a `malla` thing also keeps its box, so it never collides
 * worse than `caja`). `colisionDe` reads a saved v5 thing (no `colision` yet) as `caja` when it was solid. */
export const COLISIONES = ["ninguna", "caja", "malla"] as const;
export type Colision = (typeof COLISIONES)[number];
const COLISION = { kind: "enum", values: COLISIONES, default: "ninguna" } as const;
export function colisionDe(o: { colision?: unknown; solido?: unknown } | Record<string, unknown> | undefined | null): Colision {
  const c = String(o?.colision ?? "");
  if (c === "caja" || c === "malla") return c;
  return o?.solido === true ? "caja" : "ninguna";
}

/** A thing that turns by itself (data only, no verb): the axis it spins around, in its own axes after its placed turn («ninguno» = it does not
 * spin), and the turns a minute (negative = the other way). The page turns it frame by frame, on top of where the state puts it: nothing is
 * sent, the simulation never sees it, and it stands still with «reduce motion», far away or behind you (packages/render/src/giro.ts). */
export const GIRA_EJES = ["ninguno", "x", "y", "z"] as const;
export type GiraEje = (typeof GIRA_EJES)[number];
/** Most turns a minute (packages/render/src/giro.ts GIRO_VPM_MAX; features cannot import render, a test keeps the two equal). */
export const GIRA_VPM_MAX = 120;
const GIRA_EJE = { kind: "enum", values: GIRA_EJES, default: "ninguno" } as const;
const GIRA_VPM = { kind: "fixed", min: -GIRA_VPM_MAX, max: GIRA_VPM_MAX, step: 0.1, default: 0 } as const;

/** U12: a hole (hueco) is a picture in a frame that waits for a work: its frame's inside, in metres (0 = not a hole). */
const HUECO_M = { kind: "fixed", min: 0, max: 50, step: PASO.pos, default: 0 } as const;
/** U12: the smallest side of a hole, in metres. */
export const HUECO_MIN_M = 0.1;
/** U12: the most pixels per side a picture may have to go in a hole (the server refuses more: limits.json
 * hole_image_px_max). The page makes a bigger one HUECO_PX_PAGINA on its longest side before uploading it. */
export const HUECO_PX_MAX = 4096;
export const HUECO_PX_PAGINA = 2048;
/** U12: the scale (the plane's height, metres; it is as wide as the picture's proportion) that puts a picture of
 * `px` × `py` pixels whole inside a hole of `ancho` × `alto` metres: centred, never distorted, never past the frame
 * (rounded down to the scale's step). Below the smallest scale (ESCALA.min) the picture is too long for that frame: the
 * server refuses it. The server decides with it; the page and agents may use it to preview. */
export function encajar(ancho: number, alto: number, px: number, py: number): number {
  const s = Math.min(alto, (ancho * py) / px);
  return Math.min(ESCALA.max, Number((Math.floor(s / PASO.escala + 1e-6) * PASO.escala).toFixed(2)));
}
/** U12: the smallest scale a thing may have (a picture fitted below it is too long for its frame). */
export const ESCALA_MIN = ESCALA.min;

/** J4: longest link a thing may carry («enlace»), in bytes. */
export const ENLACE_MAX = 300;
/** Loopback hosts: the only ones plain http is allowed for (tests on this machine). */
const ENLACE_LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** J4: is this a link a thing may open («clic sobre cosas del mundo»)? "" clears it. Returns why not, or "" when ok:
 * a full https URL (http only for this machine, in tests), no user:password, not longer than ENLACE_MAX bytes. */
export function motivoEnlace(valor: unknown, idioma?: string): string {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoObjetos(idioma, clave, vars);
  const s = String(valor ?? "").trim();
  if (!s) return "";
  if (new TextEncoder().encode(s).length > ENLACE_MAX) return tx("enlace_largo", { max: ENLACE_MAX });
  let u: URL;
  try { u = new URL(s); } catch { return tx("enlace_incompleto"); }
  if (u.username || u.password) return tx("enlace_usuario");
  const local = ENLACE_LOCAL.has(u.hostname.toLowerCase());
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return tx("enlace_https");
  return "";
}

export const objetos = defineFeature({
  id: "objetos",
  version: 8, // J18b: + tipo «trazo» and ext up to 5 bytes (the enum and the text grew: new wire layout); T1 (no bump: a server-only event, nothing on the wire or in the saved state): + event hizo; U10: + tipo/ext, oculto, volumen, solido + world box, intent ajustar; U11: + alcance, radio; H5: + grupo (additive); U12: + holes; M6: + colision (additive: solido stays); M22c: + lote (deshacer agrupado); J4: + enlace; giraEje/giraVpm (additive state fields, no bump: a thing that turns by itself, client only); J18b `cupo` + event `cabe` (additive, no bump: the page asks before it uploads a stroke); moverCon (additive intent: one message moves a thing and its companion, no bump)
  describe: "Cosas colocadas en el mundo que se quedan (un modelo 3D con su sitio, giro, escala y nombre). Quien tiene permiso de construir las coloca, mueve, duplica, fija, borra y deshace en directo; todos lo ven al momento y sobrevive a los reinicios. Un hueco es un cuadro que espera su obra: se pincha, se elige una imagen y el servidor la encaja.",
  store: { describe: "Por objeto, quién lo colocó y cuándo (`a:<id>`), por persona lo que la IA le colocó hoy (`e:<id>`, IA4), su caja propia si es sólido (`c:<id>`) y, si es un hueco, el cartel al que vuelve al vaciarlo (`v:<id>`); y el contador de ids (`siguiente`). Nunca va a las páginas." },
  state: {
    describe: "Una entrada por objeto (clave = su id). modelo = sha256 del .glb (el fichero está en /a/<sha256>.glb). Giros en grados. decorado = sin nombre a propósito (como alt=\"\"); fijado = no se mueve ni se borra hasta soltarlo. tipo = modelo, imagen, video o sonido (una esfera: dentro se oye el fichero; su radio es la escala); ext = la extensión del fichero (/a/<sha256>.<ext>); oculto = la esfera no se ve al jugar (sí al construir); volumen 0-1; alcance = quién oye un sonido o un vídeo (burbuja, zona, todos); grupo = en qué grupo del mezclador suena (auto, musica, efectos, ambiente; H5); radio = la burbuja de sonido de un vídeo (m); colision = cómo chocan las personas con él (ninguna: se atraviesa; caja: su caja en el mundo; malla: los triángulos del modelo, M6); solido = colision distinta de ninguna (bx0…bz1: su caja en el mundo, la calcula el servidor); huecoAncho × huecoAlto > 0 = es un hueco (U12): una imagen en un marco de ese tamaño (m) que espera su obra; huecoLleno = ya la tiene; giraEje (ninguno, x, y, z) y giraVpm (vueltas por minuto, negativo = al revés) = gira sola sobre ese eje suyo, solo en la página de quien la mira: ni red ni simulación, y quieta con «reducir movimiento», lejos o a tu espalda.",
    fields: { modelo: { kind: "text", maxBytes: 64 }, ...DONDE, nombre: NOMBRE, decorado: { kind: "bool", default: true }, fijado: { kind: "bool", default: false }, animar: { kind: "bool", default: true },
      tipo: TIPO, ext: EXT, oculto: { kind: "bool", default: false }, volumen: VOLUMEN, solido: { kind: "bool", default: false }, colision: COLISION, ...CAJA, alcance: ALCANCE, radio: RADIO, grupo: GRUPO,
      huecoAncho: HUECO_M, huecoAlto: HUECO_M, huecoLleno: { kind: "bool", default: false },
      enlace: { kind: "text", maxBytes: ENLACE_MAX, default: "" }, giraEje: GIRA_EJE, giraVpm: GIRA_VPM },
    card: { role: "objeto", name: "{nombre}", at: ["x", "z"], actions: ["mover", "girar", "duplicar", "borrar"] },
    persist: true,
  },
  intents: {
    colocar: {
      describe: "Poner en el mundo un modelo (por su sha256) de la biblioteca o subido a este servidor (H9: PUT /a/<sha256>.glb) en un sitio. Sin nombre, tiene que ir decorado: true.",
      spoken: "colocar un objeto",
      fields: { modelo: { kind: "text", maxBytes: 64 }, x: X, y: Y, z: X, ry: GIRO, nombre: NOMBRE, decorado: { kind: "bool", default: true }, tipo: TIPO, ext: EXT },
    },
    mover: { describe: "Poner un objeto en otro sitio, con otro giro y otra escala (todo a la vez, como lo deja el gizmo). M22c: `lote` agrupa varios movimientos (de objetos distintos) en un solo paso de deshacer.", spoken: "mover un objeto", fields: { id: ID, ...DONDE, lote: LOTE }, rate: { perSecond: 10, burst: 20 } },
    moverCon: { describe: "Mover un objeto Y a su compañero de una sola vez (una pieza que va pegada y cambia por su cuenta: la boca de una criatura, un ala, una puerta): `con` toma el mismo sitio, giro y escala (x, y, z, rx, ry, rz, sx, sz) y solo su altura de escala es suya (`syCon`). Cuesta un solo mensaje y un solo paso de deshacer, no dos. Mismo permiso y mismo tope que `mover`.", spoken: "mover un objeto con su pieza", fields: { id: ID, ...DONDE, con: ID, syCon: ESCALA, lote: LOTE }, rate: { perSecond: 10, burst: 20 } },
    girar: { describe: "Girar un objeto sobre sí mismo (grados; positivo = a la izquierda vista desde arriba).", spoken: "girar un objeto", fields: { id: ID, grados: GIRO } },
    duplicar: { describe: "Hacer una copia de un objeto un metro al lado.", spoken: "duplicar un objeto", fields: { id: ID } },
    borrar: { describe: "Quitar un objeto del mundo. M22c: `lote` agrupa el borrado de varios en un solo paso de deshacer.", spoken: "borrar un objeto", fields: { id: ID, lote: LOTE } },
    fijar: { describe: "Fijar un objeto (nadie lo mueve ni lo borra) o soltarlo. M22c: `lote` agrupa varios en un solo paso de deshacer.", spoken: "fijar un objeto", fields: { id: ID, fijado: { kind: "bool" }, lote: LOTE } },
    nombrar: { describe: "Ponerle nombre a un objeto (lo que dice el lector de pantalla y leen los agentes), o marcarlo como decorado.", spoken: "poner nombre a un objeto", fields: { id: ID, nombre: NOMBRE, decorado: { kind: "bool", default: false } } },
    ajustar: {
      describe: "U10: lo que no es sitio ni nombre: oculto (una esfera de sonido que no se ve al jugar), volumen 0-1 (sonido y vídeo), alcance (burbuja: solo dentro; zona: toda la zona; todos: todo el mundo), grupo (H5: musica, efectos, ambiente o auto = el defecto del motor; es el deslizador de Ajustes → Sonido que lo baja), radio de la burbuja de un vídeo en metros, colision (M6: ninguna, caja o malla; malla solo para un modelo), solido (= colision caja, se mantiene por las páginas de antes; bx0…bz1 = la caja del modelo sin escalar, en sus propios ejes, la que mide la página al cargarlo; caja y malla la necesitan) y enlace (J4: la dirección que abre un clic sobre la cosa, en pestaña nueva, tras confirmar; vacío = no abre nada).",
      spoken: "ajustar un objeto",
      fields: { id: ID, oculto: { kind: "bool", default: false }, volumen: VOLUMEN, solido: { kind: "bool", default: false }, colision: COLISION, ...CAJA, alcance: ALCANCE, radio: RADIO, grupo: GRUPO, enlace: { kind: "text", maxBytes: ENLACE_MAX, default: "" } },
    },
    hueco: {
      describe: "U12: hacer de una imagen un hueco: el marco de ancho × alto metros (lo de dentro) donde quien construye pone su obra (rellenar). La imagen que tiene ahora es el cartel al que vuelve al vaciarlo. 0 × 0 = deja de ser hueco.",
      spoken: "hacer un hueco",
      fields: { id: ID, ancho: HUECO_M, alto: HUECO_M },
    },
    rellenar: {
      describe: "U12: poner en un hueco una imagen subida a este servidor (H9: PUT /a/<sha256>.<ext>; png, jpg o webp, hasta 4096 px por lado). El servidor mide sus píxeles y la encaja entera en el marco, centrada y sin deformarla. Vale aunque el hueco esté fijado: no se mueve, cambia su imagen. nombre = el título de la obra (vacío: se queda el nombre que tenía).",
      spoken: "poner una obra en un hueco",
      fields: { id: ID, modelo: { kind: "text", maxBytes: 64 }, ext: EXT, nombre: NOMBRE },
    },
    vaciar: { describe: "U12: quitar la obra de un hueco: vuelve su cartel, con su nombre.", spoken: "vaciar un hueco", fields: { id: ID } },
    reiniciar: { describe: "Restaurar el mundo: quitar todos los objetos (también los fijados) y volver a plantar lo que el mundo trae de nacimiento (en el espacio base, el logo y el moñoni). No se puede deshacer. Solo quien puede construir.", spoken: "restaurar los objetos del mundo", fields: {}, rate: { perSecond: 1, burst: 2 } },
    asentar: { describe: "B4: posar todos los objetos en el suelo que hay ahora, a la misma altura sobre él que tenían (se hace solo al cambiar el suelo; esto lo fuerza). Solo quien puede construir.", spoken: "asentar los objetos en el suelo", fields: {}, rate: { perSecond: 1, burst: 2 } },
    cupo: { describe: "J18b: antes de subir un trazo, preguntar si cabe: el servidor contesta `cabe` o, si ya no hay sitio (tus 40 trazos, o los triángulos del mundo), `rechazado` con el porqué. No coloca nada. `puntos` = los del trazo que se iba a subir.", spoken: "preguntar si cabe un trazo", fields: { puntos: { kind: "int", min: 1, max: 600 } }, rate: { perSecond: 10, burst: 20 } },
    deshacer: { describe: "Deshacer el último cambio que hiciste en el mundo.", spoken: "deshacer", fields: {} },
    encargo: {
      describe: "IA4: solo para una IA habitante que construye (escalón 4): empezar (por = la entidad de la persona que se lo pide, tope = lo más que le coloca a esa persona por día UTC, 1–1000) o terminar (por = -1) un encargo. Mientras dura (10 s, se renueva), lo que esa IA coloca, mueve o borra lo comprueba el servidor con el permiso de la persona (además del suyo), queda firmado por la persona y entra en SU pila de deshacer: la persona lo puede deshacer. Contesta `hecho` (accion encargo) o `rechazado`. Nadie más puede usarlo.",
      spoken: "construir a petición de una persona",
      fields: { por: { kind: "int", min: -1, max: 65535, default: -1 }, tope: { kind: "int", min: 0, max: ENCARGO_TOPE_MAX, default: 0 } },
      rate: { perSecond: 4, burst: 8 },
    },
    rehacer: { describe: "Volver a hacer lo último que deshiciste (hasta que hagas un cambio nuevo).", spoken: "rehacer", fields: {} },
  },
  events: {
    permiso: { describe: "Lo que puedes hacer aquí (llega al entrar y al identificarte).", fields: { construir: { kind: "bool" } }, announce: "silent" },
    hecho: { describe: "Tu cambio se hizo: el objeto que tocó (para seleccionarlo).", fields: { id: ID, accion: { kind: "enum", values: ["colocar", "mover", "girar", "duplicar", "borrar", "fijar", "nombrar", "deshacer", "rehacer", "ajustar", "hueco", "rellenar", "vaciar", "reiniciar", "asentar", "encargo"] } }, announce: "silent" },
    hizo: { describe: "Solo para las funciones del servidor (alcance «server»): quién (quien = su entidad) hizo qué con qué objeto, a la vez que se le dice a él con `hecho`. Para un mover, mueve/gira/escala dicen qué cambió de verdad; para un ajustar, oculto = que el objeto quedó oculto al jugar. Ninguna página lo recibe.", fields: { quien: { kind: "int", min: 0, max: 65535 }, id: ID, accion: { kind: "enum", values: ["colocar", "mover", "girar", "duplicar", "borrar", "fijar", "nombrar", "deshacer", "rehacer", "ajustar", "hueco", "rellenar", "vaciar", "reiniciar"] }, mueve: { kind: "bool", default: false }, gira: { kind: "bool", default: false }, escala: { kind: "bool", default: false }, oculto: { kind: "bool", default: false } }, announce: "silent" },
    cabe: { describe: "J18b: contesta a `cupo`: el trazo cabe (puedes subir su fichero y colocarlo).", fields: { puntos: { kind: "int", min: 1, max: 600 } }, announce: "silent" },
    aviso: { describe: "SOL1: tu cambio SÍ se hizo, pero tiene un efecto que no esperabas: hay más cosas sólidas que las que respeta la simulación (se atraviesan). Dice cuántas y cómo arreglarlo.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "aviso", importance: 1 } },
    rechazado: { describe: "Tu cambio no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
