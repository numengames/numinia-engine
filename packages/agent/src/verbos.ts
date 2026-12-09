// verbos (P4b, part 1): which verbs of the catalogue an inhabitant may use, by tier (habitante@1 `escalon`).
// One table, read by the brain (the tools it is offered, the check before each call) and by the file's validation
// (`verbos`, an optional list that can only NARROW what the tier already gives). Pure: no I/O, no world.
//   tier 0 — script (no brain): the verbs are the script's own, this table is not consulted;
//   tier 2 — answers with a model: it moves, makes a gesture, uses things that carry a card (V1) and sorts its own Bag (`ordenar`);
//   tier 4 — and builds, when the world lets it (the server still says yes or no per person: api.puede «construir»).
// Role permissions (H3) and the Alma guide come later: they plug in after this check, never before.

export type Verbo = { nombre: string; desde: 0 | 2 | 4; describe: string };

/** Every verb a brain may propose, with the lowest tier that has it. The order is the order of the tools it is shown. */
export const VERBOS: readonly Verbo[] = [
  { nombre: "gesto", desde: 0, describe: "hacer un gesto con el cuerpo" },
  { nombre: "ir_a", desde: 0, describe: "andar hasta un punto" },
  { nombre: "seguir_a_quien_habla", desde: 0, describe: "ir detrás de quien le habla" },
  { nombre: "quedarte_quieta", desde: 0, describe: "pararse" },
  { nombre: "volver_a_pasear", desde: 0, describe: "volver a su paseo" },
  { nombre: "usar", desde: 2, describe: "usar una cosa con ficha que tiene al alcance (abrir, tirar los dados, sentarse…)" },
  // The Bag verb. NOT `mover`: that name is the builder's (tier 4, an object in the world) and the same word for two different things would be
  // gated as tier 4 and mixed up by a model. The wire intent stays `inventario.mover`; the agent layer calls it `ordenar`. Tier 2 because the Bag
  // belongs to any body that joins as a player and the verb touches nothing but the order of its OWN slots (the server decides, no world effect,
  // no build permission); tier 0 is a script and never reaches this table.
  { nombre: "ordenar", desde: 2, describe: "cambiar un objeto de su Bolsa a otro hueco" },
  { nombre: "colocar", desde: 4, describe: "poner un objeto en el mundo" },
  { nombre: "mover", desde: 4, describe: "cambiar de sitio, giro o tamaño un objeto" },
  { nombre: "borrar", desde: 4, describe: "quitar un objeto del mundo" },
  { nombre: "deshacer", desde: 4, describe: "deshacer su último cambio" },
];
export const NOMBRES_VERBOS: readonly string[] = VERBOS.map((v) => v.nombre);

/** The slice of habitante@1 this module reads (kept structural so formato.ts can import this file without a cycle). */
export type ConVerbos = { escalon: number; verbos?: readonly string[] };

/** Why `h` may not use `verbo`, in Spanish and in the first person (it goes to the log and into what the inhabitant says), or null if it may. */
export function negarVerbo(h: ConVerbos, verbo: string): string | null {
  const v = VERBOS.find((x) => x.nombre === verbo);
  if (!v) return null; // an unknown name is not this check's business: the caller already drops invented tools
  if (h.escalon < v.desde) return `«${verbo}» es del escalón ${v.desde} y el mío es el ${h.escalon}`;
  if (h.verbos && !h.verbos.includes(verbo)) return `mi ficha no me deja usar «${verbo}» (solo ${h.verbos.length ? h.verbos.map((x) => `«${x}»`).join(", ") : "hablar"})`;
  return null;
}

/** The verbs `h` may use, in the table's order. */
export const verbosDe = (h: ConVerbos): string[] => NOMBRES_VERBOS.filter((n) => negarVerbo(h, n) === null);

/** Check the optional `verbos` list of a habitante@1: known names, no repeats, none above its tier. Returns the problem, or null. */
export function problemaVerbos(verbos: unknown, escalon: unknown): string | null {
  if (!Array.isArray(verbos) || verbos.length > NOMBRES_VERBOS.length) return `una lista de verbos de entre: ${NOMBRES_VERBOS.join(", ")} (puede estar vacía: solo habla)`;
  const vistos = new Set<string>();
  for (const x of verbos) {
    const v = VERBOS.find((y) => y.nombre === x);
    if (!v) return `«${String(x).slice(0, 30)}» no es un verbo: los hay ${NOMBRES_VERBOS.join(", ")}`;
    if (vistos.has(v.nombre)) return `«${v.nombre}» está repetido`;
    vistos.add(v.nombre);
    if (typeof escalon === "number" && escalon < v.desde) return `«${v.nombre}» es del escalón ${v.desde} y este habitante es del ${escalon}`;
  }
  return null;
}
