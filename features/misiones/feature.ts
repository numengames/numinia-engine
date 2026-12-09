// misiones — declarations (J5 + the generic J4 interaction). Two features from one folder, one engine behind:
//   pnj       people of the world (PNJ): talk to them from close by; their dialogue depends on your quests
//   misiones  your quest book (only to you, saved by guest) and the quest things in the world (take or use)
// What exists (quests, people, things) comes from the adventure's text files (formato.ts; docs/extender/misiones-y-personas-pnj.md).
import { defineFeature, SOUNDS } from "../../packages/feature/src/index.ts";
import { ACCIONES_PAGINA, ALTURA_MAX, ESPERA_MAX, LIM, LIM_SECUENCIA, MUNDO, RONDA, TIPOS_PASO, TIPOS_PISTA } from "./formato.ts";

const ID = { kind: "text", maxBytes: LIM.id } as const;
const X = { kind: "fixed", min: -MUNDO, max: MUNDO, step: 0.01 } as const;
const MODELO = { kind: "text", maxBytes: 64, default: "" } as const;
const ESCALA = { kind: "fixed", min: 0.05, max: 50, step: 0.01, default: 1 } as const;
const DESCRIPCION = { kind: "text", maxBytes: LIM.descripcionCosa, default: "" } as const;
const MOTIVO = { kind: "text", maxBytes: 160 } as const;
// U14 (5): a sequence's numbers on the wire — a moment (s), a height, an offset over a person (m), a yaw (degrees)
const X0 = { ...X, default: 0 } as const;
const MOMENTO = { kind: "fixed", min: 0, max: LIM_SECUENCIA.duracion, step: 0.01, default: 0 } as const;
const ALTO_SEC = { kind: "fixed", min: 0, max: LIM_SECUENCIA.alto, step: 0.01, default: 0 } as const;
const DESPLAZA = { kind: "fixed", min: -LIM_SECUENCIA.desplazamiento, max: LIM_SECUENCIA.desplazamiento, step: 0.01, default: 0 } as const;
const DESPLAZA_M = { kind: "fixed", min: -5, max: 5, step: 0.01, default: 0 } as const; // P4: where a marker floats over its thing (m)
const GIRO = { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 } as const;
const DIR = { kind: "fixed", min: -1, max: 1, step: 0.001 } as const; // P10: a component of the direction a photo looked along

