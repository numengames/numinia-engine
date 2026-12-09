// «Saber hacer» (the book's section): what you can do in THIS world, by family. Pure: no DOM, so a test can read it.
// Two real sources, nothing invented:
//  · the keys: the one table of teclas.ts (ACCIONES), with the key in effect for this person;
//  · the pieces the world runs: the server's catalog (what each piece says it does, and the `spoken` phrase of each of its verbs,
//    which is what an agent is asked), plus the page's own actions (a key and a button) for that piece. A piece its world switch has
//    turned off (funciones) is left out.
// The «bar of six slots» of the mock-up has no data behind it in the engine (huecos.ts is the picture frames of the builder), so it is not here.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Catalog, Action } from "../../packages/feature/src/index.ts";
import type { Accion } from "./teclas.ts";

export type FamiliaId = "moverte" | "gestos" | "oficios" | "mesa" | "paneles" | "mundo";
/** The families, in the order the list shows them. */
export const FAMILIAS: readonly { id: FamiliaId; nombre: () => string; icono: string }[] = [
  { id: "moverte", nombre: () => tx("Moving", "Moverte"), icono: "person-simple-walk" },
  { id: "gestos", nombre: () => tx("Gestures and voice", "Gestos y voz"), icono: "hand-waving" },
  { id: "oficios", nombre: () => tx("Crafts", "Oficios"), icono: "hand-grabbing" },
  { id: "mesa", nombre: () => tx("Games", "Mesa"), icono: "game-controller" },
  { id: "paneles", nombre: () => tx("Panels and camera", "Paneles y cámara"), icono: "list" },
  { id: "mundo", nombre: () => tx("Of this world", "De este mundo"), icono: "globe-hemisphere-west" },
];

export type Saber = {
  id: string;
  origen: "tecla" | "pieza";
  familia: FamiliaId;
  nombre: string;
  icono: string;
  /** The keys that do it, as a person reads them («H», «E · Space»); empty = no key. */
  teclas: string[];
  /** What it does, in a sentence. */
  que: string;
  /** The page's buttons for it (an action's label) and what you can ask an agent (the pieces' `spoken` phrases). */
  botones: string[];
  agente: string[];
  /** Pieces only: what to do near its things («E: coger la caña»). */
  cerca: string[];
};

