// «Códice» (the book's section): what the world has shown you. Pure data, no DOM.
// Source: the cards (`state.card`) the world's pieces declare, as `session.features.cards()` lists them (people, places, creatures,
// things, signs, doors). The engine keeps no record of «discovered», so this is made here from what is real and local: a thing is
// discovered when you have stood within `RADIO_DESCUBRIR_M` of it; the set is kept in this browser (`CLAVE_VISTOS`). What you have
// not yet been near is listed veiled (no name, no description), with only how far it is, like the plates of the mock-up.
// Things the world hides (`hiddenWhen`) are not in `cards()` at all, so they are not here either.
import type { CardView } from "../../packages/feature/src/index.ts";
import { enPalabras } from "../../packages/client/src/mapa.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

export const RADIO_DESCUBRIR_M = 20;
export const CLAVE_VISTOS = "numinia.codice.vistos";
export const VISTOS_MAX = 500;

export type CatId = "gente" | "lugares" | "criaturas" | "cosas";
export const CATEGORIAS: readonly { id: CatId; nombre: () => string; icono: string }[] = [
  { id: "gente", nombre: () => tx("People", "Gente"), icono: "users" },
  { id: "lugares", nombre: () => tx("Places", "Lugares"), icono: "map-pin" },
  { id: "criaturas", nombre: () => tx("Creatures", "Criaturas"), icono: "fish" },
  { id: "cosas", nombre: () => tx("Things", "Cosas"), icono: "cube" },
];
/** The card roles that make a plate. Furniture (button, seat, screen, exit, point) is not something you discover. */
const CAT_DE_ROL: Readonly<Record<string, CatId>> = { persona: "gente", lugar: "lugares", puerta: "lugares", criatura: "criaturas", objeto: "cosas", cartel: "cosas" };
export type Dibujo = "ojo" | "plaza" | "disco" | "polilla" | "frasco";
const DIBUJO_DE_ROL: Readonly<Record<string, Dibujo>> = { persona: "ojo", lugar: "plaza", puerta: "disco", criatura: "polilla", objeto: "frasco", cartel: "frasco" };

export type Lamina = {
  id: string; cat: CatId; n: number; rol: string; dibujo: Dibujo; visto: boolean;
  /** Only when discovered. */
  nombre: string; descripcion: string; acciones: string[];
  at: { x: number; z: number };
};

/** Plates the world declares (in `cards`), numbered in a stable order: category, then name, then id. */
export function laminas(cards: readonly CardView[], vistos: ReadonlySet<string>): Lamina[] {
  const ls: Omit<Lamina, "n">[] = [];
  for (const c of cards) {
    const cat = CAT_DE_ROL[c.role];
    if (!cat || !c.at) continue;
    const id = `${c.feature}:${c.key}`;
    const visto = vistos.has(id);
    ls.push({ id, cat, rol: c.role, dibujo: DIBUJO_DE_ROL[c.role], visto, nombre: visto ? c.name : "", descripcion: visto ? c.description ?? "" : "", acciones: visto ? [...c.actions] : [], at: c.at });
  }
  const orden = new Map(CATEGORIAS.map((c, i) => [c.id, i] as const));
  // veiled plates carry no name, so the order must not depend on it (it would leak and reshuffle on discovery): category, then id
  ls.sort((a, b) => orden.get(a.cat)! - orden.get(b.cat)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return ls.map((l, i) => ({ ...l, n: i + 1 }));
}

/** Add to `vistos` every card within the radius of `yo`. True when something was added. */
export function descubrir(vistos: Set<string>, cards: readonly CardView[], yo: { x: number; z: number } | null, radio = RADIO_DESCUBRIR_M): boolean {
  if (!yo) return false;
  let nuevo = false;
  for (const c of cards) {
    if (!CAT_DE_ROL[c.role] || !c.at) continue;
    const id = `${c.feature}:${c.key}`;
    if (vistos.has(id) || vistos.size >= VISTOS_MAX) continue;
    if (Math.hypot(c.at.x - yo.x, c.at.z - yo.z) <= radio) { vistos.add(id); nuevo = true; }
  }
  return nuevo;
}

export const leerVistos = (texto: string | null | undefined): Set<string> => {
  try {
    const v = texto ? JSON.parse(texto) : null;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, VISTOS_MAX) : []);
  } catch { return new Set(); }
};
export const textoVistos = (v: ReadonlySet<string>): string => JSON.stringify([...v].sort());

/** How many are discovered, per category and in all. */
export function cuenta(ls: readonly Lamina[]): { vistas: number; total: number; porCat: Record<CatId, { vistas: number; total: number }> } {
  const porCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, { vistas: 0, total: 0 }])) as Record<CatId, { vistas: number; total: number }>;
  for (const l of ls) { porCat[l.cat].total++; if (l.visto) porCat[l.cat].vistas++; }
  return { vistas: ls.filter((l) => l.visto).length, total: ls.length, porCat };
}

/** «al noreste, a 23 m» from where you stand (the veiled plate's only hint). */
export const pista = (l: Pick<Lamina, "at">, yo: { x: number; z: number } | null): string => (yo ? enPalabras(l.at.x - yo.x, l.at.z - yo.z) : "");
