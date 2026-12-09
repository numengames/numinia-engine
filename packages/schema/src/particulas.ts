// particulas@1 (H8b): a world's own particle emitters as files — `aventura/particulas/<id>.json`. A file is the look and the
// motion of ONE emitter (the same knobs as the engine's built-in flames, sparks, smoke and dust: render/particulas.ts
// `EmisorDef`), checked here with errors that say where and how to fix it. Pure: no three.js, no I/O, never throws.
// The limits are the engine's: no emitter keeps more live particles than the best tier allows (limits.json
// `particles_per_emitter` scope A: PARTICULAS_MAX); each device tier still cuts further when it draws (render/calidad.ts).
// A file never carries code, urls or models: numbers, words from a closed list, and colours as numbers.
import type { Issue, Result } from "../../core/src/index.ts";

export const PARTICULAS = "particulas@1";
export const PARTICULAS_CARPETA = "particulas";
/** The most live particles one emitter may ask for (rate × longest life): limits.json `particles_per_emitter`, scope A. */
export const PARTICULAS_MAX = 2000;
export const PARTICULAS_FICHERO_MAX = 8 * 1024; // bytes: an emitter is a few lines
export const PARTICULAS_ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const FORMAS = ["punto", "esfera", "cono", "caja"] as const;
export const MEZCLAS = ["aditiva", "normal"] as const;
export const CURVA_CLAVES_MAX = 8;

export type Curva = [number, number][];                       // [age 0..1, value]
export type CurvaColor = [number, number, number, number][];   // [age 0..1, r, g, b] each 0..1
/** The emitter's knobs; structurally the same as render's `EmisorDef` (test/particulas-fichero.test.ts keeps them equal). */
export type Emisor = {
  forma: (typeof FORMAS)[number];
  radio?: number; caja?: [number, number, number];
  ritmo: number; rafaga?: { cada: number };
  vida: [number, number]; velocidad: [number, number, number]; dispersion: number;
  tamano: Curva; tamanoMax: number; giro: [number, number];
  color: CurvaColor; alfa: Curva;
  mezcla: (typeof MEZCLAS)[number];
  gravedad: number; viento: number; vagar?: number; suave?: number;
};
export type ParticulasFichero = { formato: typeof PARTICULAS; id: string; nombre: string; emisor: Emisor };

