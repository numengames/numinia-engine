// sugerir — pure helpers that make a world-file error say how to fix it: the closest valid word (typos) and the value that
// was found. No DOM, no Node APIs, never throws.

/** Edit distance between two short words (insert, delete, replace = 1 each). */
export function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length];
}

/** The valid word closest to `clave` (case and accents ignored) when it is at most `max` edits away and is not `clave` itself; else null. */
export function sugerir(clave: string, validas: readonly string[], max = 2): string | null {
  const limpia = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let mejor: string | null = null, d = max + 1;
  for (const v of validas) {
    const e = v === clave ? max + 1 : distancia(limpia(clave), limpia(v));
    if (e < d) { d = e; mejor = v; }
  }
  return mejor;
}

/** «; ¿quisiste decir «x»?» (`en`: «; did you mean "x"?») when `clave` looks like a typo of one of `validas`, else "". Appended to an error message. */
export const quisisteDecir = (clave: unknown, validas: readonly string[], en = false): string => {
  const s = typeof clave === "string" ? sugerir(clave, validas) : null;
  return s ? (en ? `; did you mean "${s}"?` : `; ¿quisiste decir «${s}»?`) : "";
};

/** «; encontrado: <what the file says>» (`en`: «; found: …»; short, JSON-like) so the author sees the value that was refused. */
export function encontrado(v: unknown, en = false): string {
  const t = Array.isArray(v) ? (en ? `a list of ${v.length}` : `una lista de ${v.length}`) : v !== null && typeof v === "object" ? (en ? "an object" : "un objeto") : (JSON.stringify(v) ?? (en ? "nothing" : "nada"));
  return `${en ? "; found: " : "; encontrado: "}${t.length > 40 ? `${t.slice(0, 37)}…` : t}`;
}
