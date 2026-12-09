// multitud-politica (A4, part 1): who is drawn "full" (a worn VRM avatar) and who is drawn "baked" (one instance of the
// vertex-animation-texture crowd, packages/render/src/multitud.ts) in the real plaza. Pure: no three.js, no DOM, so
// tests run it without a GPU. avatares.ts applies the full side (cap, distance, dwell), index.ts the baked side.
//
// The rules (docs/extender/multitud.md):
//  - The device class decides the numbers (`MULTITUD`), never the browser's name: a phone, a headset and a PC get their own.
//  - Full avatars: at most `completos` of them, none farther than `desdeM`; everyone else is a baked figure (or the
//    capsule, until the baked crowd is ready and when it is full).
//  - Nobody disappears: a person is always exactly one of full, baked or capsule.
//  - A person changes how they are drawn at most once per `PERMANENCIA_MS` (no popping when someone paces at an edge).

/** Device class, the same three as `cupoVRM` / `distanciaVRM` (avatares-politica.ts). */
export type ClaseMultitud = "escritorio" | "visor" | "movil";
export type LimitesMultitud = {
  /** Full (VRM) avatars at once, you included. */
  completos: number;
  /** Farther than this from you (m) nobody is full; they are baked. */
  desdeM: number;
  /** Baked figures drawn at once (one instanced call); beyond it the rest stay capsules. */
  horneadosMax: number;
  /** The baked crowd is only loaded once this many people are not full (a handful of capsules cost less than the model). */
  desdePersonas: number;
};
/** Per device class. `estimated` in limits.json: chosen so a full avatar (3-8 draw calls) is kept for the people you can
 * see the face of; to be re-set from the GPU bench (A2). Below the J1 / J14 caps (60/25/12 avatars, 45/30/30 m) on purpose. */
export const MULTITUD: Record<ClaseMultitud, LimitesMultitud> = {
  escritorio: { completos: 40, desdeM: 30, horneadosMax: 600, desdePersonas: 10 },
  visor: { completos: 16, desdeM: 20, horneadosMax: 150, desdePersonas: 8 },
  movil: { completos: 8, desdeM: 20, horneadosMax: 100, desdePersonas: 6 },
};
/** A person changes representation (full ↔ baked ↔ capsule) at most once per this many ms. */
export const PERMANENCIA_MS = 1000;

export function claseMultitud(c: { mobile: boolean; xr: boolean }): ClaseMultitud {
  return c.xr ? "visor" : c.mobile ? "movil" : "escritorio";
}
export const limitesMultitud = (c: { mobile: boolean; xr: boolean }): LimitesMultitud => MULTITUD[claseMultitud(c)];

/**
 * Let `quiere` (who the distance/cap rule wants in the set, nearest first) change `actual` (who is in it now), but a
 * person only enters or leaves when `permanenciaMs` have passed since their last change, and the set never grows
 * past `cupo`. `actual` is changed IN PLACE and returned (no allocation per frame); `ultimo` remembers when each
 * person last changed (a person met for the first time enters at once: that is an arrival, not a pop).
 * Leavers go first, so a place freed by someone who waited long enough is taken by the nearest one waiting.
 */
export function frenarCambios(actual: Set<number>, quiere: Iterable<number>, ultimo: Map<number, number>, ahora: number, cupo: number, permanenciaMs = PERMANENCIA_MS): Set<number> {
  const q = quiere instanceof Set ? quiere as Set<number> : new Set(quiere);
  for (const id of actual) { // deleting the visited element during a Set iteration is safe
    if (q.has(id)) continue;
    if (ahora - (ultimo.get(id) ?? -Infinity) >= permanenciaMs) { actual.delete(id); ultimo.set(id, ahora); }
  }
  for (const id of q) {
    if (actual.has(id)) continue;
    if (actual.size >= cupo) break; // nearest first: the rest wait for a place
    const antes = ultimo.get(id);
    if (antes !== undefined && ahora - antes < permanenciaMs) continue;
    actual.add(id); ultimo.set(id, ahora);
  }
  return actual;
}

/** Forget who is no longer around (their `ultimo` would grow forever otherwise). */
export function olvidar(ultimo: Map<number, number>, presentes: ReadonlySet<number> | ReadonlyMap<number, unknown>): void {
  for (const id of ultimo.keys()) if (!presentes.has(id)) ultimo.delete(id);
}

/** Should the baked crowd start loading? `fuera` = people who are not full (and not hidden by fog) right now. */
export const hayQueCargar = (fuera: number, l: LimitesMultitud): boolean => fuera >= l.desdePersonas;

/**
 * Which of the people NOT drawn full are drawn baked this frame. `candidatos` = id and squared distance to you
 * (any order). While the crowd is not ready nobody is baked (every one stays a capsule: nobody vanishes). `horneados`
 * is changed in place (dwell and cap, as `frenarCambios`).
 */
export function repartirHorneados(horneados: Set<number>, candidatos: ReadonlyArray<{ id: number; d2: number }>, lista: boolean, ultimo: Map<number, number>, ahora: number, l: LimitesMultitud, permanenciaMs = PERMANENCIA_MS): Set<number> {
  if (!lista) { horneados.clear(); return horneados; } // not loaded (or failed): all capsules, as before
  const quiere = candidatos.length <= l.horneadosMax ? candidatos.map((c) => c.id) : [...candidatos].sort((a, b) => a.d2 - b.d2 || a.id - b.id).slice(0, l.horneadosMax).map((c) => c.id);
  // a person that left the candidates (it became full, or went away) is simply no longer baked: that change is the other
  // set's arrival, already paced by `frenarCambios` on the full side
  const hay = new Set<number>();
  for (const c of candidatos) hay.add(c.id);
  for (const id of horneados) if (!hay.has(id)) horneados.delete(id);
  return frenarCambios(horneados, quiere, ultimo, ahora, l.horneadosMax, permanenciaMs);
}
