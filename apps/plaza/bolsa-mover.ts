// La Bolsa galáctica: moving an object (Y2 part 3), the pure part. Three ways reach the same order — drag with a mouse, drag with a finger
// (after a short hold, so the panel still scrolls), and the keyboard (Enter lifts the chosen object, the arrows walk, Enter puts it down, Escape
// leaves it) — plus the card's «Move» button and the agents' intent `mover`. Here: where an object may go, what is asked of the server (it
// decides: a free slot takes it, a held one swaps, a carried thing needs a free one), the words said aloud, and how the page knows the
// answer came. No DOM, no network.
import { tx } from "../../packages/feature/src/idioma.ts";
import { accionDe, etiquetaHueco } from "./bolsa-rejilla.ts";
import type { Objeto, Zona } from "./bolsa-rejilla.ts";

/** Where something is dropped: a slot (`i`), or a zone without a particular slot (`i` null: the gap between slots). */
export type Destino = { zona: Zona; i: number | null };
export type Orden = { verbo: "equipar"; id: string } | { verbo: "desequipar"; id: string } | { verbo: "mover"; id: string; hueco: number };

/** What dropping `o` on `d` asks of the server, or null when nothing can be done there. `bolsa` is the 42 sockets as drawn (null = empty). */
export function ordenDeSoltar(o: Objeto, d: Destino | null, bolsa: readonly (Objeto | null)[]): Orden | null {
  if (!d) return null;
  if (d.zona === "equipo") return accionDe(o) === null || o.portado ? null : { verbo: "equipar", id: o.id }; // only weapons and relics are carried, and not twice
  const lleno = d.i !== null && d.i >= 0 && d.i < bolsa.length ? bolsa[d.i] : undefined; // undefined: no such slot (or none named)
  if (o.portado) return d.i !== null && lleno === null ? { verbo: "mover", id: o.id, hueco: d.i } : { verbo: "desequipar", id: o.id }; // an empty slot: there; else the server finds one
  if (d.i === null || lleno === undefined || lleno?.id === o.id) return null;
  return { verbo: "mover", id: o.id, hueco: d.i };
}

/** Did the server's new list carry the order out? (`o` is the object as it arrived, undefined if it is gone.) */
export const cumplida = (orden: Orden, o: Pick<Objeto, "portado" | "hueco"> | undefined): boolean =>
  !!o && (orden.verbo === "equipar" ? o.portado : orden.verbo === "desequipar" ? !o.portado : !o.portado && o.hueco === orden.hueco);

/** What is said once the server did it. */
export const avisoHecho = (o: Pick<Objeto, "nombre">, orden: Orden): string =>
  orden.verbo === "equipar" ? tx(`${o.nombre}: you carry it now`, `${o.nombre}: ya lo llevas contigo`)
    : orden.verbo === "desequipar" ? tx(`${o.nombre} is back in the bag`, `${o.nombre} vuelve a la Bolsa`)
      : tx(`${o.nombre} is in slot ${orden.hueco + 1}`, `${o.nombre} está en el hueco ${orden.hueco + 1}`);
/** Lifted with the keyboard (or the card's button). */
export const avisoCogido = (o: Pick<Objeto, "nombre">): string =>
  tx(`${o.nombre} lifted. Arrow keys choose a slot, Enter puts it down there, Escape leaves it where it was.`, `${o.nombre} cogido. Las flechas eligen hueco, Intro lo suelta ahí, Escape lo deja donde estaba.`);
export const avisoDejado = (o: Pick<Objeto, "nombre">): string => tx(`${o.nombre} left where it was`, `${o.nombre} se queda donde estaba`);
export const avisoNoCabe = (o: Pick<Objeto, "nombre">): string => tx(`${o.nombre} cannot go there`, `${o.nombre} no puede ir ahí`);

/** The accessible name of a slot while something is held: where it is, so the arrows can be followed by ear (the colour and the picture say nothing aloud). */
export const etiquetaDestino = (o: Objeto | null, i: number, zona: Zona): string =>
  zona === "bolsa" ? `${etiquetaHueco(o, i, zona)}${o ? tx(`, slot ${i + 1}: Enter swaps`, `, hueco ${i + 1}: Intro los cambia`) : ""}` : etiquetaHueco(o, i, zona);
