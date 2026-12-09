// ia (ia-visible S3) — the public card of every AI in the world, decided by the server. An AI is a player with an identity
// «ia-…» (an organization's AI with a numinia.com pass, an outside agent, an inhabitant); this feature publishes, for each one
// connected now, what everybody may know about it: its state (activa|dormida), who answers for it (D-084: the community and the
// person's name or, without one, the short wallet `0x12…ab` — never more), what it may do here (builds or not, from its roles) and
// whether its brain is listening (`atenta`: false until the bridge reports it with the intent `atenta`, and false again 90 s after the last report, S12). The page only reads and draws it (nameplate,
// ring on the floor, «Gente», the card: S4–S7); it never decides. R-1: any world has it, nothing to switch on. An AI whose pass
// carries no `ia` block still has an entry (state + abilities, nobody listed as answering): it is an AI, the mark must always show.
// The roles feature (packages/server) says what it knows through its server-only event «ia»; people never have an entry.
import { defineFeature } from "../../packages/feature/src/index.ts";
import { TAMANOS } from "./ojos.ts";
import type { Tamano } from "./ojos.ts";

export const ESTADOS = ["activa", "dormida"] as const;
export type Estado = (typeof ESTADOS)[number];
/** Bytes of the community's and the person's name (pase.ts RESPONDE_MAX = 40 characters, up to 4 bytes each). */
export const RESPONDE_BYTES = 160;
/** `0x12…ab` is 9 bytes; room for a little more. */
export const CARTERA_BYTES = 12;

/** Bytes of the AI's name (the server's list is short; the mark « · IA» included) and of each language of its card's summary. */
export const ALIAS_BYTES = 96;
export const RESUMEN_BYTES = 320;

const CAMPOS = {
  estado: { kind: "enum", values: ESTADOS, default: "activa" },
  comunidad: { kind: "text", maxBytes: RESPONDE_BYTES, default: "" },
  nombre: { kind: "text", maxBytes: RESPONDE_BYTES, default: "" },
  cartera: { kind: "text", maxBytes: CARTERA_BYTES, default: "" },
  construye: { kind: "bool", default: false },
  atenta: { kind: "bool", default: false },
  tamano: { kind: "enum", values: TAMANOS, default: "desconocido" }, // t_5096d6f4: the SIZE of the model behind it (never its name): the eyes and the card read it
  pensando: { kind: "bool", default: false }, // t_466efdb8: someone called it and it has not answered yet: the page draws a «thinking» orb over it and in the chat
  // P4b (D11): its own card. `alias` = the name it has in the world (the server's, with the « · IA» mark): the card's name, data only. `resumen` / `resumenEn` = what the card says
  // about it, composed by the server from closed words only (ficha.ts): that it is an AI, the model's class, what it can do. Appended at the end: the layout before them is unchanged.
  alias: { kind: "text", maxBytes: ALIAS_BYTES, default: "" },
  resumen: { kind: "text", maxBytes: RESUMEN_BYTES, default: "" },
  resumenEn: { kind: "text", maxBytes: RESUMEN_BYTES, default: "" },
} as const;

/** «Attentive» lasts this long after the last `atenta` report: the brain used `llamadas` or `esperar_llamada` less than 90 s ago (design §4). */
export const ATENTA_S = 90;
export const TICK_HZ = 20; // the sim's rate (features import only core, schema, feature)
export const ATENTA_TICKS = ATENTA_S * TICK_HZ;
/** «Thinking» (t_466efdb8) lasts from a call that reaches the AI until it says something, and never longer than this: a brain that never answers (a model down, an outside agent that left it) must not wear the orb for ever. */
export const PENSANDO_S = 45;
export const PENSANDO_TICKS = PENSANDO_S * TICK_HZ;

