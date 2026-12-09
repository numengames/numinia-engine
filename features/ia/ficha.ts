// ia/ficha — the words of an AI's own card (P4b, D11). Pure: no world, no DOM. The card says, to a screen reader, to a person looking at the
// nearby list and to another agent, the same four things about every AI in the world: that it IS an AI (always, first), how big the model
// behind it is (the class, never its name), what it can do here, and whether it is awake.
//   · Only closed words are used (enums and numbers the server decides): no text a person or a world wrote ever goes into the sentence. The
//     AI's name is the card's `name` (data, one field of its own); the community and the person who answer for it stay in `ia` state fields.
//   · Two languages, composed here once by the server and published as two state fields: the card's `description` is the Spanish, `en.description` the English.
import type { Tamano } from "./ojos.ts";

/** The ladder of an inhabitant (habitante@1 `escalon`): 0 script, 2 talks with a brain, 4 may also build. -1 = the world does not say (an organization's AI, an outside agent). */
export type EscalonIA = number;

export type DatosFicha = { estado: "activa" | "dormida"; construye: boolean; tamano: Tamano; escalon: EscalonIA };
export type TextoFicha = { es: string; en: string };

const MODELO: Readonly<Record<Tamano, TextoFicha>> = {
  "sin-modelo": { es: "sin modelo de lenguaje (sigue un guion)", en: "no language model (it follows a script)" },
  pequeno: { es: "modelo pequeño", en: "small model" },
  medio: { es: "modelo mediano", en: "medium model" },
  grande: { es: "modelo grande", en: "large model" },
  desconocido: { es: "modelo de tamaño desconocido", en: "model of unknown size" },
};

/** What it can do, from its ladder and from what its roles allow now. Building is only claimed when the world lets it (`construye`). */
function puede(d: DatosFicha): TextoFicha {
  const base: TextoFicha = d.escalon === 0 ? { es: "saludar y pasear", en: "wave and walk around" }
    : d.escalon >= 2 ? { es: "hablar, moverse, hacer gestos y usar cosas", en: "talk, move, make gestures and use things" }
    : { es: "hablar y moverse", en: "talk and move" };
  return d.construye ? { es: `${base.es} y construir`, en: `${base.en} and build` } : { es: `${base.es}; aquí no construye`, en: `${base.en}; it does not build here` };
}

/** The card's description, in both languages. Always starts by saying it is an AI. */
export function fichaDeIA(d: DatosFicha): TextoFicha {
  const m = MODELO[d.tamano] ?? MODELO.desconocido, p = puede(d);
  const dormida = d.estado === "dormida";
  return {
    es: `Es una IA, no una persona. ${m.es[0].toUpperCase()}${m.es.slice(1)}. ${dormida ? "Ahora duerme." : "Está activa."} Puede: ${p.es}.`,
    en: `This is an AI, not a person. ${m.en[0].toUpperCase()}${m.en.slice(1)}. ${dormida ? "It is asleep now." : "It is awake."} It can: ${p.en}.`,
  };
}