// ---- the keys: id → [name, what it does, family, icon] (read at each use, so the language can change) ----
const T = (): Readonly<Record<string, readonly [string, string, FamiliaId, string]>> => ({
  adelante: [tx("Walk forward", "Andar adelante"), tx("You walk where the camera looks.", "Avanzas hacia donde mira la cámara."), "moverte", "arrow-up"],
  izquierda: [tx("Walk left", "Andar a la izquierda"), tx("You step to your left.", "Das pasos hacia tu izquierda."), "moverte", "person-simple-walk"],
  atras: [tx("Walk back", "Andar atrás"), tx("You step backwards.", "Retrocedes."), "moverte", "person-simple-walk"],
  derecha: [tx("Walk right", "Andar a la derecha"), tx("You step to your right.", "Das pasos hacia tu derecha."), "moverte", "person-simple-walk"],
  correr: [tx("Run", "Correr"), tx("Hold it to go faster.", "Mantenla pulsada para ir más deprisa."), "moverte", "lightning"],
  saltar: [tx("Jump", "Saltar"), tx("You jump; in the air it does nothing.", "Saltas; si ya estás en el aire no hace nada."), "moverte", "arrow-up"],
  usar: [tx("Main action", "Acción principal"), tx("Talk, take, sit, accept or reel in: whatever is closest.", "Hablar, coger, sentarte, aceptar o recoger el sedal: lo que tengas más cerca."), "oficios", "hand-pointing"],
  soltar: [tx("Opposite action", "Acción contraria"), tx("Drop what you carry, refuse, or let the line go.", "Soltar lo que llevas, rechazar o dejar ir el sedal."), "oficios", "hand-grabbing"],
  bailar: [tx("Dance", "Bailar"), tx("You dance until you move.", "Bailas hasta que te mueves."), "gestos", "music-notes"],
  gestos: [tx("Gestures wheel", "Rueda de gestos"), tx("Hold it and pick a gesture with the mouse or your finger.", "Mantenla pulsada y elige un gesto con el ratón o el dedo."), "gestos", "hand-waving"],
  frases: [tx("Phrases", "Frases"), tx("You say a fixed phrase from a short list, without typing.", "Dices una frase fija de una lista corta, sin escribir."), "gestos", "chat-text"],
  microfono: [tx("Microphone", "Micrófono"), tx("Hold it to speak aloud; people nearby hear you.", "Mantenla pulsada para hablar en voz alta; te oyen quienes están cerca."), "gestos", "microphone"],
  chat: [tx("Chat", "Chat"), tx("You write a message that people nearby read.", "Escribes un mensaje que leen quienes están cerca."), "gestos", "chat-circle"],
  gente: [tx("People", "Gente"), tx("Opens the list of who is with you.", "Abre la lista de quienes están contigo."), "gestos", "users"],
  bolsa: [tx("Bag", "Bolsa"), tx("Opens your bag.", "Abre tu bolsa."), "paneles", "package"],
  ficha: [tx("Character sheet", "Ficha"), tx("Opens your sheet: character, reserve and badges.", "Abre tu ficha: personaje, reserva e insignias."), "paneles", "user"],
  construir: [tx("Build", "Construir"), tx("You enter and leave build mode (only if you may).", "Entras y sales del modo construir (solo si tienes permiso)."), "paneles", "crane-tower"],
  mapa: [tx("Map", "Mapa"), tx("Opens the big map.", "Abre el mapa grande."), "paneles", "map-trifold"],
  misiones: [tx("Adventures", "Aventuras"), tx("Opens the book at your adventures.", "Abre el libro en tus aventuras."), "paneles", "scroll"],
  avisos: [tx("Notices", "Avisos"), tx("Opens the notices you have received.", "Abre los avisos que has recibido."), "paneles", "bell"],
  menu: [tx("Menu and settings", "Menú y ajustes"), tx("Opens the menu: settings, full screen, keys.", "Abre el menú: ajustes, pantalla completa, teclas."), "paneles", "gear"],
  pantalla: [tx("Full screen", "Pantalla completa"), tx("Shows a screen of the world in full.", "Ves una pantalla del mundo a pantalla completa."), "paneles", "desktop"],
  camara: [tx("Camera menu", "Menú de la cámara"), tx("Photo, recording and screen sharing.", "Foto, grabación y compartir pantalla."), "paneles", "camera"],
  director: [tx("Director", "Director"), tx("Opens the game director's tools (only for whoever directs).", "Abre las herramientas del director de juego (solo quien dirige)."), "paneles", "flag"],
  grabar: [tx("Record", "Grabar"), tx("Starts or stops a recording.", "Empieza o para una grabación."), "paneles", "record"],
  girarIzq: [tx("Turn camera left", "Girar la cámara a la izquierda"), tx("Turns the camera.", "Gira la cámara."), "paneles", "arrows-clockwise"],
  girarDer: [tx("Turn camera right", "Girar la cámara a la derecha"), tx("Turns the camera.", "Gira la cámara."), "paneles", "arrows-clockwise"],
  densidad: [tx("Interface density", "Densidad de la interfaz"), tx("Changes how much of the interface shows.", "Cambia cuánto se ve de la interfaz."), "paneles", "eye"],
  ocultarUI: [tx("Hide the interface", "Ocultar la interfaz"), tx("Hides or shows the whole interface.", "Oculta o muestra toda la interfaz."), "paneles", "eye"],
  nombres: [tx("Show names", "Ver los nombres"), tx("Hold it to see every name.", "Mantenla pulsada para ver todos los nombres."), "paneles", "eye"],
  ayuda: [tx("Keys and help", "Teclas y ayuda"), tx("Opens the list of this page's keys.", "Abre la lista de teclas de esta página."), "paneles", "question"],
  cerrar: [tx("Back or close", "Volver o cerrar"), tx("Closes whatever is open.", "Cierra lo que tengas abierto."), "paneles", "x"],
});
/** The camera keys that cannot be rebound and only move the view (tilt, zoom, home): the page's help lists them, this book does not. */
const SOLO_VISTA = new Set(["inclinarArriba", "inclinarAbajo", "camaraInicio", "acercar", "alejar"]);