const CAMPOS = ["formato", "id", "nombre", "forma", "radio", "caja", "ritmo", "rafaga", "vida", "velocidad", "dispersion", "tamano", "tamanoMax", "giro", "color", "alfa", "mezcla", "gravedad", "viento", "vagar", "suave"] as const;
const OBLIGATORIOS = ["forma", "ritmo", "vida", "velocidad", "dispersion", "tamano", "tamanoMax", "giro", "color", "alfa", "mezcla", "gravedad", "viento"] as const;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** One `particulas@1` file's JSON. `donde` = the file's name for the error paths. Never throws. */
export function leerParticulas(crudo: unknown, donde = "particulas"): Result<ParticulasFichero> {
  const issues: Issue[] = [];
  const mal = (campo: string, message: string) => issues.push({ path: `${donde}.${campo}`, message });
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) return { ok: false, issues: [{ path: donde, message: `un objeto { "formato": "${PARTICULAS}", "id": "…", "forma": "cono", "ritmo": 20, … }` }] };
  const o = crudo as Record<string, unknown>;
  if (o.formato !== PARTICULAS) mal("formato", `ha de ser "${PARTICULAS}"`);
  for (const k of Object.keys(o)) if (!(CAMPOS as readonly string[]).includes(k)) mal(k, `no existe; aquí van: ${CAMPOS.join(", ")}`);
  if (typeof o.id !== "string" || !PARTICULAS_ID.test(o.id)) mal("id", "minúsculas, cifras y guiones (1–32), y el mismo nombre que el fichero: «chispas-azules» → chispas-azules.json");
  if (o.nombre !== undefined && (typeof o.nombre !== "string" || !o.nombre.trim() || new TextEncoder().encode(o.nombre).length > 60)) mal("nombre", "un texto de 1 a 60 bytes (o quítalo)");
  for (const k of OBLIGATORIOS) if (o[k] === undefined) mal(k, "falta; es obligatorio");

  const rango = (k: string, v: unknown, min: number, max: number, def = false): number | undefined => {
    if (v === undefined && def) return undefined;
    if (!num(v) || v < min || v > max) { mal(k, `un número de ${min} a ${max}`); return undefined; }
    return v;
  };
  const par = (k: string, v: unknown, min: number, max: number, ordenado = false): [number, number] | undefined => {
    if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => num(x) && x >= min && x <= max)) { mal(k, `dos números [a, b] de ${min} a ${max}`); return undefined; }
    if (ordenado && v[0] > v[1]) { mal(k, "el primero (mínimo) no puede pasar del segundo (máximo)"); return undefined; }
    return [v[0], v[1]];
  };
  const terna = (k: string, v: unknown, min: number, max: number): [number, number, number] | undefined => {
    if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => num(x) && x >= min && x <= max)) { mal(k, `tres números [x, y, z] de ${min} a ${max}`); return undefined; }
    return [v[0], v[1], v[2]];
  };
  const claves = (k: string, v: unknown, ancho: number, lo: number, hi: number): number[][] | undefined => {
    const forma = ancho === 2 ? "[edad, valor]" : "[edad, r, g, b]";
    if (!Array.isArray(v) || v.length < 1 || v.length > CURVA_CLAVES_MAX) { mal(k, `una lista de 1 a ${CURVA_CLAVES_MAX} claves ${forma}; la edad va de 0 a 1`); return undefined; }
    let anterior = -1;
    for (const [i, c] of v.entries()) {
      if (!Array.isArray(c) || c.length !== ancho || !c.every(num)) { mal(`${k}[${i}]`, `una clave ${forma} de números`); return undefined; }
      if (c[0] < 0 || c[0] > 1) { mal(`${k}[${i}]`, "la edad (primer número) va de 0 (nace) a 1 (muere)"); return undefined; }
      if (c[0] < anterior) { mal(`${k}[${i}]`, "las claves van ordenadas de menor a mayor edad"); return undefined; }
      anterior = c[0];
      for (let j = 1; j < ancho; j++) if (c[j] < lo || c[j] > hi) { mal(`${k}[${i}]`, `el valor va de ${lo} a ${hi}`); return undefined; }
    }
    return v as number[][];
  };

  const forma = typeof o.forma === "string" && (FORMAS as readonly string[]).includes(o.forma) ? (o.forma as Emisor["forma"]) : (o.forma !== undefined && mal("forma", `una de: ${FORMAS.join(", ")}`), undefined);
  const mezcla = typeof o.mezcla === "string" && (MEZCLAS as readonly string[]).includes(o.mezcla) ? (o.mezcla as Emisor["mezcla"]) : (o.mezcla !== undefined && mal("mezcla", `una de: ${MEZCLAS.join(", ")} (aditiva = luz que suma, como el fuego; normal = humo, polvo)`), undefined);
  const radio = rango("radio", o.radio, 0, 20, true);
  const caja = o.caja === undefined ? undefined : terna("caja", o.caja, 0.1, 60);
  if (forma === "caja" && o.caja === undefined) mal("caja", "una forma «caja» necesita su tamaño [ancho, alto, largo] en metros");
  const ritmo = rango("ritmo", o.ritmo, 0.1, 200);
  let rafaga: { cada: number } | undefined;
  if (o.rafaga !== undefined) {
    const r = o.rafaga as Record<string, unknown> | null;
    if (typeof r !== "object" || r === null || Array.isArray(r) || !num(r.cada) || r.cada < 0.1 || r.cada > 60) mal("rafaga", "{ \"cada\": segundos de 0.1 a 60 }: todas las partículas salen juntas cada tanto");
    else rafaga = { cada: r.cada };
  }
  const vida = par("vida", o.vida, 0.05, 30, true);
  const velocidad = terna("velocidad", o.velocidad, -30, 30);
  const dispersion = rango("dispersion", o.dispersion, 0, 10);
  const tamano = claves("tamano", o.tamano, 2, 0, 10) as Curva | undefined;
  const tamanoMax = rango("tamanoMax", o.tamanoMax, 0.005, 5);
  const giro = par("giro", o.giro, -20, 20, true);
  const color = claves("color", o.color, 4, 0, 1) as CurvaColor | undefined;
  const alfa = claves("alfa", o.alfa, 2, 0, 1) as Curva | undefined;
  const gravedad = rango("gravedad", o.gravedad, -20, 20);
  const viento = rango("viento", o.viento, 0, 1);
  const vagar = rango("vagar", o.vagar, 0, 5, true);
  const suave = rango("suave", o.suave, 0, 1, true);
  if (ritmo !== undefined && vida) {
    const vivas = Math.max(1, Math.ceil(ritmo * vida[1]));
    if (vivas > PARTICULAS_MAX) mal("ritmo", `con esa vida (${vida[1]} s) quedarían ${vivas} partículas vivas; el tope por emisor es ${PARTICULAS_MAX} (ritmo × vida máxima): baja el ritmo o la vida`);
  }
  if (issues.length || !forma || !mezcla || ritmo === undefined || !vida || !velocidad || dispersion === undefined || !tamano || tamanoMax === undefined || !giro || !color || !alfa || gravedad === undefined || viento === undefined) return { ok: false, issues };
  const emisor: Emisor = { forma, ritmo, vida, velocidad, dispersion, tamano, tamanoMax, giro, color, alfa, mezcla, gravedad, viento };
  if (radio !== undefined) emisor.radio = radio;
  if (caja) emisor.caja = caja;
  if (rafaga) emisor.rafaga = rafaga;
  if (vagar !== undefined) emisor.vagar = vagar;
  if (suave !== undefined) emisor.suave = suave;
  return { ok: true, value: { formato: PARTICULAS, id: o.id as string, nombre: typeof o.nombre === "string" ? o.nombre.trim() : (o.id as string), emisor } };
}

