// The darts' start guide in AR (01-12-2026): like a good video-game tutorial, it does not explain how to play, it says
// «now do this»; when you do it, a «cling» and the next step («Paso 2 de 5»). Pure (no three, no DOM): the wall board
// (dardos.ts) tells it what happened, it answers which step is on and how many steps that event closed.
// A player ahead of the guide is not held back (01-12: «si va avanzado… le iríamos dando los checks»): an event of a
// later step ticks every step before it that is `adelantable` (doing the later one shows you can: a dart taken without
// moving the table, a throw without the step «take one»). Hanging the board and throwing all three are never overtaken:
// pressing the button before throwing does not count as the last step.
// The sign over it: «Tutorial · Paso n de N» and a dot per step (● done, ◉ now, ○ to come); each step done is ticked on its own
// for a beat (`crearCartelGuia`) before the next shows; past the last step, «¡Listo!».

// It runs ONCE per person (01-12: «solo la primera vez»): the page remembers it was seen or skipped (`guiaVista`), and a
// «Saltar guía» button under the sign leaves it at any step. Missing a throw never brings it back.

export type EventoGuia = "colgada" | "mesa" | "cogido" | "lanzado" | "tres" | "recogidos";
/** One step: the event that closes it and what to do, in short lines (a 3D sign has no room for a long sentence). */
export type PasoGuia = { evento: EventoGuia; es: string[]; en: string[]; /** a later step's event ticks it too */ adelantable?: true };

export const PASOS_GUIA: readonly PasoGuia[] = [
  { evento: "colgada", es: ["Mira una pared", "y pellizca para colgar la diana"], en: ["Look at a wall", "and pinch to hang the board"] },
  // the table (01-12: «faltaría lo de la mesa»): it goes where your two hands take it, at any height
  { evento: "mesa", es: ["Coge la mesa por el borde", "con las dos manos y ponla a tu gusto"], en: ["Hold the table's edge", "with both hands and move it"], adelantable: true },
  { evento: "cogido", es: ["Coge un dardo de la mesa", "pellizcándolo"], en: ["Take a dart from the table", "with a pinch"], adelantable: true },
  { evento: "lanzado", es: ["Lleva la mano atrás y empuja hacia la diana", "abre los dedos mientras el brazo avanza"], en: ["Bring your hand back, push toward the board", "and open your fingers while the arm moves"], adelantable: true },
  { evento: "tres", es: ["Lanza tus tres dardos", "y mira cuánto sumas"], en: ["Throw your three darts", "and see what you score"] },
  { evento: "recogidos", es: ["Pulsa el botón redondo de la mesa", "para recuperar tus dardos"], en: ["Press the round button on the table", "to get your darts back"] },
];

export type Guia = {
  /** The step on now (0-based); PASOS_GUIA.length = the guide is over. */
  paso(): number;
  /** Something happened: how many steps it closed (0 = none; 1 = the step that was on; more = the player was ahead). */
  hecho(e: EventoGuia): number;
  /** Leave the guide (a key, an HTML button, an agent). */
  saltar(): void;
  terminada(): boolean;
};

/** `vista`: this person already saw (or skipped) it once: it starts over, never shown again. */
export function crearGuia(vista = false): Guia {
  let n = vista ? PASOS_GUIA.length : 0;
  return {
    paso: () => n,
    hecho(e) {
      const i = PASOS_GUIA.findIndex((p, k) => k >= n && p.evento === e);
      if (i < 0) return 0;
      for (let k = n; k < i; k++) if (!PASOS_GUIA[k].adelantable) return 0; // a step that cannot be overtaken is in between
      const cerrados = i + 1 - n; n = i + 1; return cerrados;
    },
    saltar() { n = PASOS_GUIA.length; },
    terminada: () => n >= PASOS_GUIA.length,
  };
}

/** The sign's lines for a step. (01-12: «no se sabe si es un tutorial»): the top always says it is one, «Tutorial · Paso n
 *  de N» (the welcome takes the top line only before the board hangs), then a dot per step, then what to do. */
export function lineasPaso(n: number, idioma: "es" | "en", bienvenida = false): string[] {
  const p = PASOS_GUIA[n];
  if (!p) return idioma === "en" ? ["All set!", "You know how to play", "Throw and add up points"] : ["¡Listo!", "Ya sabes jugar", "Lanza y suma puntos"];
  const cab = tituloPaso(n, idioma), puntos = puntosPaso(n);
  return bienvenida ? [idioma === "en" ? "Welcome to Darts" : "Bienvenido a Dardos", `${cab}   ${puntos}`, ...p[idioma]] : [cab, puntos, ...p[idioma]];
}
const tituloPaso = (n: number, idioma: "es" | "en"): string =>
  idioma === "en" ? `Tutorial · Step ${n + 1} of ${PASOS_GUIA.length}` : `Tutorial · Paso ${n + 1} de ${PASOS_GUIA.length}`;
/** ● done, ◉ now, ○ to come (`hecho`: step n is done too, for its check). */
const puntosPaso = (n: number, hecho = false): string => PASOS_GUIA.map((_, i) => (i < n || (hecho && i === n) ? "●" : i === n ? "◉" : "○")).join(" ");

/** The sign while a step is ticked: «✓ ¡Paso n hecho!», its dot filled, and the step it was, so you see WHAT you just did. */
export function lineasCheck(n: number, idioma: "es" | "en"): string[] {
  const p = PASOS_GUIA[n]; if (!p) return lineasPaso(n, idioma);
  return [idioma === "en" ? `✓ Step ${n + 1} done!` : `✓ ¡Paso ${n + 1} hecho!`, puntosPaso(n, true), ...p[idioma]];
}

/** Seconds a closed step stays on the sign, ticked, before the next one shows (01-12: «no te va indicando los pasos uno a
 *  uno»: a player ahead closed two steps at once and the sign jumped two steps without showing either). */
export const CHECK_S = 1.2;

/** The sign's beats: every closed step gets its own CHECK_S with its check, one after another, even when one event closed
 *  several; only then the next step shows. Pure: times in seconds, given by the caller. */
export type CartelGuia = {
  /** steps `desde`..`desde + k - 1` were closed at `t` */
  cerrar(desde: number, k: number, t: number): void;
  /** the step being ticked now and when its beat began, or null (the sign shows the step on) */
  enCheck(t: number): { paso: number; inicio: number } | null;
  /** when the last queued check ends (the next step shows from then) */
  libreEn(): number;
};
export function crearCartelGuia(): CartelGuia {
  let cola: { paso: number; inicio: number }[] = [], libre = -Infinity;
  return {
    cerrar(desde, k, t) {
      const ini = Math.max(t, libre);
      for (let i = 0; i < k; i++) cola.push({ paso: desde + i, inicio: ini + i * CHECK_S });
      if (k > 0) libre = ini + k * CHECK_S;
    },
    enCheck(t) {
      cola = cola.filter((c) => t < c.inicio + CHECK_S);
      return cola.find((c) => t >= c.inicio) ?? null;
    },
    libreEn: () => libre,
  };
}

/** The words on the button under the sign that leaves the guide. */
export const textoSaltar = (idioma: "es" | "en"): string => (idioma === "en" ? "Skip guide" : "Saltar guía");