// ---- the pieces: id → [name, family, icon]; a piece not listed is «Of this world», named by its id ----
const PIEZAS = (): Readonly<Record<string, readonly [string, FamiliaId, string]>> => ({
  gestos: [tx("Gestures", "Gestos"), "gestos", "hand-waving"],
  frases: [tx("Phrases", "Frases"), "gestos", "chat-text"],
  chat: [tx("Chat", "Chat"), "gestos", "chat-circle"],
  burbujas: [tx("Voice bubbles", "Burbujas de voz"), "gestos", "microphone"],
  llamar: [tx("Call an AI", "Llamar a una IA"), "gestos", "robot"],
  asiento: [tx("Seats", "Asientos"), "gestos", "user"],
  pnj: [tx("People of the world", "Gente del mundo"), "gestos", "users"],
  ancestros: [tx("Hall of the Ancestors", "Salón de los Ancestros"), "gestos", "users"],
  pesca: [tx("Fishing", "Pescar"), "oficios", "fish"],
  cogibles: [tx("Things you pick up", "Cosas que se cogen"), "oficios", "hand-grabbing"],
  baculo: [tx("The staff", "El báculo"), "oficios", "sword"],
  lucha: [tx("Fighting", "Luchar"), "oficios", "sword"],
  elementos: [tx("Water, fire and smoke", "Agua, fuego y humo"), "oficios", "lightning"],
  objetos: [tx("Placed things", "Cosas colocadas"), "oficios", "cube"],
  derribado: [tx("Helping up", "Levantar a alguien"), "oficios", "hand-pointing"],
  dados: [tx("Dice", "Dados"), "mesa", "game-controller"],
  dardos: [tx("Darts", "Dardos"), "mesa", "target"],
  contadores: [tx("Timers and counters", "Temporizadores y contadores"), "mesa", "ruler"],
  vuelo: [tx("Flying", "Volar"), "moverte", "arrow-up"],
  teletransporte: [tx("Jump to someone", "Ir junto a alguien"), "moverte", "navigation-arrow"],
  suelo: [tx("Back to safe ground", "Volver al suelo seguro"), "moverte", "arrow-u-up-left"],
  espacios: [tx("Own spaces", "Espacios propios"), "mundo", "map-pin"],
  puertas: [tx("Doors", "Puertas"), "mundo", "lock-key"],
  cerradura: [tx("Locks", "Cerraduras"), "mundo", "lock-key"],
  botones: [tx("Buttons", "Botones"), "mundo", "hand-pointing"],
  misiones: [tx("Adventures", "Aventuras"), "mundo", "scroll"],
  inventario: [tx("Inventory", "Inventario"), "mundo", "package"],
  bienes: [tx("Digital goods", "Bienes digitales"), "mundo", "package"],
  web: [tx("Web screens", "Pantallas web"), "mundo", "desktop"],
  espejo: [tx("Mirror of outside things", "Espejo de cosas de fuera"), "mundo", "globe-hemisphere-west"],
  sucesos: [tx("Events", "Sucesos"), "mundo", "bell"],
  director: [tx("Game director", "Director de juego"), "mundo", "flag"],
  disparadores: [tx("Triggers", "Disparadores"), "mundo", "lightning"],
  funciones: [tx("World switches", "Interruptores del mundo"), "mundo", "gear"],
  entorno: [tx("Environment", "Entorno"), "mundo", "sun"],
  franjas: [tx("Time of day", "Hora del día"), "mundo", "sun"],
  movedores: [tx("Moving things", "Cosas que se mueven"), "mundo", "arrows-out-cardinal"],
  naturaleza: [tx("Nature", "Naturaleza"), "mundo", "mountains"],
  "ficha-mundo": [tx("The world's settings", "Ajustes del mundo"), "mundo", "gear"],
  "espacio-base": [tx("Base space", "Espacio base"), "mundo", "globe-hemisphere-west"],
  avatar: [tx("Your avatar", "Tu avatar"), "mundo", "user"],
  ia: [tx("AIs connected now", "IAs conectadas ahora"), "mundo", "robot"],
});

/** Pieces that have a world switch (features/funciones: «pesca», «dardos»): off = not offered. `v` is the switch's entry in the `funciones` state. */
export const interruptorApagado = (v: { activa?: unknown } | undefined): boolean => v !== undefined && v.activa === false;