/** A whole folder (`aventura/particulas/*.json` as the server's reader hands it: { fichero, texto }): the emitters by id, and each problem as a line. */
export function leerEmisores(ficheros: readonly { fichero: string; texto: string }[]): { emisores: Map<string, ParticulasFichero>; problemas: string[] } {
  const emisores = new Map<string, ParticulasFichero>(), problemas: string[] = [];
  for (const f of ficheros) {
    const nombre = f.fichero.replace(/^.*\//, "");
    if (!/\.json$/i.test(nombre)) continue; // notes (.md/.txt) may sit beside them
    let crudo: unknown;
    try { crudo = JSON.parse(f.texto); } catch (e) { problemas.push(`${PARTICULAS_CARPETA}/${nombre}: no es JSON (${(e as Error).message})`); continue; }
    const r = leerParticulas(crudo, nombre);
    if (!r.ok) { for (const i of r.issues) problemas.push(`${PARTICULAS_CARPETA}/${i.path}: ${i.message}`); continue; }
    if (nombre.replace(/\.json$/i, "") !== r.value.id) { problemas.push(`${PARTICULAS_CARPETA}/${nombre}: el fichero se llama como su id: «${r.value.id}.json»`); continue; }
    if (emisores.has(r.value.id)) { problemas.push(`${PARTICULAS_CARPETA}/${nombre}: el id «${r.value.id}» ya está en otro fichero`); continue; }
    emisores.set(r.value.id, r.value);
  }
  return { emisores, problemas };
}
