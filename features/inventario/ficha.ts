// inventario — the card of a relic (Y2 part 2). Pure: no I/O, no clock. One place says what a carried relic or weapon is as TEXT, so
// the three readers get the same words: people (the panel's detail card), screen readers (the card `state.card` of the shared
// state `a:`/`r:`), and agents (`cards()` and the controller's `lista()`).
//
//   - `lineaCarta` is the one line the SHARED card carries (everyone near sees a person carry it): bilingual on purpose, because a
//     card's description is a fixed template on the server (no page language there) and it must read in es and en alike.
//   - `lineasDetalle` is what the OWNER's panel prints under the name, in the page's language (`tx` is passed in so this file
//     stays free of the page: tests give it the Spanish or the English reader).
import { corta } from "./reglas.ts";

/** Bytes of the shared card's line (`linea` of the state). */
export const LINEA_MAX = 200;
/** The longest description and consequence an objeto@1 may carry (objeto.ts reads them with these numbers). */
export const DESCRIPCION_MAX = 400, CONSECUENCIA_MAX = 300;

export type DatosFicha = { tipo: string; competencia: string; propiedad: string; riesgo: string };

/** «Relic / Reliquia · Tecnomancia · Resonancia Memorística · risk / riesgo: Desfase Armónico». Nothing invented: an empty part is left out. */
export function lineaCarta(d: DatosFicha): string {
  const partes = [d.tipo === "reliquia" ? "Relic / Reliquia" : "Weapon / Arma", d.competencia, d.propiedad, d.riesgo ? `risk / riesgo: ${d.riesgo}` : ""].filter(Boolean);
  return corta(partes.join(" · "), LINEA_MAX);
}

/** The key of a carried relic in the shared state: `r:<entity>:<object id>` (≤ 64 bytes: entity ≤ 5 digits, id ≤ 11). */
export const claveReliquia = (ent: number, id: string): string => `r:${ent}:${id}`;
/** The key of a carried weapon in the shared state (Y2 part 1). */
export const claveArma = (ent: number): string => `a:${ent}`;

export type ObjetoFicha = { tipo: string; nombre: string; competencia?: string; riesgo?: string; propiedad?: string; descripcion?: string; consecuencia?: string };
export type Linea = { etiqueta: string; texto: string };
type Decir = (en: string, es: string) => string;

/** What the owner's detail card prints for a RELIC or a weapon, in this order: description, Competencia, property, Factor de Riesgo
 * (its name, then what a Fracaso costs). Only what the object has: no empty rows. Other types (tokens, catches) have none. */
export function lineasDetalle(o: ObjetoFicha, tx: Decir): Linea[] {
  if (o.tipo !== "reliquia" && o.tipo !== "arma") return [];
  const l: Linea[] = [];
  if (o.descripcion) l.push({ etiqueta: tx("Description", "Descripción"), texto: o.descripcion });
  if (o.competencia) l.push({ etiqueta: tx("Competence", "Competencia"), texto: o.competencia });
  if (o.propiedad) l.push({ etiqueta: tx("Property", "Propiedad"), texto: o.propiedad });
  if (o.riesgo) l.push({ etiqueta: tx("Risk factor", "Factor de Riesgo"), texto: o.consecuencia ? `${o.riesgo}: ${o.consecuencia}` : o.riesgo });
  return l;
}

/** The whole detail as ONE sentence, for the panel's `aria-label` and for an agent that reads a line rather than rows. */
export function frase(o: ObjetoFicha, tx: Decir): string {
  const l = lineasDetalle(o, tx);
  return [`${o.nombre}, ${o.tipo === "reliquia" ? tx("relic", "reliquia") : tx("weapon", "arma")}`, ...l.map((x) => `${x.etiqueta}: ${x.texto}`)].join(". ");
}
