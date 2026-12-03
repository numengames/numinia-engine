// misiones — class totals per question (H2): how many times each question step of a quest was answered right, how many of
// those at the first try and how many wrong answers in all, for the whole world and WITHOUT names. Pure functions; the server
// (server.ts) keeps one store key per quest (`r:<quest id>`) and the director's panel reads the rows `filas` works out.
//   What is kept: a count per question step and nothing else — no player id, no time of an answer, no session. A reader of
//   the store (or of a backup) cannot tell who answered what, only how many times. Per-student reports are NOT built here
//   (they wait for legal review: minors' data).
//   Small groups: a question with fewer than `CLASE_MIN` right answers shows «pocos datos»: its numbers are not even put on
//   the wire (a class of one or two must not reveal a person).
import { corta } from "./formato.ts";
import type { Mision } from "./formato.ts";

/** A question with fewer right answers than this shows «pocos datos» instead of numbers (the small-group rule). The one place it lives. */
export const CLASE_MIN = 3;
/** The store key of a quest's totals. Nothing else in the store starts with `r:`. */
export const CLASE_PREFIJO = "r:";
export const claveClase = (mision: string): string => `${CLASE_PREFIJO}${mision}`;
/** No count passes this (it keeps a stored value small and the wire's fields in range). */
export const CLASE_TOPE = 999_999;
/** The most question rows one answer to «resultados» carries (the wire's `n` goes up to 255). */
export const CLASE_FILAS_MAX = 255;
/** A topic on the wire: UTF-8 bytes, as the card's review row (evaluacion.ts). */
export const CLASE_TEMA_MAX = 40;

/** What is kept for one question step: exactly these three numbers. */
export type Cuenta = { respondidas: number; a_la_primera: number; fallos: number };
/** What is kept for a quest: step id → its three numbers. Only steps that were answered at least once appear. */
export type Totales = Record<string, Cuenta>;
/** One row for the panel. `pocos`: too few right answers, so the three numbers are 0 here (they are not sent). */
export type Fila = { mision: string; titulo: string; paso: string; tema: string; pocos: boolean; respondidas: number; a_la_primera: number; fallos: number };

const entero = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) ? Math.min(CLASE_TOPE, Math.max(0, v)) : 0);

/** What the store gave back, made safe: only the three known numbers of each step, whole and in range; anything else is dropped. Never throws. */
export function leerTotales(v: unknown): Totales {
  const out: Totales = {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) return out;
  for (const [paso, c] of Object.entries(v as Record<string, unknown>)) {
    if (paso === "__proto__" || typeof c !== "object" || c === null || Array.isArray(c)) continue; // (a step id never has «_»; this is only what a damaged store might hold)
    const o = c as Record<string, unknown>;
    out[paso] = { respondidas: entero(o.respondidas), a_la_primera: Math.min(entero(o.a_la_primera), entero(o.respondidas)), fallos: entero(o.fallos) };
  }
  return out;
}
const de = (t: Totales, paso: string): Cuenta => (Object.hasOwn(t, paso) ? t[paso] : (t[paso] = { respondidas: 0, a_la_primera: 0, fallos: 0 }));
/** A right answer to the step (`primera`: with no wrong answer to it before in that attempt). Changes `t`. */
export function sumarAcierto(t: Totales, paso: string, primera: boolean): void {
  const c = de(t, paso);
  c.respondidas = Math.min(CLASE_TOPE, c.respondidas + 1);
  if (primera) c.a_la_primera = Math.min(c.respondidas, c.a_la_primera + 1);
}
/** A wrong answer to the step. Changes `t`. */
export function sumarFallo(t: Totales, paso: string): void {
  const c = de(t, paso);
  c.fallos = Math.min(CLASE_TOPE, c.fallos + 1);
}

/** Is there too little to show numbers for this question? */
export const pocosDatos = (c: Pick<Cuenta, "respondidas">): boolean => c.respondidas < CLASE_MIN;

/** The rows of the panel, quest by quest in the world's file order. Inside a quest: the questions with enough data first, the lowest first-try rate first
 *  (ties: more wrong answers first, then the quest file's order), then those with «pocos datos» in file order. A step the quest no longer has is ignored.
 *  `leer(id)` gives what is stored for a quest. Never more than `CLASE_FILAS_MAX` rows. */
export function filas(misiones: Iterable<Mision>, leer: (id: string) => unknown): Fila[] {
  const out: Fila[] = [];
  for (const m of misiones) {
    const t = leerTotales(leer(m.id)), rs: Fila[] = [];
    for (const s of m.pasos) {
      if (!Object.hasOwn(t, s.id)) continue;
      const c = t[s.id], pocos = pocosDatos(c);
      rs.push({ mision: m.id, titulo: m.titulo, paso: s.id, tema: corta(s.tema ?? s.texto, CLASE_TEMA_MAX), pocos, ...(pocos ? { respondidas: 0, a_la_primera: 0, fallos: 0 } : c) });
    }
    const orden = (a: Fila, b: Fila): number => (a.pocos !== b.pocos ? (a.pocos ? 1 : -1) : a.pocos ? 0 : a.a_la_primera * b.respondidas - b.a_la_primera * a.respondidas || b.fallos - a.fallos);
    out.push(...rs.sort(orden)); // sort is stable: ties keep the file's order
  }
  return out.slice(0, CLASE_FILAS_MAX);
}
