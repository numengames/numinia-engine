// cerca-vr-logica (J13a): what the VR menu's «Lo cercano» row says and shows, as pure text (tested in node:
// test/cerca-vr.test.ts). In a headset the HTML list of what is around you (apps/plaza/cercanos.ts) is not drawn, so the menu panel carries the
// SAME rows: it reads the same markers through the same arithmetic (`filasCercanas`), so a person, an AI (with the sentence its card says)
// and a thing with a card read exactly as «Lo cercano» reads them on the computer. Choosing one shows its card as words in 3D: its name, what
// kind it is, how far and on which side, and what its `state.card` says. Nothing here decides anything about the world, and nothing is sent.
import type { Fila } from "../../packages/client/src/cercanos-lista.ts";
import { AQUI_M, distancia } from "../../packages/client/src/mapa.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The part of a card (packages/feature `CardView`) this reads. */
export type FichaCosa = { feature: string; key: string; name: string; description?: string; readonly en?: { description?: string } };
/** A row of the menu list: the line a screen reader reads, and under it the card's own sentence when the marker has one. */
export type FilaCercaVR = { id: string; texto: string; detalle?: string };
/** What choosing a row shows: a title and the lines under it. */
export type FichaVR = { id: string; titulo: string; lineas: string[] };

/** The id of the marker a card makes (apps/plaza/mapa.ts): `c:<feature>:<key>`. */
export const marcadorDeCosa = (c: Pick<FichaCosa, "feature" | "key">): string => `c:${c.feature}:${c.key}`;

/** The rows as the list draws them: the same sentence the computer's list gives each row, then the marker's detail (an AI's «Es una IA…»). */
export function filasVR(filas: readonly Fila[]): FilaCercaVR[] {
  return filas.map((f) => ({ id: f.id, texto: f.texto, ...(f.detalle ? { detalle: f.detalle } : {}) }));
}

/** «a 5 m, a tu izquierda», or «aquí mismo» when closer than AQUI_M. */
export const dondeEsta = (f: Pick<Fila, "d" | "lado">): string => (f.d < AQUI_M ? f.lado : `${distancia(f.d)}, ${f.lado}`);

/** The card of a row: its place and kind, then what its card says (the card's own description, in the page's language when it has both, else the marker's detail). */
export function fichaVR(f: Fila, cosas: readonly FichaCosa[]): FichaVR {
  const cosa = cosas.find((c) => marcadorDeCosa(c) === f.id);
  const dice = cosa ? tx(cosa.en?.description ?? cosa.description ?? "", cosa.description ?? "") : "";
  const lineas = [`${f.tipoNombre} · ${dondeEsta(f)}`];
  const texto = dice || f.detalle;
  if (texto) lineas.push(texto);
  else lineas.push(tx("Its card says nothing more.", "Su ficha no dice nada más."));
  return { id: f.id, titulo: f.nombre, lineas };
}

/** The sentence said aloud when a row is chosen (the announcements stack and the screen reader's live region): its title and its lines in one go. */
export const dichoDeFicha = (f: FichaVR): string => [f.titulo, ...f.lineas].join(". ").replace(/\.\.+/g, ".");