export const pnj = defineFeature({
  id: "pnj",
  version: 9, // v9: the event `dialogo` may carry the card of the adventure it offers (`mision`, `titulo`, `resumen`, `objetivos`, `premios`; empty when it offers none); v8 (QA in the world): the new event `prueba` tells the one who chose an answer marked `qa` (pnj@1 option `qa: { prueba, veredicto }`) which test and verdict it stood for, so the page can report it to the QA session; a world with no such option never sends it; v7: the state gains `oculto` (a hidden person is not drawn, listed, offered or answered; the cable's `muestra` / `oculta` and pnj@1 `oculto` switch it); v6 (P16): the new event `ronda` brings the round a person walks for THIS player (pnj@1 `posiciones[].ronda`); v5 (P2): the state gains `reposo` and `mira` (a person breathes / turns toward you; on unless the file says false) and the event `sitio` brings where THIS player finds a person who has `posiciones`; v4: the state gains `voz` (how a person sounds when you start and stop talking; "" = from its id); v3: the state gains `oficio` (a person's trade, a smaller line under the name); v2: `y` (the height a person stands at)
  level: "base",
  describe: "Personas del mundo que no son jugadores (PNJ). Se les habla de cerca y contestan con un diálogo de opciones, igual para todos y decidido por el servidor, que cambia según tus misiones. Las escribe la aventura (pnj@1).",
  state: {
    describe: "Una entrada por persona (clave = su id): nombre, su oficio (vacío = ninguno; va bajo el nombre), su voz (una de VOCES_PNJ; vacío = la que salga de su id), dónde está (y = altura sobre el suelo, m: su planta), hacia dónde mira (grados), a qué distancia se le habla (m, y a menos de 2,5 m de altura) y su modelo (sha256 de un .glb; vacío = el robot de la casa), si respira y cambia el peso (reposo) y si se vuelve hacia quien se acerca (mira); los dos, sí salvo que el fichero diga que no. oculto = verdadero si no se ve ni se oye ni se le habla (sin ficha, sin «E», sin marca en el mapa): empieza así si el fichero lo dice y el cable lo cambia con `muestra` / `oculta`.",
    fields: { nombre: { kind: "text", maxBytes: LIM.nombre }, descripcion: DESCRIPCION, x: X, z: X, giro: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 }, radio: { kind: "fixed", min: 0.5, max: 16, step: 0.1, default: 3 }, modelo: MODELO, escala: ESCALA, y: { kind: "fixed", min: 0, max: ALTURA_MAX, step: 0.01, default: 0 }, oficio: { kind: "text", maxBytes: LIM.oficio, default: "" }, voz: { kind: "text", maxBytes: 16, default: "" }, reposo: { kind: "bool", default: true }, mira: { kind: "bool", default: true }, oculto: { kind: "bool", default: false } },
    card: { role: "persona", name: "{nombre}", description: "{descripcion}", at: ["x", "z"], actions: ["hablar"], interact: { intent: "hablar", prompt: "hablar con {nombre}", radius: "radio", key: "pnj" }, hiddenWhen: "oculto" },
  },
  intents: {
    hablar: { describe: "Empezar a hablar con una persona del mundo; hay que estar a su lado (su radio).", spoken: "hablar con alguien", fields: { pnj: ID }, rate: { perSecond: 2, burst: 4 } },
    elegir: { describe: "Elegir una respuesta (1-4, en el orden en que llegaron) del diálogo abierto con esa persona.", spoken: "elegir una respuesta", fields: { pnj: ID, opcion: { kind: "int", min: 1, max: 4 } }, rate: { perSecond: 4, burst: 6 } },
    adios: { describe: "Terminar la conversación.", spoken: "despedirse", fields: { pnj: ID } },
  },
  events: {
    dialogo: {
      describe: "Lo que dice la persona y las respuestas que puedes elegir (o1…o4; vacía = no hay). Solo a quien habla. Si una respuesta da una misión, llega también su ficha: mision (id), titulo, resumen, objetivos (un paso por línea, hasta 512 bytes) y premios (vacíos = no ofrece ninguna).",
      fields: { pnj: ID, nombre: { kind: "text", maxBytes: LIM.nombre }, texto: { kind: "text", maxBytes: LIM.linea }, o1: { kind: "text", maxBytes: LIM.opcion, default: "" }, o2: { kind: "text", maxBytes: LIM.opcion, default: "" }, o3: { kind: "text", maxBytes: LIM.opcion, default: "" }, o4: { kind: "text", maxBytes: LIM.opcion, default: "" },
        mision: { kind: "text", maxBytes: LIM.id, default: "" }, titulo: { kind: "text", maxBytes: LIM.titulo, default: "" }, resumen: { kind: "text", maxBytes: LIM.descripcion, default: "" }, objetivos: { kind: "text", maxBytes: 512, default: "" }, premios: { kind: "text", maxBytes: 120, default: "" } },
      announce: { text: "{nombre}: {texto}", sound: "suave", importance: 1 },
    },
    sitio: {
      describe: "Dónde encuentras tú a una persona que tiene `posiciones` (pnj@1): según tus misiones puede estar en otro sitio que para los demás. Solo te llega a ti, al entrar y cuando cambia; sustituye a su x, z, y y giro del estado. Una persona sin `posiciones` nunca lo manda.",
      fields: { pnj: ID, x: X, z: X, y: { kind: "fixed", min: 0, max: ALTURA_MAX, step: 0.01, default: 0 }, giro: GIRO },
      announce: "silent",
    },
    ronda: {
      describe: "La ronda que anda para ti una persona (pnj@1 `posiciones[].ronda`): la calcula la página igual que el servidor. Solo te llega a ti, tras el `sitio`.",
      fields: { pnj: ID, puntos: { kind: "text", maxBytes: RONDA.texto }, vel: { kind: "fixed", min: RONDA.velMin, max: RONDA.velMax, step: 0.01, default: RONDA.velDefecto }, ida: { kind: "bool", default: false }, rt: { kind: "fixed", min: 0, max: RONDA.cicloMaxS, step: 0.001, default: 0 }, quieta: { kind: "bool", default: false }, giro: GIRO },
      announce: "silent",
    },
    prueba: {
      describe: "Solo a quien eligió una respuesta marcada `qa` en el diálogo (pnj@1 `qa: { prueba, veredicto }`): qué prueba de QA era y qué veredicto dio. La página lo anota en el informe de la sesión, que solo guarda un servidor en modo QA (docs/extender/qa-aventura.md).",
      fields: { prueba: ID, veredicto: { kind: "text", maxBytes: 8 } },
      announce: "silent",
    },
    fin: { describe: "La conversación terminó (te despediste o te alejaste).", fields: { pnj: ID, nombre: { kind: "text", maxBytes: LIM.nombre } }, announce: { text: "Fin de la conversación con {nombre}.", sound: "suave", importance: 0 } },
    rechazado: { describe: "No se pudo hablar o elegir, y por qué.", fields: { motivo: MOTIVO }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});

export const misiones = defineFeature({
  id: "misiones",
  version: 15, // v15 (J15): the event `marcas` has `entrega` (the people to hand something in to: «?»); v14 (H2): two intents for whoever may direct the world (`resultadosClase`, `reiniciarClase`) and the events `clase`, `claseFila`, `claseCero`: the class totals per question, with no names; nothing changes for a world without questions; v13 (P17): a quest that asks questions sends `preguntas`, `aciertos` and `falladas` in `mision` (nothing changes for one that does not); v12 (P13): a quest with `evaluacion` sends its end card with the book (events `evaluacion` and `evaluacionFila`) and `abrirEvaluacion` when you complete it; a world without it sends none of them; v11 (P10): step type `foto` (a photo of the engine's camera with a corner in the frame), the intent `foto` (the camera's pose: the server decides) and `fotos` (the missed photos) in the `mision` event; v10 (P4): a quest thing may be marked as evidence (state `marcable`, `mox`/`moy`/`moz`: where its numbered marker floats), the new event `marcados` carries the ids you marked in order (their place is their number) and `mision` carries the counters `marcas`, `erroneas` and `desmarcados` when the quest has a `marca` step; v9 (P3): a quest thing may hold a conversation (state `dialogo`: its «E» follows the server's `callan`), the event `marcas` carries `callan` (who has nothing to say to you now), `mision` carries `pistas` (false = it points at nothing) and the new event `abrirLibro` asks your page to open the book; v8 (Y3): the server-only event `otorga` may carry `objeto` (the id of an adventure's objeto@1); v7 (T1): step type `hace` (the builder does something), the step event carries `accion` and `senala`, and the intent `hace` (the page says it opened a panel); v6: a reward may be an «objeto» (a digital good, N10): event `concedido` goes to the server only (features/bienes signs and keeps it); v5: a step may wait (`paso.espera`: seconds left) and a done step may play a moment only you see (events secuencia, pista, clave); and a quest thing's used look (state `modeloUsada`, `escalaUsada`: cosa@1 apariencia.usada, U14 (6)); v4: marks for you over people and things (event `marcas`: «!» something for you now, «✓» done); v3: steps in any order (`paso.grupo`), a person gives you a thing (step type «recibe»); v2: a thing's `y` reaches ALTURA_MAX
  level: "base",
  describe: "Misiones: encargos por pasos (llegar a un sitio, hablar con alguien, recibir algo de alguien, usar o coger algo, entregarlo; los de un mismo grupo, en cualquier orden) que da una persona y que comprueba el servidor. Un paso puede esperar unos segundos antes de poder hacerse y, al hacerse, poner una secuencia que solo ves tú. Tu libro llega solo a ti y se guarda por invitado. Las escribe la aventura (mision@1, cosa@1, secuencia@1).",
  store: { describe: "Los totales de la clase por pregunta, sin nombres (`r:<misión>`: por cada paso-pregunta, cuántas veces se acertó, cuántas a la primera y cuántos fallos; ningún jugador, ninguna hora). El progreso de cada invitado (`p:<id>`): misiones activas con su paso, lo que lleva (cogido o recibido) y lo hecho del grupo en curso, las completadas y la que sigue. Solo le llega a su dueño, como eventos. Y cada recompensa concedida, una sola vez (`c:<misión>:<id>`: jugador, nombre, misión, recompensas, instante, estado), que lista `npm run concesiones`." },
  state: {
    describe: "Las cosas de las misiones que hay en el mundo (clave = su id): nombre, dónde (y = altura sobre el suelo, m: una mesa o una planta alta), a qué distancia se usan (m, y a menos de 2,5 m de altura), el aviso que sale al lado («coger la caja»), su modelo (vacío = el bloque de la casa), su color («#rrggbb»; vacío = el del modelo) y cómo se ve para quien ya la usó (modeloUsada y escalaUsada; vacío = igual que antes). dialogo = verdadero si se puede inspeccionar (abre una conversación como las de las personas; su «E» sale mientras el servidor no diga que ahora no tiene nada que ofrecerte, ver `marcas.callan`). marcable = verdadero si se puede marcar como indicio (mientras un paso «marca» tuyo es el que toca, su ficha acaba en «Marcar» / «Desechar»); mox, moy, moz = dónde flota su marcador numerado, sobre la cosa (m).",
    fields: { nombre: { kind: "text", maxBytes: LIM.nombre }, descripcion: DESCRIPCION, x: X, z: X, radio: { kind: "fixed", min: 0.5, max: 16, step: 0.1, default: 2 }, aviso: { kind: "text", maxBytes: LIM.aviso }, modelo: MODELO, escala: ESCALA, y: { kind: "fixed", min: 0, max: ALTURA_MAX, step: 0.01, default: 0 }, color: { kind: "text", maxBytes: 7, default: "" }, modeloUsada: MODELO, escalaUsada: ESCALA, dialogo: { kind: "bool", default: false }, marcable: { kind: "bool", default: false }, mox: DESPLAZA_M, moy: DESPLAZA_M, moz: DESPLAZA_M },
    card: { role: "objeto", name: "{nombre}", description: "{descripcion}", at: ["x", "z"], actions: ["usar"], interact: { intent: "usar", prompt: "{aviso}", radius: "radio", key: "cosa" } },
  },
  intents: {
    aceptar: { describe: "Aceptar una misión que ofrece alguien que tienes al lado.", spoken: "aceptar una aventura", fields: { mision: ID } },
    abandonar: { describe: "Dejar una misión activa (se pierde lo avanzado en ella).", spoken: "abandonar una aventura", fields: { mision: ID } },
    seguir: { describe: "Seguir una misión activa: su objetivo se marca en el mundo y en el mapa (vacío = no seguir ninguna).", spoken: "seguir una aventura", fields: { mision: { kind: "text", maxBytes: LIM.id, default: "" } } },
    hace: { describe: `T1: avisar de algo que solo la página ve (${ACCIONES_PAGINA.join(", ")}: abrir el panel de construir, la biblioteca o el cable) para un paso «hace» de tu misión. Solo vale con permiso de construir y esas tres acciones; el resto de lo que hace quien construye lo ve el servidor solo.`, spoken: "avisar de que has abierto un panel", fields: { accion: { kind: "text", maxBytes: 16 } }, rate: { perSecond: 2, burst: 4 } },
    foto: {
      describe: "P10: avisar de una foto del motor con la pose de su cámara; solo cuenta para un paso «foto» (docs/extender/misiones-y-personas-pnj.md).",
      spoken: "hacer una foto para una aventura",
      fields: { x: X, y: X, z: X, fx: DIR, fy: DIR, fz: DIR, fov: { kind: "fixed", min: 10, max: 120, step: 0.1 }, aspecto: { kind: "fixed", min: 0.2, max: 5, step: 0.01 } },
      rate: { perSecond: 2, burst: 3 },
    },
    resultadosClase: { describe: "H2: pedir los totales de la clase por pregunta (sin nombres): cuántas veces se acertó cada una, cuántas a la primera y cuántos fallos; con menos de 3 aciertos, «pocos datos». Solo quien puede dirigir el mundo.", spoken: "ver los resultados de la clase", fields: {}, rate: { perSecond: 0.5, burst: 2 } },
    reiniciarClase: { describe: "H2: poner a cero los totales de la clase (empieza una clase nueva). Solo quien puede dirigir el mundo.", spoken: "poner la clase a cero", fields: {}, rate: { perSecond: 0.2, burst: 2 } },
    usar: { describe: "Coger o usar una cosa de una misión que tienes al lado.", spoken: "coger o usar algo", fields: { cosa: ID }, rate: { perSecond: 2, burst: 4 } },
  },
  events: {
    libro: { describe: "Llega tu libro entero (al entrar y tras cada cambio): olvida el anterior; detrás vienen sus misiones y sus pasos.", fields: { activas: { kind: "int", min: 0, max: 64 }, hechas: { kind: "int", min: 0, max: 1000 } }, announce: "silent" },
    mision: {
      describe: "Una misión de tu libro: activa (paso = el primero que toca, desde 0) o hecha; seguida = la que marcas; pistas = falso si la misión no señala nada (sin marcas, sin mapa, sin flecha, sin el objetivo más cercano; sus pasos llegan sin sitio). marcas, erroneas, desmarcados = los contadores de una misión con un paso «marca» (cuántas veces marcaste, cuántas fueron cosas que el paso no pedía, cuántas veces desmarcaste; 0 en las demás). fotos = las fotos erróneas. preguntas, aciertos, falladas = (P17) las preguntas de diálogo contestadas bien, las acertadas a la primera y las respuestas erróneas de este intento (solo si ya contestó alguna).",
      fields: { id: ID, titulo: { kind: "text", maxBytes: LIM.titulo }, descripcion: { kind: "text", maxBytes: LIM.descripcion }, estado: { kind: "enum", values: ["activa", "hecha"] }, paso: { kind: "int", min: 0, max: LIM.pasos }, pasos: { kind: "int", min: 1, max: LIM.pasos }, seguida: { kind: "bool" }, recompensa: { kind: "text", maxBytes: 120, default: "" }, pistas: { kind: "bool", default: true }, marcas: { kind: "int", min: 0, max: 9999, default: 0 }, erroneas: { kind: "int", min: 0, max: 9999, default: 0 }, desmarcados: { kind: "int", min: 0, max: 9999, default: 0 }, fotos: { kind: "int", min: 0, max: 9999, default: 0 }, preguntas: { kind: "int", min: 0, max: 9999, default: 0 }, aciertos: { kind: "int", min: 0, max: 9999, default: 0 }, falladas: { kind: "int", min: 0, max: 9999, default: 0 } },
      announce: "silent",
    },
    paso: {
      describe: "Un paso de una misión de tu libro y dónde está su objetivo (x, z, donde = su nombre; que = el id de la persona o la cosa). Los pasos seguidos con el mismo grupo se hacen en cualquier orden (grupo = el nombre de su contador; vacío = ninguno). accion = lo que hay que hacer en un paso «hace» (vacío en los demás); senala = el id del botón de la página que la flecha señalará (vacío = ninguno). espera = cuántos segundos faltan para poder hacerlo (0 = ya se puede; la página descuenta sola y el servidor manda el libro otra vez cuando se abre).",
      fields: { mision: ID, n: { kind: "int", min: 0, max: LIM.pasos - 1 }, texto: { kind: "text", maxBytes: LIM.textoPaso }, tipo: { kind: "enum", values: TIPOS_PASO }, hecho: { kind: "bool" }, x: X, z: X, donde: { kind: "text", maxBytes: LIM.lugar }, que: { kind: "text", maxBytes: LIM.id, default: "" }, grupo: { kind: "text", maxBytes: LIM.grupo, default: "" }, espera: { kind: "int", min: 0, max: ESPERA_MAX, default: 0 }, accion: { kind: "text", maxBytes: 16, default: "" }, senala: { kind: "text", maxBytes: 32, default: "" } },
      announce: "silent",
    },
    aceptada: { describe: "Aceptaste una misión.", fields: { mision: ID, titulo: { kind: "text", maxBytes: LIM.titulo }, texto: { kind: "text", maxBytes: LIM.textoMision, default: "" } }, announce: { text: "Aventura nueva: {titulo}. {texto}", sound: "magia", importance: 1 } },
    avance: { describe: "Hiciste un paso de una misión (si alguien te dio algo: «Has recibido: …»).", fields: { mision: ID, texto: { kind: "text", maxBytes: LIM.textoPaso } }, announce: { text: "Hecho: {texto}", sound: "exito", importance: 1 } },
    concedido: {
      describe: "N10: un objeto de recompensa concedido a un invitado (una vez por misión e invitado, cuando se apunta su concesión). Solo para el servidor: la función bienes firma su recibo de propiedad y lo guarda en el inventario de su dueño.",
      fields: { jugador: { kind: "text", maxBytes: 64 }, mision: ID, objeto: ID, nombre: { kind: "text", maxBytes: LIM.nombre }, descripcion: DESCRIPCION, modelo: MODELO, licencia: { kind: "text", maxBytes: 40, default: "" }, instante: { kind: "text", maxBytes: 32 } },
      announce: "silent",
    },
    completada: {
      describe: "Completaste una misión (y lo que te llevas).",
      fields: { mision: ID, titulo: { kind: "text", maxBytes: LIM.titulo }, texto: { kind: "text", maxBytes: LIM.textoMision, default: "" }, recompensa: { kind: "text", maxBytes: 120, default: "" } },
      announce: { text: "Aventura completada: {titulo}. {texto} {recompensa}", sound: "campana", importance: 2 },
    },
    aviso: { describe: "Algo de tus misiones que conviene saber (dejaste una, ya no sigues ninguna…).", fields: { texto: { kind: "text", maxBytes: 160 } }, announce: { text: "{texto}", sound: "suave", importance: 1 } },
    otorga: {
      describe: "Solo en el servidor (Y1): una misión completada da un objeto a quien la hizo (quien = su entidad). Lo oye la función inventario y lo guarda; ninguna página lo recibe. Con `objeto` (el id de un objeto@1 de la aventura) se entrega lo que la aventura definió.",
      fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["arma", "reliquia", "token"] }, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 }, color: { kind: "enum", values: ["", "verde", "azul", "plateada", "dorada", "roja"] }, n: { kind: "int", min: 1, max: 999, default: 1 }, objeto: { kind: "text", maxBytes: 32, default: "" } },
      announce: "silent",
    },
    rechazado: { describe: "Lo que pediste no se hizo, y por qué.", fields: { motivo: MOTIVO }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    marcas: {
      describe: "Qué personas y cosas tienen marca para ti (tras cada libro; solo a ti). Ids separados por comas: tiene = personas con «!» (te dan una misión que puedes coger o un paso tuyo de ahora es con ellas), hecho = personas con «✓» (ya hiciste lo suyo y no te queda nada con ellas), cosas = cosas con «!» (un paso tuyo de ahora es cogerlas o usarlas), entrega = las personas de tiene a quienes toca entregarles algo ahora (llevan «?» en vez de «!»; J15), callan = personas y cosas con conversación que ahora no tienen nada que decirte (su «E» no sale y el servidor no abre la conversación).",
      fields: { tiene: { kind: "text", maxBytes: LIM.marcas, default: "" }, hecho: { kind: "text", maxBytes: LIM.marcas, default: "" }, cosas: { kind: "text", maxBytes: LIM.marcas, default: "" }, entrega: { kind: "text", maxBytes: LIM.marcas, default: "" }, callan: { kind: "text", maxBytes: LIM.marcas, default: "" } },
      announce: "silent",
    },
    evaluacion: {
      describe: "P13: evaluación de tu misión hecha (con tu libro): puntos entre minimo y base; luego sus filas.",
      fields: { mision: ID, titulo: { kind: "text", maxBytes: LIM.titulo }, puntos: { kind: "int", min: 0, max: 9999 }, base: { kind: "int", min: 1, max: 9999 }, minimo: { kind: "int", min: 0, max: 9999, default: 0 }, filas: { kind: "int", min: 0, max: 32 }, resumen: { kind: "text", maxBytes: 320, default: "" } },
      announce: "silent",
    },
    evaluacionFila: {
      describe: "P13: una fila de la evaluación (texto = valor escrito, valor = segundos o veces, resta = puntos que quitó). P17: tipo \"repaso\" = las materias que repasar (texto = «Ríos (2), Mares (1)», valor = las respuestas erróneas) o «Todas a la primera» (sin texto).",
      fields: { mision: ID, n: { kind: "int", min: 0, max: 31 }, tipo: { kind: "enum", values: ["tiempo", "fase", "contador", "repaso"] }, clave: { kind: "text", maxBytes: 32 }, etiqueta: { kind: "text", maxBytes: 80 }, texto: { kind: "text", maxBytes: 160, default: "" }, valor: { kind: "int", min: 0, max: 360000 }, resta: { kind: "int", min: 0, max: 99999 } },
      announce: "silent",
    },
    abrirEvaluacion: {
      describe: "P13: tu página abre la tarjeta de la misión que completaste.",
      fields: { mision: ID, titulo: { kind: "text", maxBytes: LIM.titulo }, puntos: { kind: "int", min: 0, max: 9999 }, resumen: { kind: "text", maxBytes: 320, default: "" } },
      announce: { text: "{titulo}: {puntos} puntos. {resumen}", sound: "suave", importance: 2 },
    },
    marcados: { describe: "P4: las cosas que has marcado como indicio, en orden (ids separados por comas): el número de cada una es su puesto (desde 1); al desmarcar una, las siguientes suben un número. Tras cada libro, solo a ti; vacío = ninguna.", fields: { ids: { kind: "text", maxBytes: LIM.marcas, default: "" } }, announce: "silent" },
    abrirLibro: { describe: "P3: has cogido lo que te pedía un paso con `abreLibro` (el cuaderno): tu página abre el libro de misiones. Solo a ti.", fields: {}, announce: "silent" },
    // H2: the class totals, only to the one who asked and may direct. A header, then `preguntas` rows; never a name, an id of a person or a time.
    clase: {
      describe: "H2: llegan los totales de la clase (solo a quien los pidió y puede dirigir): cuántas preguntas vienen detrás (`claseFila`) y cuántos aciertos hacen falta para enseñar números (`minimo`).",
      fields: { preguntas: { kind: "int", min: 0, max: 255 }, minimo: { kind: "int", min: 1, max: 999 } },
      announce: { text: "Resultados de la clase: {preguntas} preguntas.", sound: "suave", importance: 1 },
    },
    claseFila: {
      describe: "H2: una pregunta de los totales de la clase, de la más fallada a la menos en cada misión (n desde 0). pocos = verdadero: hay menos aciertos que `minimo` y los tres números llegan a 0 (no se envían). respondidas = veces acertada, primera = de ellas a la primera, fallos = respuestas erróneas en total.",
      fields: { mision: ID, n: { kind: "int", min: 0, max: 254 }, titulo: { kind: "text", maxBytes: LIM.titulo }, paso: ID, tema: { kind: "text", maxBytes: 40 }, pocos: { kind: "bool" }, respondidas: { kind: "int", min: 0, max: 999999 }, primera: { kind: "int", min: 0, max: 999999 }, fallos: { kind: "int", min: 0, max: 999999 } },
      announce: "silent",
    },
    claseCero: { describe: "H2: los totales de la clase están a cero (una clase nueva). Solo a quien los puso a cero.", fields: {}, announce: { text: "Resultados de la clase a cero: empieza una clase nueva.", sound: "suave", importance: 1 } },
    // U14 (5): a scripted moment (secuencia@1) for you alone, when you do a step that names one: a header, one `pista`
    // per track and, after each `mueve`, its keys. The page plays it (secuencia.ts) and shows its lines as notes.
    secuencia: {
      describe: "Empieza una secuencia que solo ves tú (la puso un paso que acabas de hacer): cuánto dura (s) y cuántas pistas llegan detrás. Al acabar, cada persona vuelve a donde dice el servidor.",
      fields: { id: ID, duracion: { kind: "fixed", min: 1, max: LIM_SECUENCIA.duracion, step: 0.01 }, pistas: { kind: "int", min: 1, max: LIM_SECUENCIA.pistas } },
      announce: "silent",
    },
    pista: {
      describe: "Una pista de la secuencia (n desde 0), según su tipo: mueve = la persona pnj sigue sus claves (llegan detrás: claves = cuántas); muestra = el modelo de desde a hasta (s), sobre la persona pnj (ox, oy, oz en su marco, su giro + giro, su tamaño × escala) o en x, y, z; texto = la línea texto en t (s), como aviso; sonido = el sonido de la casa sonido en t.",
      fields: { secuencia: ID, n: { kind: "int", min: 0, max: LIM_SECUENCIA.pistas - 1 }, tipo: { kind: "enum", values: TIPOS_PISTA }, pnj: { kind: "text", maxBytes: LIM.id, default: "" }, claves: { kind: "int", min: 0, max: LIM_SECUENCIA.claves, default: 0 }, modelo: MODELO, x: X0, y: ALTO_SEC, z: X0, ox: DESPLAZA, oy: DESPLAZA, oz: DESPLAZA, giro: GIRO, escala: ESCALA, desde: MOMENTO, hasta: MOMENTO, t: MOMENTO, texto: { kind: "text", maxBytes: LIM_SECUENCIA.texto, default: "" }, sonido: { kind: "enum", values: SOUNDS, default: "suave" } },
      announce: "silent",
    },
    clave: {
      describe: "Una clave de una pista mueve: dónde está esa persona en el segundo t (metros del mundo, giro en grados). Entre claves, una curva suave que no se pasa de ninguna; antes de la primera, en su sitio; tras la última, quieta ahí.",
      fields: { secuencia: ID, pista: { kind: "int", min: 0, max: LIM_SECUENCIA.pistas - 1 }, t: MOMENTO, x: X, y: ALTO_SEC, z: X, giro: GIRO },
      announce: "silent",
    },
  },
});