export const ia = defineFeature({
  id: "ia",
  version: 5, // P4b: + `alias`, `resumen`, `resumenEn` and the card (an AI is listed with the things of the world as what it is);  t_466efdb8: + `pensando` (the server marks an AI that was called and has not answered; new wire layout); t_5096d6f4: + `tamano`; S12: the intent `atenta`
  describe: "La ficha pública de cada IA conectada ahora: su estado (activa o dormida), quién responde por ella (la comunidad y el nombre de la persona o su cartera abreviada), qué puede hacer aquí y si su cerebro está atento. La decide el servidor; las páginas solo la leen para dibujar su marca de IA. Las personas no tienen ficha de IA. Cada IA aparece además en la lista de fichas del mundo (P4b): su nombre, que es una IA, su modelo y lo que puede hacer, en español e inglés.",
  state: {
    describe: "Por entidad de IA conectada (clave = su entidad; desaparece al desconectar). estado = activa|dormida; comunidad y nombre = quién responde por ella (vacíos si el pase no lo dice); cartera = su forma corta 0x12…ab; construye = si sus roles la dejan construir ahora; atenta = si su cerebro escucha (falso hasta que el puente lo diga); tamano = el tamaño del modelo que hay detrás (sin-modelo|pequeno|medio|grande|desconocido), nunca su nombre; pensando = la han llamado y aún no ha contestado (lo decide el servidor, como mucho 45 s): las páginas dibujan un orbe de «pensando»; alias = su nombre en el mundo; resumen y resumenEn = lo que dice su ficha, escrito por el servidor con palabras cerradas.",
    fields: CAMPOS,
    // P4b (D11): an AI has a card like every thing in the world: a screen reader, the nearby list, an inhabitant's brain and the outside agents read the same words.
    // No `at`: where it stands is the player's own marker (the map draws it as a person of its kind); a second marker here would draw it twice.
    card: { role: "persona", name: "{alias}", description: "{resumen}", en: { description: "{resumenEn}" }, importance: 1 },
  },
  intents: {
    atenta: {
      describe: "Solo para una IA: «mi cerebro acaba de usar mis herramientas de escucha (llamadas, esperar_llamada)». El servidor la marca como atenta durante 90 s desde el último aviso. Una persona que lo envía no cambia nada. Como mucho un aviso cada 5 s.",
      spoken: "avisar de que su cerebro está atento",
      fields: {},
      rate: { perSecond: 0.2, burst: 2 },
    },
  },
});

/** What a page reads about one AI. `responde` only when the world knows who answers; `oye` is not here: the pass does not say it. */
export type IAPublica = {
  estado: Estado;
  responde?: { comunidad: string; nombre?: string; cartera?: string };
  puede: { construir: boolean };
  atenta: boolean;
  /** The size class of the model behind it (never its name): the eyes on the avatar and the card read it. «desconocido» when the world cannot tell. */
  tamano: Tamano;
  /** The server saw a call reach this AI and no answer yet (≤ 45 s). The page draws a «thinking» orb over its avatar and a line in the chat. Absent = false. */
  pensando?: boolean;
};

/** Pure: the state entry as the page reads it. Anything odd falls back to the safest reading (asleep never claims to build). */
export function publica(v: Readonly<Record<string, unknown>>): IAPublica {
  const estado: Estado = v.estado === "dormida" ? "dormida" : "activa";
  const comunidad = typeof v.comunidad === "string" ? v.comunidad : "", nombre = typeof v.nombre === "string" ? v.nombre : "", cartera = typeof v.cartera === "string" ? v.cartera : "";
  return {
    estado,
    ...(comunidad ? { responde: { comunidad, ...(nombre ? { nombre } : {}), ...(cartera ? { cartera } : {}) } } : {}),
    puede: { construir: v.construye === true && estado === "activa" },
    atenta: v.atenta === true,
    ...(v.pensando === true && estado === "activa" ? { pensando: true } : {}), // only when true: a quiet AI's card is byte for byte what it was
    tamano: typeof v.tamano === "string" && (TAMANOS as readonly string[]).includes(v.tamano) ? (v.tamano as Tamano) : "desconocido",
  };
}