/** The first sentence of a piece's own description (≤ 140 characters), the way the catalog tells it. */
export function primeraFrase(texto: string, max = 140): string {
  const t = texto.replace(/\s+/g, " ").trim();
  const corte = t.search(/[.!?](?:\s|$)/);
  const f = corte > 20 ? t.slice(0, corte + 1) : t;
  return f.length <= max ? f : f.slice(0, max - 1).trimEnd() + "…";
}

export type Entrada = {
  /** teclas.ts ACCIONES (or a subset). */
  acciones: readonly Pick<Accion, "id" | "nombre" | "grupo" | "defecto" | "fija">[];
  /** The key in effect for an action, as a person reads it (teclas.etiqueta); «» = none. */
  etiqueta(id: string): string;
  /** The server's catalog (null before it arrives). */
  catalogo: Catalog | null;
  /** The page's actions (ClientRuntime.actions()). */
  botones: readonly Pick<Action, "feature" | "id" | "label" | "key">[];
  /** Is a piece switched off in this world? (`funciones` state of that piece.) */
  apagada(pieza: string): boolean;
  /** How a key code is read («KeyH» → «H»). */
  nombreTecla(code: string): string;
};

/** Everything this person can do here, key table first, then the world's pieces. Stable order. */
export function construirSaber(e: Entrada): Saber[] {
  const fuera: Saber[] = [];
  const claves = T(), piezas = PIEZAS();
  for (const a of e.acciones) {
    const fila = claves[a.id];
    if (!fila || SOLO_VISTA.has(a.id)) continue;
    const k = e.etiqueta(a.id);
    fuera.push({ id: `tecla:${a.id}`, origen: "tecla", familia: fila[2], nombre: fila[0], icono: fila[3], teclas: k ? [k] : [], que: fila[1], botones: [], agente: [], cerca: [] });
  }
  const catalogo = e.catalogo?.features ?? [];
  for (const f of catalogo) {
    if (e.apagada(f.id)) continue;
    const verbos = f.intents.map((i) => i.spoken ?? "").filter(Boolean);
    if (!verbos.length) continue; // a piece with nothing to ask is a piece with nothing to learn
    const p = piezas[f.id];
    const cerca = f.state?.card?.interact ? [f.state.card.interact.prompt] : [];
    const propios = e.botones.filter((b) => b.feature === f.id);
    const teclas = [...new Set(propios.flatMap((b) => (b.key ? [e.nombreTecla(b.key)] : [])))];
    fuera.push({
      id: `pieza:${f.id}`, origen: "pieza", familia: p?.[1] ?? "mundo", nombre: p ? p[0] : f.id, icono: p?.[2] ?? "sparkle", teclas,
      que: primeraFrase(f.describe), botones: [...new Set(propios.map((b) => b.label))], agente: [...new Set(verbos)], cerca,
    });
  }
  return fuera;
}

/** The list's shape: the families that have something, in order, each with its entries (by name inside a family; keys first). */
export function porFamilia(s: readonly Saber[]): { familia: (typeof FAMILIAS)[number]; items: Saber[] }[] {
  const orden = (a: Saber, b: Saber): number => (a.origen === b.origen ? 0 : a.origen === "tecla" ? -1 : 1);
  return FAMILIAS.map((familia) => ({ familia, items: s.filter((x) => x.familia === familia.id).sort((a, b) => orden(a, b) || a.nombre.localeCompare(b.nombre, "es")) })).filter((g) => g.items.length > 0);
}

/** The ways to do one thing, as lines of the detail page: [kind, text]. Empty kinds are left out. */
export type Via = { tipo: "tecla" | "boton" | "cerca" | "agente"; texto: string };
export function vias(s: Saber): Via[] {
  const v: Via[] = [];
  for (const t of s.teclas) v.push({ tipo: "tecla", texto: t });
  for (const b of s.botones) v.push({ tipo: "boton", texto: b });
  for (const c of s.cerca) v.push({ tipo: "cerca", texto: c });
  for (const a of s.agente) v.push({ tipo: "agente", texto: a });
  return v;
}

/** Every icon this module can name (a test checks each one exists in iconos.ts). */
export const ICONOS_USADOS: readonly string[] = [...new Set([...FAMILIAS.map((f) => f.icono), ...Object.values(T()).map((x) => x[3]), ...Object.values(PIEZAS()).map((x) => x[2]), "sparkle"])];
