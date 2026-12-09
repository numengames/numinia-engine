// IA3 — the public JSON Schemas of a world's files (schemas/<format>.schema.json) are kept honest against the engine's own validators:
//  (a) every real file of the templates and the example adventure validates against its schema AND the engine's validator;
//  (b) broken examples per format are rejected by BOTH, at the same path where the engine reports one;
//  (c) every format the engine's source names has a schema or is listed below with the reason it has none yet;
//  (d) the closed lists the schemas copy (library models, house avatars, sounds, step kinds, event types…) are the engine's own.
// The checker below is deliberately tiny and throws on any keyword it does not implement, so a schema cannot quietly use one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { leerCosa, leerMision, leerPnj, leerSecuencia, TIPOS_PASO, ACCIONES_HACE, COLORES_SEMILLA, VOCES_PNJ, ESTADOS, ACCIONES, TIPOS_PISTA, LIM_SECUENCIA } from "../features/misiones/formato.ts";
import { validarHabitante, GESTOS, ESCALONES, SABER_CARPETA } from "../packages/agent/src/formato.ts";
import { validarAgente, validarFicha, AVATARES_CASA, PRESENCIAS, AVISOS_MISION, TEMA_COLORES, TEMA_LETRAS, TEMA_FORMAS, INTERFAZ_OCULTABLES, AFORO_MAX } from "../packages/server/src/aventura.ts";
import { leerObjeto } from "../features/inventario/objeto.ts";
import { crearLibro, TIPOS as TIPOS_EVENTO } from "../packages/server/src/eventos.ts";
import { nuevaPareja } from "../packages/agent/src/llave.ts";
import { NOMBRES_VERBOS } from "../packages/agent/src/verbos.ts";
import { SOUNDS } from "../packages/feature/src/index.ts";
import { validarEntorno, ESQUEMA as ESQUEMA_ENTORNO, RUTAS, VUELOS, TEMAS, APARICION_RADIO_MIN, APARICION_RADIO_MAX, APARICION_XZ_MAX, APARICION_GIRO_MAX, SUELO_MIN, SUELO_MAX } from "../features/entorno/esquema.ts";
import { CAMPOS, PRESETS, SUELOS, SUELO_FORMAS, CIELOS, TONOS, CAMARA_INICIOS, CAMARA_MAX_MIN, CAMARA_MAX_MAX, CAMINOS_MAX, DISCO_RADIO_MIN, DISCO_RADIO_MAX, MOV_ANDAR_MIN, MOV_ANDAR_MAX, MOV_CORRER_MIN, MOV_CORRER_MAX, MOV_FOV_MIN, MOV_FOV_MAX } from "../features/entorno/feature.ts";
import { leerNaturaleza, ESQUEMA as ESQUEMA_NATURALEZA, PALETAS } from "../features/naturaleza/esquema.ts";
import { leerEspacioBase, ESQUEMA as ESQUEMA_ESPACIO_BASE, AGENTES_MAX } from "../features/espaciobase/esquema.ts";
import { leerConfianza } from "../features/bienes/server.ts";
import { validarCondiciones, CONDICIONES, CAPAS, TIPOS as TIPOS_PUNTO, VERSION_WEB_MAX } from "../packages/server/src/condiciones.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const CARPETA = join(RAIZ, "schemas");

// ---------- a tiny JSON Schema (draft 2020-12) checker: only the keywords the schemas use ----------
type S = any; // a JSON Schema document, as parsed
type Fallo = { path: string; keyword: string };
const ANOTACIONES = new Set(["$schema", "$id", "title", "description", "$comment", "$defs", "default", "examples"]);
const PALABRAS = new Set(["$ref", "type", "required", "properties", "additionalProperties", "propertyNames", "enum", "const", "minimum", "maximum", "minLength", "maxLength", "pattern", "items", "prefixItems", "minItems", "maxItems", "uniqueItems", "minProperties", "maxProperties", "not", "allOf", "anyOf", "if", "then", "else"]);
const tipoDe = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);
const unir = (p: string, k: string): string => (p ? `${p}.${k}` : k);
const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function resolver(raiz: S, ref: string): S {
  assert.ok(ref.startsWith("#/"), `only local $ref is supported: ${ref}`);
  let x = raiz;
  for (const parte of ref.slice(2).split("/")) { x = x?.[parte]; }
  assert.ok(x !== undefined, `$ref ${ref} does not resolve`);
  return x;
}

function revisar(raiz: S, s: S, v: unknown, path: string, out: Fallo[]): void {
  if (s === true) return;
  if (s === false) { out.push({ path, keyword: "false" }); return; }
  for (const k of Object.keys(s)) if (!PALABRAS.has(k) && !ANOTACIONES.has(k) && !k.startsWith("x-")) throw new Error(`the test checker does not implement the keyword «${k}» (at ${path || "<root>"})`);
  const falla = (keyword: string, p = path) => out.push({ path: p, keyword });
  if (s.$ref !== undefined) revisar(raiz, resolver(raiz, s.$ref), v, path, out);
  const t = tipoDe(v);
  if (s.type !== undefined) {
    const ok = ([] as string[]).concat(s.type).some((x) => x === t || (x === "number" && t === "integer"));
    if (!ok) falla("type");
  }
  if (s.const !== undefined && !igual(s.const, v)) falla("const");
  if (s.enum !== undefined && !s.enum.some((x: unknown) => igual(x, v))) falla("enum");
  if (typeof v === "string") {
    const largo = [...v].length;
    if (s.minLength !== undefined && largo < s.minLength) falla("minLength");
    if (s.maxLength !== undefined && largo > s.maxLength) falla("maxLength");
    if (s.pattern !== undefined && !new RegExp(s.pattern, "u").test(v)) falla("pattern");
  }
  if (typeof v === "number") {
    if (s.minimum !== undefined && v < s.minimum) falla("minimum");
    if (s.maximum !== undefined && v > s.maximum) falla("maximum");
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) falla("minItems");
    if (s.maxItems !== undefined && v.length > s.maxItems) falla("maxItems");
    if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) falla("uniqueItems");
    const delante: S[] = s.prefixItems ?? [];
    delante.forEach((sub, i) => { if (i < v.length) revisar(raiz, sub, v[i], `${path}[${i}]`, out); });
    if (s.items !== undefined) v.forEach((x, i) => { if (i >= delante.length) revisar(raiz, s.items, x, `${path}[${i}]`, out); }); // 2020-12: `items` is for what comes after `prefixItems`
  }
  if (t === "object") {
    const o = v as Record<string, unknown>, claves = Object.keys(o);
    for (const k of s.required ?? []) if (!Object.hasOwn(o, k)) falla("required", unir(path, k));
    if (s.minProperties !== undefined && claves.length < s.minProperties) falla("minProperties");
    if (s.maxProperties !== undefined && claves.length > s.maxProperties) falla("maxProperties");
    for (const [k, sub] of Object.entries<S>(s.properties ?? {})) if (Object.hasOwn(o, k)) revisar(raiz, sub, o[k], unir(path, k), out);
    if (s.propertyNames !== undefined) for (const k of claves) { const tmp: Fallo[] = []; revisar(raiz, s.propertyNames, k, "", tmp); if (tmp.length) falla("propertyNames", unir(path, k)); }
    if (s.additionalProperties !== undefined) for (const k of claves) {
      if (Object.hasOwn(s.properties ?? {}, k)) continue;
      if (s.additionalProperties === false) falla("additionalProperties", unir(path, k));
      else revisar(raiz, s.additionalProperties, o[k], unir(path, k), out);
    }
  }
  if (s.not !== undefined) { const tmp: Fallo[] = []; revisar(raiz, s.not, v, path, tmp); if (!tmp.length) falla("not"); }
  for (const sub of s.allOf ?? []) revisar(raiz, sub, v, path, out);
  if (s.anyOf !== undefined && !s.anyOf.some((sub: S) => { const tmp: Fallo[] = []; revisar(raiz, sub, v, path, tmp); return !tmp.length; })) falla("anyOf");
  if (s.if !== undefined) {
    const tmp: Fallo[] = [];
    revisar(raiz, s.if, v, path, tmp);
    if (!tmp.length) { if (s.then !== undefined) revisar(raiz, s.then, v, path, out); }
    else if (s.else !== undefined) revisar(raiz, s.else, v, path, out);
  }
}

// ---------- the schemas ----------
const esquemas = new Map<string, S>(); // "habitante@1" → parsed schema
for (const f of readdirSync(CARPETA).sort()) {
  if (!f.endsWith(".schema.json")) continue;
  esquemas.set(f.slice(0, -".schema.json".length), JSON.parse(readFileSync(join(CARPETA, f), "utf8")));
}
const conEsquema = (formato: string, doc: unknown): { ok: boolean; paths: string[] } => {
  const s = esquemas.get(formato);
  assert.ok(s, `no schema for ${formato}`);
  const out: Fallo[] = [];
  revisar(s, s, doc, "", out);
  return { ok: out.length === 0, paths: out.map((x) => x.path) };
};

// ---------- the engine's validators, all reduced to { ok, paths } (paths as the engine reports them, without the file prefix) ----------
const deIssues = (r: { ok: boolean; issues?: { path: string }[] }, prefijo = ""): { ok: boolean; paths: string[] } =>
  r.ok ? { ok: true, paths: [] } : { ok: false, paths: (r.issues ?? []).map((i) => (i.path === prefijo ? "" : prefijo && i.path.startsWith(`${prefijo}.`) ? i.path.slice(prefijo.length + 1) : i.path)) };
// objeto@1 reports plain sentences: the field is the first «name» (a factorRiesgo problem begins «<file> factorRiesgo:»)
const deObjeto = (o: unknown): { ok: boolean; paths: string[] } => {
  const r = leerObjeto("f", JSON.stringify(o));
  if (r.ok) return { ok: true, paths: [] };
  return { ok: false, paths: r.problemas.map((p) => { const campo = /«([^»]+)»/.exec(p)?.[1] ?? ""; return / factorRiesgo:/.test(p) ? `factorRiesgo.${campo}` : campo; }) };
};
// evento@1 is a book line written by `registrar`, which only says yes or no
const FECHA = new Date("2026-12-07T10:00:00.000Z");
const deEvento = (linea: any): { ok: boolean; paths: string[] } => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "esquemas-evento-"));
  const libro = crearLibro(dir, () => FECHA);
  return { ok: libro.registrar(linea.tipo, linea.datos), paths: [] };
};
// condiciones@1 reports plain sentences «path: how to fix», and confianza@1 «emisores[i]: …» or a sentence about «formato» / «emisores»
const deTextos = (r: { ok: boolean; issues?: string[] }): { ok: boolean; paths: string[] } => (r.ok ? { ok: true, paths: [] } : { ok: false, paths: (r.issues ?? []).map((t) => t.split(":")[0]) });
const deConfianza = (o: unknown): { ok: boolean; paths: string[] } => {
  const r = leerConfianza(JSON.stringify(o));
  return r.problemas.length === 0 ? { ok: true, paths: [] } : { ok: false, paths: r.problemas.map((p) => (p.startsWith("emisores[") ? p.split(":")[0] : /«formato»/.test(p) ? "formato" : "emisores")) };
};
const motor: Record<string, (o: any) => { ok: boolean; paths: string[] }> = {
  "entorno@1": (o) => deIssues(validarEntorno(o), "entorno"),
  "naturaleza@1": (o) => deIssues(leerNaturaleza(o), "naturaleza"),
  "espacio-base@1": (o) => deIssues(leerEspacioBase(o), "espacio-base"),
  "confianza@1": deConfianza,
  "condiciones@1": (o) => deTextos(validarCondiciones(o)),
  "habitante@1": (o) => deIssues(validarHabitante(o, "h"), "h"),
  "ficha@1": (o) => deIssues(validarFicha(o, "f"), "f"),
  "agente@1": (o) => deIssues(validarAgente(o, "a"), "a"),
  "mision@1": (o) => deIssues(leerMision(o)),
  "pnj@1": (o) => deIssues(leerPnj(o)),
  "cosa@1": (o) => deIssues(leerCosa(o)),
  "secuencia@1": (o) => deIssues(leerSecuencia(o)),
  "objeto@1": deObjeto,
  "evento@1": deEvento,
};

// ---------- (a) every real file of the templates and the example adventure ----------
const CARPETAS_REALES = ["plantillas", "aventuras"];
function* json(dir: string): Generator<string> {
  for (const n of readdirSync(dir).sort()) {
    if (n === "node_modules" || n === ".git") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* json(p);
    else if (n.endsWith(".json")) yield p;
  }
}

test("every world file of the templates and the example adventure passes its public schema and the engine's validator", () => {
  const vistos = new Map<string, number>();
  for (const c of CARPETAS_REALES) for (const p of json(join(RAIZ, c))) {
    let doc: any;
    try { doc = JSON.parse(readFileSync(p, "utf8")); } catch { continue; }
    const formato = doc && typeof doc === "object" ? (typeof doc.formato === "string" ? doc.formato : typeof doc.schema === "string" ? doc.schema.replace(/^numinia-engine\//, "") : undefined) : undefined; // most files tag themselves `formato`; the entorno/ ones `schema: "numinia-engine/<format>"`
    if (typeof formato !== "string" || !esquemas.has(formato)) continue;
    const donde = relative(RAIZ, p), m = motor[formato](doc), s = conEsquema(formato, doc);
    assert.ok(m.ok, `${donde}: the engine's validator rejects it (${m.paths.join(", ")}): a template must be valid`);
    assert.ok(s.ok, `${donde}: the engine accepts it but the ${formato} schema rejects it at ${s.paths.join(", ")}`);
    vistos.set(formato, (vistos.get(formato) ?? 0) + 1);
  }
  // the formats an author writes by hand most must be exercised by a real file at least once
  for (const f of ["habitante@1", "pnj@1", "mision@1", "cosa@1", "ficha@1", "objeto@1", "entorno@1", "naturaleza@1", "espacio-base@1", "confianza@1", "condiciones@1"]) assert.ok((vistos.get(f) ?? 0) > 0, `no real file of ${f} was found under ${CARPETAS_REALES.join(", ")}`);
});

// ---------- (b) broken examples ----------
type Caso = {
  nombre: string; cambia: (d: any) => void;
  /** The engine's path (what its issue says); evento@1 has none. */
  ruta?: string;
  /** How the schema's path relates: `igual` (default), `esquema-dentro` (the schema points deeper, e.g. the bad item of a list the engine blames as a whole), `motor-dentro` (the engine points deeper). */
  rel?: "igual" | "esquema-dentro" | "motor-dentro";
  /** Known gap: the engine rejects it, the schema cannot say it (why). Only the engine is asserted. */
  soloMotor?: string;
};
const lia = JSON.parse(readFileSync(join(RAIZ, "aventuras/ejemplo/habitantes/lia.json"), "utf8"));
const lira = JSON.parse(readFileSync(join(RAIZ, "aventuras/ejemplo/objetos/lira-de-nyx.json"), "utf8"));
const SHA = "a".repeat(64);
const pareja = nuevaPareja();
const BASES: Record<string, any> = {
  "habitante@1": lia,
  "ficha@1": { formato: "ficha@1", nombre: "A small world", descripcion: "Walk around.", idioma: "en", aforo: 20, avatar: "skelly", audio: { ambiente: "ambiente-numinia", ambiente_ganancia: 1, avisos: { recibida: "ui-confirmar", entregada: "" }, ambiente_sintetizado: ["viento"] }, tema: { fondo: "#101010", titulos: "geist", forma: "pildora" }, interfaz: { ocultar: ["gestos"] }, notas: "x", futuro: { algo: 1 } },
  "agente@1": { formato: "agente@1", id: "visitante", nombre: "Visitante", responsable: "Numen", clave: pareja.publica, rol: "invitados", presencia: "a-demanda", notas: "n" },
  "mision@1": {
    formato: "mision@1", id: "demo", titulo: "Demo", descripcion: "A demo quest.", requisitos: { misiones: ["otra"] },
    pasos: [
      { id: "ir", tipo: "llega_a", texto: "Go", x: 1, z: 2, radio: 4, lugar: "Plaza", y: 1 },
      { id: "hablar", tipo: "habla_con", texto: "Talk", pnj: "alma" },
      { id: "coger", tipo: "coge", texto: "Take", cosa: "caja", otorga: "lira-de-nyx", abreLibro: true },
      { id: "dar", tipo: "entrega", texto: "Give", cosa: "caja", pnj: "alma" },
      { id: "poner", tipo: "hace", texto: "Place", accion: "coloca", modelo: "bloque" },
      { id: "foto", tipo: "foto", texto: "Photo", objetivo: { x: 1, y: 0.5, z: 2, radio: 1 }, distancia: 10 },
    ],
    recompensas: [{ tipo: "insignia", id: "i", nombre: "N" }, { tipo: "semilla", color: "azul", n: 2 }, { tipo: "objeto", id: "o", nombre: "O", descripcion: "d", modelo: SHA, licencia: "CC0-1.0" }],
    textos: { aceptada: "a", completada: "b" }, repetible: false, pistas: false,
    evaluacion: { titulo: "Result", base: 100, minimo: 0, resta: { fotos_erroneas: 5 }, tiempo: { referencia_min: 20, resta_por_minuto: 1 }, muestra: ["tiempo", "fotos_erroneas"], etiquetas: {}, fases: [{ nombre: "One", hasta: "dar" }] },
    notas: "n",
  },
  "pnj@1": {
    formato: "pnj@1", id: "alma", nombre: "Alma", oficio: "Guide", voz: "mujer-mayor", descripcion: "d", apariencia: { modelo: SHA, escala: 1 }, posicion: { x: 0, z: 3, y: 0 }, giro: 10, radio: 3, reposo: true, mira: true, oculto: false,
    posiciones: [{ si: { mision: "demo", estado: "hecha" }, posicion: { x: 1, z: 3 }, giro: 0 }, { posicion: { x: 0, z: 3 }, ronda: { puntos: [{ x: 0, z: 3, pausa: 2 }, { x: 2, z: 3 }], velocidad: 1, modo: "vuelta" } }],
    dialogo: {
      entradas: [{ si: [{ mision: "demo", estado: "activa", paso: "hablar" }], nodo: "hola" }, { nodo: "hola" }],
      nodos: { hola: { texto: "Hi", opciones: [{ texto: "Quest?", accion: { tipo: "dar_mision", mision: "demo" } }, { texto: "Bye", ir: "hola", accion: { tipo: "despedir" } }] } },
    },
  },
  "cosa@1": {
    formato: "cosa@1", id: "caja", nombre: "Box", descripcion: "d", apariencia: { modelo: SHA, escala: 1, color: "#3a7bd5", usada: { modelo: SHA } }, posicion: { x: 1, z: 1, y: 0.5 }, radio: 2, aviso: "take the box",
    dialogo: { entradas: [{ nodo: "n" }], nodos: { n: { texto: "A box.", opciones: [{ texto: "Use", accion: { tipo: "avanzar_paso", mision: "demo" } }, { texto: "Leave", accion: { tipo: "despedir" } }] } } },
    marcable: { marcar: "Mark", offset: { x: 0, y: 0.6, z: 0 } },
  },
  "secuencia@1": {
    formato: "secuencia@1", id: "alas", duracion: 10, notas: "n",
    pistas: [
      { tipo: "texto", t: 1, texto: "Hi" }, { tipo: "sonido", t: 2, sonido: "magia" },
      { tipo: "mueve", pnj: "alma", claves: [{ t: 0, x: 1, z: 1 }, { t: 5, x: 3, z: 3, y: 1, giro: 90 }] },
      { tipo: "muestra", modelo: SHA, pnj: "alma", offset: { y: 1 }, desde: 1, hasta: 5, escala: 2, giro: 10 },
      { tipo: "muestra", modelo: SHA, x: 1, y: 0, z: 2 },
    ],
  },
  "objeto@1": lira,
  "evento@1": { v: "evento@1", t: "2026-12-07T10:00:00.000Z", tipo: "combate.fin", datos: { zona: "z", especie: "s", resultado: "gana", duracion_s: 12.5, participantes: 3 } },
  "entorno@1": {
    schema: ESQUEMA_ENTORNO, preset: "propio",
    cielo: { tipo: "degradado", arriba: "#018EA1", horizonte: "#F9EBDC", imagen: "", turbidez: 2, nubes: 0.3 },
    luz: { hdr: "", ambiente: 1, cielo: "#bcd6ee", suelo: "#6b5a45" },
    hora: { valor: 12, mueveElSol: false, cicloMinutos: 0 },
    sol: { sigueAlReal: false, altura: 45, rumbo: 30, intensidad: 3, color: "#fff4e0" },
    niebla: { cerca: 60, lejos: 380, color: "#c9d8e4", delCielo: true },
    viento: { rumbo: 45, fuerza: 2 },
    suelo: { tipo: "hierba", color: "#ffffff", escala: 1, forma: "disco", radio: 200 },
    tono: { curva: "neutro", exposicion: 1 }, hitos: true, rejilla: false, mapa: { corte: 3 },
    aparicion: { x: 0, z: 3, radio: 3, giro: 90 }, aparicionFoto: true, camara: { inicio: "primera", distanciaMax: 2.5 }, movimiento: { andar: 3, correr: 6, fov: 70 },
    sueloMinimo: -50, vuelta: { x: 0, y: 1, z: 0, siempre: true }, vuelo: "constructores", tema: "black-and-white",
    caminos: [{ desde: [0, 0], hasta: [10, 10] }], caminosColor: "#7fe8ff", notas: "n", futuro: { a: 1 },
  },
  "naturaleza@1": { schema: ESQUEMA_NATURALEZA, activa: true, semilla: 42, tamano: 200, plaza: 12, densidad: { arboles: 0.5, hierba: 0.5 }, estanque: true, paleta: "verano", estacion: "otono", fauna: { activa: true, densidad: 0.5, especies: ["luciernaga-ambar", "mariposa-rele"] } },
  "espacio-base@1": { schema: ESQUEMA_ESPACIO_BASE, activa: true, semilla: 7, objeto: "logo-khepri", agentes: 2 },
  "confianza@1": { formato: "confianza@1", describe: "d", emisores: [{ emisor: pareja.publica, nombre: "Neighbour", nota: "n" }] },
  "condiciones@1": {
    formato: CONDICIONES, puerta: true,
    capas: [
      { capa: "casa", nombre: "House", version: "1.0", versionWeb: "terms@1", puntos: [{ id: "uso", titulo: "Terms", texto: "Text.", obligatorio: true, tipo: "norma" }, { id: "informe", titulo: "Report", texto: "Text.", obligatorio: false, tipo: "datos" }] },
      { capa: "comunidad", version: "2", puntos: [{ id: "turno", titulo: "Turns", texto: "Text.", obligatorio: true }] },
    ],
  },
};

const largo = (n: number) => "x".repeat(n);
const CASOS: Record<string, Caso[]> = {
  "habitante@1": [
    { nombre: "no id", cambia: (d) => { delete d.id; }, ruta: "id" },
    { nombre: "id with capitals", cambia: (d) => { d.id = "Lia"; }, ruta: "id" },
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "habitante@2"; }, ruta: "formato" },
    { nombre: "name too long", cambia: (d) => { d.nombre = largo(33); }, ruta: "nombre" },
    { nombre: "name says IA", cambia: (d) => { d.nombre = "Robot IA"; }, ruta: "nombre" },
    { nombre: "name with braces", cambia: (d) => { d.nombre = "A{b}"; }, ruta: "nombre" },
    { nombre: "empty description", cambia: (d) => { d.descripcion = "  "; }, ruta: "descripcion" },
    { nombre: "escalón 3", cambia: (d) => { d.escalon = 3; }, ruta: "escalon" },
    { nombre: "escalón 4 without a brain", cambia: (d) => { delete d.cerebro; }, ruta: "cerebro" },
    { nombre: "persona too long", cambia: (d) => { d.cerebro.persona = largo(1501); }, ruta: "cerebro" , rel: "esquema-dentro" },
    { nombre: "daily cap 0", cambia: (d) => { d.cerebro.tope = 0; }, ruta: "cerebro.tope" },
    { nombre: "daily cap 1.5", cambia: (d) => { d.cerebro.tope = 1.5; }, ruta: "cerebro.tope" },
    { nombre: "model id with a space", cambia: (d) => { d.cerebro.modelo = "a b"; }, ruta: "cerebro.modelo" },
    { nombre: "knowledge path climbs out", cambia: (d) => { d.cerebro.saber = "../secreto.md"; }, ruta: "cerebro.saber" },
    { nombre: "verbs: a name that is not a verb", cambia: (d) => { d.verbos = ["explotar"]; }, ruta: "verbos", rel: "esquema-dentro" },
    { nombre: "verbs: one repeated", cambia: (d) => { d.verbos = ["gesto", "gesto"]; }, ruta: "verbos" },
    { nombre: "empty walk", cambia: (d) => { d.ruta = []; }, ruta: "ruta" },
    { nombre: "walk point out of range", cambia: (d) => { d.ruta[0].x = 61; }, ruta: "ruta", rel: "esquema-dentro" },
    { nombre: "pause 121", cambia: (d) => { d.pausa = 121; }, ruta: "pausa" },
    { nombre: "pause as text", cambia: (d) => { d.pausa = "4"; }, ruta: "pausa" },
    { nombre: "greeting radius 16", cambia: (d) => { d.saludo.radio = 16; }, ruta: "saludo.radio" },
    { nombre: "greeting every 29 s", cambia: (d) => { d.saludo.cada = 29; }, ruta: "saludo.cada" },
    { nombre: "nine greeting phrases", cambia: (d) => { d.saludo.frases = Array(9).fill("hi"); }, ruta: "saludo.frases" },
    { nombre: "greeting phrase too long", cambia: (d) => { d.saludo.frases[0] = largo(161); }, ruta: "saludo.frases", rel: "esquema-dentro" },
    { nombre: "unknown gesture", cambia: (d) => { d.saludo.gesto = "volar"; }, ruta: "saludo.gesto" },
    { nombre: "answers as text", cambia: (d) => { d.respuestas = "x"; }, ruta: "respuestas" },
    { nombre: "answer without words", cambia: (d) => { d.respuestas[0].si = []; }, ruta: "respuestas[0]", rel: "esquema-dentro" },
    { nombre: "17 answers", cambia: (d) => { d.respuestas = Array(17).fill({ si: ["hola"], dice: "x" }); }, ruta: "respuestas" },
    { nombre: "body is not a sha256", cambia: (d) => { d.apariencia = { modelo: "abc" }; }, ruta: "apariencia.modelo" },
    { nombre: "body scale 0", cambia: (d) => { d.apariencia = { modelo: SHA, escala: 0 }; }, ruta: "apariencia.escala" },
    { nombre: "body unknown field", cambia: (d) => { d.apariencia = { modelo: SHA, color: "red" }; }, ruta: "apariencia.color" },
    { nombre: "unknown field", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
    { nombre: "a key pasted in the persona", cambia: (d) => { d.cerebro.persona = `sk-${largo(30)}`; }, soloMotor: "text that looks like a provider key is an engine-only rule" },
  ],
  "ficha@1": [
    { nombre: "no name", cambia: (d) => { delete d.nombre; }, ruta: "nombre" },
    { nombre: "name too long", cambia: (d) => { d.nombre = largo(61); }, ruta: "nombre" },
    { nombre: "name with <", cambia: (d) => { d.nombre = "a<b"; }, ruta: "nombre" },
    { nombre: "name with a line break", cambia: (d) => { d.nombre = "a\nb"; }, ruta: "nombre" },
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "ficha@2"; }, ruta: "formato" },
    { nombre: "description too long", cambia: (d) => { d.descripcion = largo(501); }, ruta: "descripcion" },
    { nombre: "cover is not a sha256 name", cambia: (d) => { d.portada = "portada.png"; }, ruta: "portada" },
    { nombre: "loading picture as gif", cambia: (d) => { d.carga = `${SHA}.gif`; }, ruta: "carga" },
    { nombre: "credit too long", cambia: (d) => { d.carga_credito = largo(121); }, ruta: "carga_credito" },
    { nombre: "unknown house avatar", cambia: (d) => { d.avatar = "nadie"; }, ruta: "avatar" },
    { nombre: "language in capitals", cambia: (d) => { d.idioma = "EN"; }, ruta: "idioma" },
    { nombre: "capacity 0", cambia: (d) => { d.aforo = 0; }, ruta: "aforo" },
    { nombre: "capacity 1001", cambia: (d) => { d.aforo = 1001; }, ruta: "aforo" },
    { nombre: "capacity 1.5", cambia: (d) => { d.aforo = 1.5; }, ruta: "aforo" },
    { nombre: "audio as text", cambia: (d) => { d.audio = "x"; }, ruta: "audio" },
    { nombre: "ambient gain 5", cambia: (d) => { d.audio.ambiente_ganancia = 5; }, ruta: "audio.ambiente_ganancia" },
    { nombre: "ambient id with capitals", cambia: (d) => { d.audio.ambiente = "Ambiente"; }, ruta: "audio.ambiente" },
    { nombre: "a notice that does not exist", cambia: (d) => { d.audio.avisos.perdida = "x"; }, ruta: "audio.avisos.perdida" },
    { nombre: "nine synthesised beds", cambia: (d) => { d.audio.ambiente_sintetizado = Array(9).fill("viento"); }, ruta: "audio.ambiente_sintetizado" },
  ],
  "agente@1": [
    { nombre: "no key", cambia: (d) => { delete d.clave; }, ruta: "clave" },
    { nombre: "key too short", cambia: (d) => { d.clave = "ed25519:abc"; }, ruta: "clave" },
    { nombre: "key without the prefix", cambia: (d) => { d.clave = d.clave.slice(8); }, ruta: "clave" },
    { nombre: "id too short", cambia: (d) => { d.id = "a"; }, ruta: "id" },
    { nombre: "id with capitals", cambia: (d) => { d.id = "Visita"; }, ruta: "id" },
    { nombre: "no name", cambia: (d) => { delete d.nombre; }, ruta: "nombre" },
    { nombre: "name says IA", cambia: (d) => { d.nombre = "Bot IA"; }, ruta: "nombre" },
    { nombre: "name too long", cambia: (d) => { d.nombre = largo(33); }, ruta: "nombre" },
    { nombre: "name with a line break", cambia: (d) => { d.nombre = "a\nb"; }, ruta: "nombre" },
    { nombre: "no responsible", cambia: (d) => { delete d.responsable; }, ruta: "responsable" },
    { nombre: "role with capitals", cambia: (d) => { d.rol = "Invitados"; }, ruta: "rol" },
    { nombre: "unknown presence", cambia: (d) => { d.presencia = "nunca"; }, ruta: "presencia" },
    { nombre: "notes too long", cambia: (d) => { d.notas = largo(1001); }, ruta: "notas" },
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "agente@2"; }, ruta: "formato" },
    { nombre: "a private key pasted in the notes", cambia: (d) => { d.notas = "-----BEGIN PRIVATE KEY-----"; }, soloMotor: "text that looks like a private key is an engine-only rule" },
  ],
  "mision@1": [
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "mision@2"; }, ruta: "formato" },
    { nombre: "no title", cambia: (d) => { delete d.titulo; }, ruta: "titulo" },
    { nombre: "title too long", cambia: (d) => { d.titulo = largo(81); }, ruta: "titulo" },
    { nombre: "id with a space", cambia: (d) => { d.id = "a b"; }, ruta: "id" },
    { nombre: "no description", cambia: (d) => { delete d.descripcion; }, ruta: "descripcion" },
    { nombre: "unknown field", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
    { nombre: "no steps", cambia: (d) => { d.pasos = []; }, ruta: "pasos" },
    { nombre: "17 steps", cambia: (d) => { d.pasos = Array.from({ length: 17 }, (_, i) => ({ id: `p${i}`, tipo: "usa", texto: "t", cosa: "c" })); }, ruta: "pasos" },
    { nombre: "unknown step kind", cambia: (d) => { d.pasos[0].tipo = "vuela"; }, ruta: "pasos[0].tipo" },
    { nombre: "step without id", cambia: (d) => { delete d.pasos[1].id; }, ruta: "pasos[1].id" },
    { nombre: "step id with capitals", cambia: (d) => { d.pasos[1].id = "Hablar"; }, ruta: "pasos[1].id" },
    { nombre: "step text too long", cambia: (d) => { d.pasos[1].texto = largo(161); }, ruta: "pasos[1].texto" },
    { nombre: "step with unknown field", cambia: (d) => { d.pasos[1].cosa = "x"; }, ruta: "pasos[1].cosa" },
    { nombre: "llega_a out of the world", cambia: (d) => { d.pasos[0].x = 3000; }, ruta: "pasos[0].x" },
    { nombre: "llega_a radius 0", cambia: (d) => { d.pasos[0].radio = 0; }, ruta: "pasos[0].radio" },
    { nombre: "llega_a without a place name", cambia: (d) => { delete d.pasos[0].lugar; }, ruta: "pasos[0].lugar" },
    { nombre: "llega_a height 31", cambia: (d) => { d.pasos[0].y = 31; }, ruta: "pasos[0].y" },
    { nombre: "habla_con without a person", cambia: (d) => { delete d.pasos[1].pnj; }, ruta: "pasos[1].pnj" },
    { nombre: "coge with a non-boolean abreLibro", cambia: (d) => { d.pasos[2].abreLibro = "si"; }, ruta: "pasos[2].abreLibro" },
    { nombre: "entrega with no thing", cambia: (d) => { delete d.pasos[3].cosa; }, ruta: "pasos[3].cosa" },
    { nombre: "entrega with cosa and cosas", cambia: (d) => { d.pasos[3].cosas = ["caja"]; }, ruta: "pasos[3].cosa", rel: "motor-dentro" },
    { nombre: "entrega with 9 things", cambia: (d) => { delete d.pasos[3].cosa; d.pasos[3].cosas = Array.from({ length: 9 }, (_, i) => `c${i}`); }, ruta: "pasos[3].cosas" },
    { nombre: "hace with an unknown action", cambia: (d) => { d.pasos[4].accion = "vuela"; }, ruta: "pasos[4].accion" },
    { nombre: "hace: a model with another action", cambia: (d) => { d.pasos[4].accion = "mueve"; }, ruta: "pasos[4].modelo" },
    { nombre: "hace: a model that is a sha256", cambia: (d) => { d.pasos[4].modelo = SHA; }, ruta: "pasos[4].modelo" },
    { nombre: "hace: a cable id with coloca", cambia: (d) => { d.pasos[4].disparador = "x"; }, ruta: "pasos[4].disparador" },
    { nombre: "marca with a repeated thing", cambia: (d) => { d.pasos[4] = { id: "m", tipo: "marca", texto: "Mark", cosas: ["a", "a"] }; }, ruta: "pasos[4].cosas[1]", rel: "motor-dentro" },
    { nombre: "marca with 17 things", cambia: (d) => { d.pasos[4] = { id: "m", tipo: "marca", texto: "Mark", cosas: Array.from({ length: 17 }, (_, i) => `c${i}`) }; }, ruta: "pasos[4].cosas" },
    { nombre: "foto without a target", cambia: (d) => { delete d.pasos[5].objetivo; }, ruta: "pasos[5].objetivo" },
    { nombre: "foto target radius 0", cambia: (d) => { d.pasos[5].objetivo.radio = 0; }, ruta: "pasos[5].objetivo.radio" },
    { nombre: "foto distance 61", cambia: (d) => { d.pasos[5].distancia = 61; }, ruta: "pasos[5].distancia" },
    { nombre: "wait 61 s", cambia: (d) => { d.pasos[1].espera = 61; }, ruta: "pasos[1].espera" },
    { nombre: "wait 0 s", cambia: (d) => { d.pasos[1].espera = 0; }, ruta: "pasos[1].espera" },
    { nombre: "pointer id with capitals", cambia: (d) => { d.pasos[1].senala = "Boton"; }, ruta: "pasos[1].senala" },
    { nombre: "requirement with a space", cambia: (d) => { d.requisitos.misiones[0] = "a b"; }, ruta: "requisitos.misiones[0]" },
    { nombre: "nine rewards", cambia: (d) => { d.recompensas = Array(9).fill({ tipo: "insignia", id: "i", nombre: "N" }); }, ruta: "recompensas" },
    { nombre: "unknown reward kind", cambia: (d) => { d.recompensas[0].tipo = "oro"; }, ruta: "recompensas[0].tipo" },
    { nombre: "insignia without name", cambia: (d) => { delete d.recompensas[0].nombre; }, ruta: "recompensas[0].nombre" },
    { nombre: "unknown seed colour", cambia: (d) => { d.recompensas[1].color = "negra"; }, ruta: "recompensas[1].color" },
    { nombre: "100 seeds", cambia: (d) => { d.recompensas[1].n = 100; }, ruta: "recompensas[1].n" },
    { nombre: "reward object with a bad licence", cambia: (d) => { d.recompensas[2].licencia = "libre del todo, creo"; }, ruta: "recompensas[2].licencia" },
    { nombre: "reward object model is not a sha256", cambia: (d) => { d.recompensas[2].modelo = "bloque"; }, ruta: "recompensas[2].modelo" },
    { nombre: "accepted text too long", cambia: (d) => { d.textos.aceptada = largo(201); }, ruta: "textos.aceptada" },
    { nombre: "textos unknown field", cambia: (d) => { d.textos.otra = "x"; }, ruta: "textos.otra" },
    { nombre: "repeatable as text", cambia: (d) => { d.repetible = "si"; }, ruta: "repetible" },
    { nombre: "pistas as text", cambia: (d) => { d.pistas = "no"; }, ruta: "pistas" },
    { nombre: "evaluation base 0", cambia: (d) => { d.evaluacion.base = 0; }, ruta: "evaluacion.base" },
    { nombre: "evaluation base 1.5", cambia: (d) => { d.evaluacion.base = 1.5; }, ruta: "evaluacion.base" },
    { nombre: "evaluation unknown field", cambia: (d) => { d.evaluacion.x = 1; }, ruta: "evaluacion.x" },
    { nombre: "evaluation subtracting time as a counter", cambia: (d) => { d.evaluacion.resta.tiempo = 1; }, ruta: "evaluacion.resta.tiempo" },
    { nombre: "evaluation counter with capitals", cambia: (d) => { d.evaluacion.resta.Fotos = 1; }, ruta: "evaluacion.resta.Fotos" },
    { nombre: "evaluation weight 0", cambia: (d) => { d.evaluacion.resta.fotos_erroneas = 0; }, ruta: "evaluacion.resta.fotos_erroneas" },
    { nombre: "evaluation time without a weight", cambia: (d) => { delete d.evaluacion.tiempo.resta_por_minuto; }, ruta: "evaluacion.tiempo.resta_por_minuto" },
    { nombre: "evaluation repeated row", cambia: (d) => { d.evaluacion.muestra = ["tiempo", "tiempo"]; }, ruta: "evaluacion.muestra[1]", rel: "motor-dentro" },
    { nombre: "evaluation label too long", cambia: (d) => { d.evaluacion.muestra.push("otra"); d.evaluacion.etiquetas.otra = largo(41); }, ruta: "evaluacion.etiquetas.otra" },
    { nombre: "evaluation phase without a closing step", cambia: (d) => { d.evaluacion.fases = [{ nombre: "A" }]; }, ruta: "evaluacion.fases[0].hasta" },
    { nombre: "minimo above base", cambia: (d) => { d.evaluacion.minimo = 200; }, soloMotor: "minimo ≤ base is a cross-field rule" },
    { nombre: "a step id used twice", cambia: (d) => { d.pasos[1].id = "ir"; }, soloMotor: "unique step ids are a cross-item rule" },
  ],
  "pnj@1": [
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "pnj@2"; }, ruta: "formato" },
    { nombre: "no position", cambia: (d) => { delete d.posicion; }, ruta: "posicion" },
    { nombre: "position out of the world", cambia: (d) => { d.posicion.x = 5000; }, ruta: "posicion.x" },
    { nombre: "position height 31", cambia: (d) => { d.posicion.y = 31; }, ruta: "posicion.y" },
    { nombre: "position unknown field", cambia: (d) => { d.posicion.w = 1; }, ruta: "posicion.w" },
    { nombre: "no name", cambia: (d) => { delete d.nombre; }, ruta: "nombre" },
    { nombre: "trade too long", cambia: (d) => { d.oficio = largo(41); }, ruta: "oficio" },
    { nombre: "unknown voice", cambia: (d) => { d.voz = "robot"; }, ruta: "voz" },
    { nombre: "talk radius 9", cambia: (d) => { d.radio = 9; }, ruta: "radio" },
    { nombre: "turn 181", cambia: (d) => { d.giro = 181; }, ruta: "giro" },
    { nombre: "breathing as text", cambia: (d) => { d.reposo = "si"; }, ruta: "reposo" },
    { nombre: "body scale 51", cambia: (d) => { d.apariencia.escala = 51; }, ruta: "apariencia.escala" },
    { nombre: "body is not a sha256", cambia: (d) => { d.apariencia.modelo = "robot"; }, ruta: "apariencia.modelo" },
    { nombre: "unknown field", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
    { nombre: "no dialogue", cambia: (d) => { delete d.dialogo; }, ruta: "dialogo" },
    { nombre: "no nodes", cambia: (d) => { d.dialogo.nodos = {}; }, ruta: "dialogo.nodos" },
    { nombre: "node name with a space", cambia: (d) => { d.dialogo.nodos["mal nombre"] = d.dialogo.nodos.hola; }, ruta: "dialogo.nodos.mal nombre" },
    { nombre: "node text too long", cambia: (d) => { d.dialogo.nodos.hola.texto = largo(401); }, ruta: "dialogo.nodos.hola.texto" },
    { nombre: "node with 5 options", cambia: (d) => { d.dialogo.nodos.hola.opciones = Array(5).fill({ texto: "x" }); }, ruta: "dialogo.nodos.hola.opciones" },
    { nombre: "option text too long", cambia: (d) => { d.dialogo.nodos.hola.opciones[0].texto = largo(101); }, ruta: "dialogo.nodos.hola.opciones[0].texto" },
    { nombre: "option unknown field", cambia: (d) => { d.dialogo.nodos.hola.opciones[0].x = 1; }, ruta: "dialogo.nodos.hola.opciones[0].x" },
    { nombre: "action without a quest", cambia: (d) => { delete d.dialogo.nodos.hola.opciones[0].accion.mision; }, ruta: "dialogo.nodos.hola.opciones[0].accion.mision" },
    { nombre: "unknown action", cambia: (d) => { d.dialogo.nodos.hola.opciones[0].accion.tipo = "vuela"; }, ruta: "dialogo.nodos.hola.opciones[0].accion.tipo" },
    { nombre: "no entries", cambia: (d) => { d.dialogo.entradas = []; }, ruta: "dialogo.entradas" },
    { nombre: "entry without a node", cambia: (d) => { delete d.dialogo.entradas[1].nodo; }, ruta: "dialogo.entradas[1].nodo" },
    { nombre: "condition with an unknown state (list)", cambia: (d) => { d.dialogo.entradas[0].si[0].estado = "rota"; }, ruta: "dialogo.entradas[0].si[0].estado" },
    { nombre: "condition with an unknown state (single)", cambia: (d) => { d.dialogo.entradas[0].si = { mision: "demo", estado: "rota" }; }, ruta: "dialogo.entradas[0].si.estado" },
    { nombre: "condition without a quest", cambia: (d) => { delete d.dialogo.entradas[0].si[0].mision; }, ruta: "dialogo.entradas[0].si[0].mision" },
    { nombre: "condition step with a state that is not active", cambia: (d) => { d.dialogo.entradas[0].si[0].estado = "hecha"; }, ruta: "dialogo.entradas[0].si[0]", rel: "esquema-dentro" },
    { nombre: "empty positions", cambia: (d) => { d.posiciones = []; }, ruta: "posiciones" },
    { nombre: "position entry without place or round", cambia: (d) => { delete d.posiciones[0].posicion; }, ruta: "posiciones[0].posicion" },
    { nombre: "round with one stop", cambia: (d) => { d.posiciones[1].ronda.puntos = [{ x: 0, z: 3 }]; }, ruta: "posiciones[1].ronda.puntos" },
    { nombre: "round too fast", cambia: (d) => { d.posiciones[1].ronda.velocidad = 2; }, ruta: "posiciones[1].ronda.velocidad" },
    { nombre: "round with an unknown mode", cambia: (d) => { d.posiciones[1].ronda.modo = "salta"; }, ruta: "posiciones[1].ronda.modo" },
    { nombre: "round pause 61", cambia: (d) => { d.posiciones[1].ronda.puntos[0].pausa = 61; }, ruta: "posiciones[1].ronda.puntos[0].pausa" },
    { nombre: "a link to a node that does not exist", cambia: (d) => { d.dialogo.nodos.hola.opciones[1].ir = "nada"; }, soloMotor: "node references are checked across the dialogue" },
  ],
  "cosa@1": [
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "cosa@2"; }, ruta: "formato" },
    { nombre: "no prompt", cambia: (d) => { delete d.aviso; }, ruta: "aviso" },
    { nombre: "prompt too long", cambia: (d) => { d.aviso = largo(41); }, ruta: "aviso" },
    { nombre: "no position", cambia: (d) => { delete d.posicion; }, ruta: "posicion" },
    { nombre: "reach 0", cambia: (d) => { d.radio = 0; }, ruta: "radio" },
    { nombre: "reach 9", cambia: (d) => { d.radio = 9; }, ruta: "radio" },
    { nombre: "colour in words", cambia: (d) => { d.apariencia.color = "azul"; }, ruta: "apariencia.color" },
    { nombre: "used look without a model", cambia: (d) => { delete d.apariencia.usada.modelo; }, ruta: "apariencia.usada.modelo" },
    { nombre: "unknown field", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
    { nombre: "description too long", cambia: (d) => { d.descripcion = largo(141); }, ruta: "descripcion" },
    { nombre: "markable as text", cambia: (d) => { d.marcable = "si"; }, ruta: "marcable" },
    { nombre: "mark label too long", cambia: (d) => { d.marcable.marcar = largo(41); }, ruta: "marcable.marcar" },
    { nombre: "mark offset 6", cambia: (d) => { d.marcable.offset.x = 6; }, ruta: "marcable.offset.x" },
    { nombre: "markable unknown field", cambia: (d) => { d.marcable.foo = "x"; }, ruta: "marcable.foo" },
    { nombre: "a thing gives a quest", cambia: (d) => { d.dialogo.nodos.n.opciones[0].accion = { tipo: "dar_mision", mision: "demo" }; }, ruta: "dialogo.nodos.n.opciones[0].accion.tipo" },
    { nombre: "a thing delivers", cambia: (d) => { d.dialogo.nodos.n.opciones[0].accion = { tipo: "entregar", mision: "demo" }; }, ruta: "dialogo.nodos.n.opciones[0].accion.tipo" },
    { nombre: "advance without a quest", cambia: (d) => { delete d.dialogo.nodos.n.opciones[0].accion.mision; }, ruta: "dialogo.nodos.n.opciones[0].accion.mision" },
    { nombre: "node text empty", cambia: (d) => { d.dialogo.nodos.n.texto = ""; }, ruta: "dialogo.nodos.n.texto" },
  ],
  "secuencia@1": [
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "secuencia@2"; }, ruta: "formato" },
    { nombre: "duration 31 s", cambia: (d) => { d.duracion = 31; }, ruta: "duracion" },
    { nombre: "duration 0", cambia: (d) => { d.duracion = 0; }, ruta: "duracion" },
    { nombre: "no tracks", cambia: (d) => { d.pistas = []; }, ruta: "pistas" },
    { nombre: "17 tracks", cambia: (d) => { d.pistas = Array(17).fill({ tipo: "texto", t: 1, texto: "x" }); }, ruta: "pistas" },
    { nombre: "unknown track kind", cambia: (d) => { d.pistas[0].tipo = "baila"; }, ruta: "pistas[0].tipo" },
    { nombre: "track with an unknown field", cambia: (d) => { d.pistas[0].x = 1; }, ruta: "pistas[0].x" },
    { nombre: "line before the start", cambia: (d) => { d.pistas[0].t = -1; }, ruta: "pistas[0].t" },
    { nombre: "line too long", cambia: (d) => { d.pistas[0].texto = largo(121); }, ruta: "pistas[0].texto" },
    { nombre: "unknown house sound", cambia: (d) => { d.pistas[1].sonido = "trueno"; }, ruta: "pistas[1].sonido" },
    { nombre: "movement without keys", cambia: (d) => { d.pistas[2].claves = []; }, ruta: "pistas[2].claves" },
    { nombre: "movement without a person", cambia: (d) => { delete d.pistas[2].pnj; }, ruta: "pistas[2].pnj" },
    { nombre: "13 keys", cambia: (d) => { d.pistas[2].claves = Array.from({ length: 13 }, (_, i) => ({ t: i / 2 })); }, ruta: "pistas[2].claves" },
    { nombre: "key with an unknown field", cambia: (d) => { d.pistas[2].claves[0].q = 1; }, ruta: "pistas[2].claves[0].q" },
    { nombre: "key turn 181", cambia: (d) => { d.pistas[2].claves[1].giro = 181; }, ruta: "pistas[2].claves[1].giro" },
    { nombre: "key height 61", cambia: (d) => { d.pistas[2].claves[1].y = 61; }, ruta: "pistas[2].claves[1].y" },
    { nombre: "shown model without a sha256", cambia: (d) => { delete d.pistas[3].modelo; }, ruta: "pistas[3].modelo" },
    { nombre: "shown model on a person and at a place", cambia: (d) => { d.pistas[3].x = 1; }, ruta: "pistas[3]" },
    { nombre: "shown model at a place with an offset", cambia: (d) => { d.pistas[4].offset = { x: 1 }; }, ruta: "pistas[4].offset" },
    { nombre: "shown model without a place or a person", cambia: (d) => { delete d.pistas[4].x; }, ruta: "pistas[4].x" },
    { nombre: "shown model offset 11", cambia: (d) => { d.pistas[3].offset.y = 11; }, ruta: "pistas[3].offset.y" },
    { nombre: "shown model scale 0", cambia: (d) => { d.pistas[3].escala = 0; }, ruta: "pistas[3].escala" },
    { nombre: "a moment after the end", cambia: (d) => { d.pistas[0].t = 11; }, soloMotor: "the schema bounds a moment by the 30 s maximum, the engine by this sequence's own duration" },
    { nombre: "keys out of order", cambia: (d) => { d.pistas[2].claves = [{ t: 5 }, { t: 3 }]; }, soloMotor: "key order is a cross-item rule" },
  ],
  "objeto@1": [
    { nombre: "wrong format tag", cambia: (d) => { d.formato = "objeto@2"; }, ruta: "formato" },
    { nombre: "no id", cambia: (d) => { delete d.id; }, ruta: "id" },
    { nombre: "id with a space", cambia: (d) => { d.id = "Bad Id"; }, ruta: "id" },
    { nombre: "unknown kind", cambia: (d) => { d.tipo = "bolsa"; }, ruta: "tipo" },
    { nombre: "no class", cambia: (d) => { delete d.clase; }, ruta: "clase" },
    { nombre: "class too long", cambia: (d) => { d.clase = largo(33); }, ruta: "clase" },
    { nombre: "name too long", cambia: (d) => { d.nombre = largo(41); }, ruta: "nombre" },
    { nombre: "description too long", cambia: (d) => { d.descripcion = largo(401); }, ruta: "descripcion" },
    { nombre: "no competence", cambia: (d) => { delete d.competencia; }, ruta: "competencia" },
    { nombre: "property too long", cambia: (d) => { d.propiedad = largo(41); }, ruta: "propiedad" },
    { nombre: "a relic without a risk factor", cambia: (d) => { delete d.factorRiesgo; }, ruta: "factorRiesgo" },
    { nombre: "risk factor without a consequence", cambia: (d) => { delete d.factorRiesgo.consecuencia; }, ruta: "factorRiesgo.consecuencia" },
    { nombre: "risk factor as text", cambia: (d) => { d.factorRiesgo = "alto"; }, ruta: "factorRiesgo" },
    { nombre: "model is not a sha256", cambia: (d) => { d.tipo = "arma"; d.modelo = "abc"; }, ruta: "modelo" },
    { nombre: "icon too long", cambia: (d) => { d.icono = largo(25); }, ruta: "icono" },
    { nombre: "value -1", cambia: (d) => { d.valor = -1; }, ruta: "valor" },
    { nombre: "value 1.5", cambia: (d) => { d.valor = 1.5; }, ruta: "valor" },
    { nombre: "value 10001", cambia: (d) => { d.valor = 10001; }, ruta: "valor" },
  ],
  "evento@1": [
    { nombre: "unknown fact type", cambia: (d) => { d.tipo = "persona.baila"; d.datos = {}; } },
    { nombre: "a key the type does not carry", cambia: (d) => { d.tipo = "persona.cae"; d.datos = { aventura: "x" }; } },
    { nombre: "a person's key", cambia: (d) => { d.datos.jugador = "ana"; } },
    { nombre: "text too long", cambia: (d) => { d.datos.zona = largo(65); } },
    { nombre: "empty text", cambia: (d) => { d.datos.zona = ""; } },
    { nombre: "negative count", cambia: (d) => { d.datos.participantes = -1; } },
    { nombre: "fractional count", cambia: (d) => { d.datos.participantes = 1.5; } },
    { nombre: "count above the cap", cambia: (d) => { d.datos.participantes = 1_000_001; } },
    { nombre: "negative duration", cambia: (d) => { d.datos.duracion_s = -1; } },
    { nombre: "data as a list", cambia: (d) => { d.datos = []; } },
  ],
};

// ---------- the files of entorno/ and the two small ones: cases written as «set this path to this value» ----------
const pon = (d: any, ruta: string, v: unknown): void => { const p = ruta.split("."); let o = d; for (const k of p.slice(0, -1)) o = o[k]; o[p[p.length - 1]] = v; };
const quita = (d: any, ruta: string): void => { const p = ruta.split("."); let o = d; for (const k of p.slice(0, -1)) o = o[k]; delete o[p[p.length - 1]]; };
/** one case: `ruta` set to `v` (the engine blames that same path), unless another path is given */
const c = (nombre: string, ruta: string, v: unknown, extra: Partial<Caso> = {}): Caso => ({ nombre, cambia: (d) => pon(d, ruta, v), ruta, ...extra });
const sin = (nombre: string, ruta: string, extra: Partial<Caso> = {}): Caso => ({ nombre, cambia: (d) => quita(d, ruta), ruta, ...extra });

CASOS["entorno@1"] = [
  c("wrong format tag", "schema", "numinia-engine/entorno@2"),
  c("unknown preset", "preset", "tarde"),
  c("sky kind unknown", "cielo.tipo", "cubo"),
  c("sky colour in words", "cielo.arriba", "azul"), c("sky colour of five digits", "cielo.horizonte", "#12345"), c("sky colour with alpha", "cielo.horizonte", "#11223344"), c("sky colour as a number", "cielo.arriba", 255),
  c("sky picture name too long", "cielo.imagen", largo(73)), c("sky haze 21", "cielo.turbidez", 21), c("clouds 1.5", "cielo.nubes", 1.5), c("clouds as text", "cielo.nubes", "mucho"), c("clouds null", "cielo.nubes", null),
  c("light picture name too long", "luz.hdr", largo(73)), c("ambient 11", "luz.ambiente", 11), c("ambient colour bad", "luz.cielo", "x"), c("ambient ground colour bad", "luz.suelo", "#12"),
  c("hour 25", "hora.valor", 25), c("hour -1", "hora.valor", -1), c("sun follows the hour as text", "hora.mueveElSol", "si"), c("day of 1441 minutes", "hora.cicloMinutos", 1441),
  c("real sun as a number", "sol.sigueAlReal", 1), c("sun height 91", "sol.altura", 91), c("sun bearing 181", "sol.rumbo", 181), c("sun strength 21", "sol.intensidad", 21), c("sun colour bad", "sol.color", "amarillo"),
  c("fog near 5001", "niebla.cerca", 5001), c("fog far -1", "niebla.lejos", -1), c("fog colour bad", "niebla.color", "gris"), c("fog from the sky as text", "niebla.delCielo", "no"),
  c("wind bearing 181", "viento.rumbo", 181), c("wind strength 41", "viento.fuerza", 41),
  c("unknown ground", "suelo.tipo", "lava"), c("ground colour bad", "suelo.color", "verde"), c("ground tile 0", "suelo.escala", 0), c("ground tile 21", "suelo.escala", 21),
  c("unknown ground shape", "suelo.forma", "esfera"), sin("a disc without a radius", "suelo.radio"), c("disc radius 4", "suelo.radio", 4), c("disc radius 1901", "suelo.radio", 1901), c("disc radius as text", "suelo.radio", "grande"),
  c("unknown tone curve", "tono.curva", "filmico"), c("exposure 0.01", "tono.exposicion", 0.01), c("exposure 9", "tono.exposicion", 9),
  c("landmarks as text", "hitos", "si"), c("grid as a number", "rejilla", 1),
  c("map cut 61", "mapa.corte", 61), c("map cut -1", "mapa.corte", -1),
  c("spawn x out of the world", "aparicion.x", 1961), c("spawn radius 0", "aparicion.radio", 0), c("spawn radius 41", "aparicion.radio", 41), c("spawn heading 181", "aparicion.giro", 181), sin("spawn without z", "aparicion.z"),
  c("spawn as a list", "aparicion", []), c("spawn as text", "aparicion", "centro"),
  c("photo spawn as text", "aparicionFoto", "si"),
  c("unknown first view", "camara.inicio", "segunda"), c("camera distance 0.5", "camara.distanciaMax", 0.5), c("camera distance 21", "camara.distanciaMax", 21), c("camera as text", "camara", "primera"),
  c("walk 7 m/s", "movimiento.andar", 7), c("walk 0.1 m/s", "movimiento.andar", 0.1), c("run 7 m/s", "movimiento.correr", 7), c("field of view 29", "movimiento.fov", 29), c("field of view 111", "movimiento.fov", 111), c("pace as a list", "movimiento", [3]),
  c("void height 501", "sueloMinimo", 501), c("void height as text", "sueloMinimo", "abajo"),
  sin("a return point without a void height", "sueloMinimo"), sin("a return point without y", "vuelta.y"), c("return x 2001", "vuelta.x", 2001), c("return y 501", "vuelta.y", 501), c("return always as text", "vuelta.siempre", "si"), c("return point as text", "vuelta", "centro"),
  c("unknown flying rule", "vuelo", "todosss"), c("unknown panel look", "tema", "rosa"),
  c("paths as text", "caminos", "x"), c("fifteen paths", "caminos", Array.from({ length: 15 }, (_, i) => ({ desde: [i, 0], hasta: [i, 10] }))),
  c("a path with three numbers", "caminos", [{ desde: [0, 0, 0], hasta: [10, 10] }], { ruta: "caminos[0].desde" }), c("a path without an end", "caminos", [{ desde: [0, 0] }], { ruta: "caminos[0].hasta" }),
  c("a path out of the world", "caminos", [{ desde: [0, 0], hasta: [1961, 0] }], { ruta: "caminos[0].hasta", rel: "esquema-dentro" }), c("a path as text", "caminos", ["x"], { ruta: "caminos[0]" }),
  c("path colour in words", "caminosColor", "rojo"),
  { nombre: "a path that is a single point", cambia: (d) => { d.caminos = [{ desde: [3, 3], hasta: [3, 3] }]; }, soloMotor: "the length of a path (0.5–2000 m) is a cross-field rule" },
  { nombre: "a path longer than 2000 m", cambia: (d) => { d.caminos = [{ desde: [-1900, 0], hasta: [1900, 0] }]; }, soloMotor: "the length of a path (0.5–2000 m) is a cross-field rule" },
];

CASOS["naturaleza@1"] = [
  c("wrong format tag", "schema", "numinia-engine/naturaleza@2"),
  { nombre: "unknown key", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
  { nombre: "a density key at the top", cambia: (d) => { d.arboles = 1; }, ruta: "arboles" },
  c("off switch as text", "activa", "si"), c("pond as text", "estanque", "si"),
  c("seed -1", "semilla", -1), c("seed above 2147483647", "semilla", 2147483648), c("seed 1.5", "semilla", 1.5), c("seed as text", "semilla", "1"),
  c("size 99", "tamano", 99), c("size 401", "tamano", 401), c("plaza 3", "plaza", 3), c("plaza 41", "plaza", 41),
  c("unknown season (paleta)", "paleta", "invierno"), c("unknown season (estacion)", "estacion", "invierno"),
  c("density as a list", "densidad", []), c("tree density 2", "densidad.arboles", 2), c("grass density -0.1", "densidad.hierba", -0.1),
  { nombre: "density unknown key", cambia: (d) => { d.densidad.agua = 1; }, ruta: "densidad.agua" },
  c("fauna as text", "fauna", "si"), { nombre: "fauna unknown key", cambia: (d) => { d.fauna.extra = 1; }, ruta: "fauna.extra" },
  c("fauna switch as text", "fauna.activa", "si"), c("fauna density 1.1", "fauna.densidad", 1.1),
  c("no species", "fauna.especies", []), c("65 species", "fauna.especies", Array.from({ length: 65 }, (_, i) => `especie-${i}`)),
  c("a species that is a number", "fauna.especies", ["a", 3], { rel: "esquema-dentro" }), c("a species id with capitals", "fauna.especies", ["Luciernaga"], { rel: "esquema-dentro" }),
  c("a species twice", "fauna.especies", ["a", "a"]), c("species as text", "fauna.especies", "a"),
  { nombre: "species ids over 512 bytes together", cambia: (d) => { d.fauna.especies = Array.from({ length: 40 }, (_, i) => `especie-numero-${i}-xxxxxxxx`); }, soloMotor: "the joined list must fit 512 bytes: a cross-item rule" },
];

CASOS["espacio-base@1"] = [
  c("wrong format tag", "schema", "numinia-engine/espacio-base@2"),
  { nombre: "unknown key", cambia: (d) => { d.extra = 1; }, ruta: "extra" },
  c("off switch as text", "activa", "si"),
  c("seed -1", "semilla", -1), c("seed 1.5", "semilla", 1.5), c("seed above 2147483647", "semilla", 2147483648),
  c("model as a number", "objeto", 5), c("model id with capitals", "objeto", "Logo"), c("model id of 41 characters", "objeto", `a${largo(40)}`), c("empty model id", "objeto", ""),
  c("six agents", "agentes", 6), c("-1 agents", "agentes", -1), c("1.5 agents", "agentes", 1.5),
];

CASOS["confianza@1"] = [
  c("wrong format tag", "formato", "confianza@2"), sin("no format tag", "formato"), sin("no issuers", "emisores"), c("issuers as text", "emisores", "x"),
  c("a key that is too short", "emisores", [{ emisor: "ed25519:abc" }], { ruta: "emisores[0]", rel: "esquema-dentro" }),
  c("a key without the prefix", "emisores", [{ emisor: pareja.publica.slice(8) }], { ruta: "emisores[0]", rel: "esquema-dentro" }),
  c("a key of 44 characters", "emisores", [{ emisor: `${pareja.publica}a` }], { ruta: "emisores[0]", rel: "esquema-dentro" }),
  c("an issuer without a key", "emisores", [{ nombre: "x" }], { ruta: "emisores[0]", rel: "esquema-dentro" }),
  c("an issuer that is a number", "emisores", [3], { ruta: "emisores[0]" }),
  c("the second issuer is bad", "emisores", [{ emisor: pareja.publica }, { emisor: "x" }], { ruta: "emisores[1]", rel: "esquema-dentro" }),
];

CASOS["condiciones@1"] = [
  c("wrong format tag", "formato", "condiciones@2"), sin("no layers", "capas"), c("empty layers", "capas", []), c("three layers", "capas", [...BASES["condiciones@1"].capas, BASES["condiciones@1"].capas[0]]), c("layers as text", "capas", "x"),
  c("gate as text", "puerta", "si"),
  c("unknown layer", "capas.0.capa", "mundo", { ruta: "capas[0].capa" }),
  { nombre: "layers in the wrong order", cambia: (d) => { d.capas.reverse(); }, ruta: "capas[0].capa" },
  { nombre: "a layer that is text", cambia: (d) => { d.capas[0] = "casa"; }, ruta: "capas[0].capa", rel: "motor-dentro" },
  { nombre: "empty version", cambia: (d) => { d.capas[0].version = ""; }, ruta: "capas[0].version" },
  { nombre: "version of 41 characters", cambia: (d) => { d.capas[0].version = largo(41); }, ruta: "capas[0].version" },
  { nombre: "version as a number", cambia: (d) => { d.capas[0].version = 1; }, ruta: "capas[0].version" },
  { nombre: "blank layer name", cambia: (d) => { d.capas[0].nombre = "  "; }, ruta: "capas[0].nombre" },
  { nombre: "layer name of 61 characters", cambia: (d) => { d.capas[0].nombre = largo(61); }, ruta: "capas[0].nombre" },
  { nombre: "blank web version", cambia: (d) => { d.capas[0].versionWeb = " "; }, ruta: "capas[0].versionWeb" },
  { nombre: "web version above the cap", cambia: (d) => { d.capas[0].versionWeb = largo(VERSION_WEB_MAX + 1); }, ruta: "capas[0].versionWeb" },
  { nombre: "a layer without points", cambia: (d) => { d.capas[0].puntos = []; }, ruta: "capas[0].puntos" },
  { nombre: "21 points", cambia: (d) => { d.capas[0].puntos = Array.from({ length: 21 }, (_, i) => ({ id: `p${i}`, titulo: "t", texto: "t", obligatorio: false })); }, ruta: "capas[0].puntos" },
  { nombre: "points as text", cambia: (d) => { d.capas[0].puntos = "x"; }, ruta: "capas[0].puntos" },
  { nombre: "a point that is text", cambia: (d) => { d.capas[0].puntos[0] = "x"; }, ruta: "capas[0].puntos[0].id", rel: "motor-dentro" },
  { nombre: "point id with capitals", cambia: (d) => { d.capas[0].puntos[0].id = "Uso"; }, ruta: "capas[0].puntos[0].id" },
  { nombre: "point id of 33 characters", cambia: (d) => { d.capas[0].puntos[0].id = largo(33); }, ruta: "capas[0].puntos[0].id" },
  { nombre: "point without an id", cambia: (d) => { delete d.capas[0].puntos[0].id; }, ruta: "capas[0].puntos[0].id" },
  { nombre: "empty point title", cambia: (d) => { d.capas[0].puntos[0].titulo = ""; }, ruta: "capas[0].puntos[0].titulo" },
  { nombre: "point title of 121 characters", cambia: (d) => { d.capas[0].puntos[0].titulo = largo(121); }, ruta: "capas[0].puntos[0].titulo" },
  { nombre: "empty point text", cambia: (d) => { d.capas[0].puntos[0].texto = ""; }, ruta: "capas[0].puntos[0].texto" },
  { nombre: "point text of 8001 characters", cambia: (d) => { d.capas[0].puntos[0].texto = largo(8001); }, ruta: "capas[0].puntos[0].texto" },
  { nombre: "mandatory as text", cambia: (d) => { d.capas[0].puntos[0].obligatorio = "si"; }, ruta: "capas[0].puntos[0].obligatorio" },
  { nombre: "no mandatory flag", cambia: (d) => { delete d.capas[0].puntos[0].obligatorio; }, ruta: "capas[0].puntos[0].obligatorio" },
  { nombre: "unknown point kind", cambia: (d) => { d.capas[0].puntos[0].tipo = "otro"; }, ruta: "capas[0].puntos[0].tipo" },
  { nombre: "a mandatory data permission", cambia: (d) => { d.capas[0].puntos[1].obligatorio = true; }, ruta: "capas[0].puntos[1].obligatorio" },
  { nombre: "a point of the second layer is bad", cambia: (d) => { d.capas[1].puntos[0].id = "A b"; }, ruta: "capas[1].puntos[0].id" },
  { nombre: "a point id used twice in a layer", cambia: (d) => { d.capas[0].puntos[1].id = "uso"; }, soloMotor: "unique ids within a layer are a cross-item rule" },
];

for (const [formato, casos] of Object.entries(CASOS)) {
  test(`${formato}: the example passes both, and ${casos.length} broken ones are refused by both, at the same path`, () => {
    const base = BASES[formato];
    assert.ok(motor[formato](base).ok, `the base example of ${formato} must pass the engine: ${motor[formato](base).paths.join(", ")}`);
    assert.ok(conEsquema(formato, base).ok, `the base example of ${formato} must pass its schema: ${conEsquema(formato, base).paths.join(", ")}`);
    const nombres = new Set<string>(), fallos: string[] = [];
    for (const c of casos) {
      assert.ok(!nombres.has(c.nombre), `case «${c.nombre}» is listed twice`);
      nombres.add(c.nombre);
      const d = structuredClone(base);
      c.cambia(d);
      const m = motor[formato](d);
      if (m.ok) { fallos.push(`«${c.nombre}»: the engine accepted it, so the case is not broken`); continue; }
      if (c.soloMotor) continue; // a known gap, said in the case: the schema cannot express it
      const s = conEsquema(formato, d);
      if (s.ok) { fallos.push(`«${c.nombre}»: the engine rejects it (${m.paths.join(", ")}) but the schema accepts it`); continue; }
      if (c.ruta === undefined) continue; // the engine says only yes or no
      if (!m.paths.includes(c.ruta)) { fallos.push(`«${c.nombre}»: the case expects the engine to blame «${c.ruta}», it blames: ${m.paths.join(" | ")}`); continue; }
      const rel = c.rel ?? "igual", ruta = c.ruta;
      const dentro = (hijo: string, padre: string) => hijo === padre || padre === "" || hijo.startsWith(`${padre}.`) || hijo.startsWith(`${padre}[`);
      const cuadra = s.paths.some((p) => (rel === "igual" ? p === ruta : rel === "esquema-dentro" ? dentro(p, ruta) : dentro(ruta, p)));
      if (!cuadra) fallos.push(`«${c.nombre}»: the engine blames «${ruta}» but the schema (${rel}) blames: ${s.paths.join(" | ")}`);
    }
    assert.deepEqual(fallos, [], `${formato}: the schema and the engine disagree`);
  });
}

test("a field the engine does not know is kept by ficha@1, agente@1, entorno@1, confianza@1 and condiciones@1 (and refused by the others)", () => {
  for (const f of ["ficha@1", "agente@1", "entorno@1", "confianza@1", "condiciones@1"]) { const d = structuredClone(BASES[f]); d.futuro_campo = { a: 1 }; assert.ok(motor[f](d).ok && conEsquema(f, d).ok, f); }
  for (const f of ["habitante@1", "mision@1", "pnj@1", "cosa@1", "secuencia@1", "naturaleza@1", "espacio-base@1"]) { const d = structuredClone(BASES[f]); d.futuro_campo = 1; assert.ok(!motor[f](d).ok && !conEsquema(f, d).ok, f); }
});

test("habitante@1 `verbos` (P4b): a file that narrows its verbs is valid for the engine and for the public schema", () => {
  for (const verbos of [[], ["gesto", "ir_a"], ["gesto", "usar", "colocar"]]) {
    const d = structuredClone(BASES["habitante@1"]); d.escalon = 4; d.verbos = verbos;
    d.cerebro = d.cerebro ?? { persona: "A neighbour who answers with a model." };
    assert.ok(motor["habitante@1"](d).ok, `engine, verbos ${JSON.stringify(verbos)}`);
    assert.ok(conEsquema("habitante@1", d).ok, `schema, verbos ${JSON.stringify(verbos)}`);
  }
});

test("a file that is not an object at all is refused by the engine and by the schema of every format of entorno/ and of the two small ones", () => {
  for (const f of ["entorno@1", "naturaleza@1", "espacio-base@1", "confianza@1", "condiciones@1"]) {
    for (const raiz of ["texto", 3, null, ...(f === "confianza@1" ? [] : [[]])]) { // a bare list is a valid confianza@1 for the engine
      assert.ok(!motor[f](raiz).ok, `${f}: the engine accepts ${JSON.stringify(raiz)}`);
      assert.ok(!conEsquema(f, raiz).ok, `${f}: the schema accepts ${JSON.stringify(raiz)}`);
    }
  }
});

// Where the schema is STRICTER than the engine, on purpose: the engine reads the file, but the thing is always a mistake of the author.
// Each row says why; the engine's acceptance is asserted too, so the row goes stale if the engine ever starts to refuse it.
test("where the schema is stricter than the engine it says so here: the engine reads it, the schema refuses it, on purpose", () => {
  const casos: { formato: string; nombre: string; cambia: (d: any) => void; porque: string }[] = [
    ...["cielo", "luz", "hora", "sol", "niebla", "viento", "suelo", "tono", "mapa"].map((k) => ({ formato: "entorno@1", nombre: `${k} as text`, cambia: (d: any) => { d[k] = "x"; }, porque: "a block that is not an object is silently ignored by the engine: the author's values would be lost" })),
    { formato: "confianza@1", nombre: "an issuer as a bare text", cambia: (d) => { d.emisores = [pareja.publica]; }, porque: "the engine also reads bare key texts; the schema asks for the canonical object" },
    { formato: "confianza@1", nombre: "a name that is a number", cambia: (d) => { d.emisores[0].nombre = 7; }, porque: "the engine reads a wrong-typed name as empty" },
  ];
  for (const k of casos) {
    const d = structuredClone(BASES[k.formato]);
    k.cambia(d);
    assert.ok(motor[k.formato](d).ok, `${k.formato} «${k.nombre}»: the engine now refuses it, so it is no longer a «stricter» row`);
    assert.ok(!conEsquema(k.formato, d).ok, `${k.formato} «${k.nombre}»: the schema accepts it (${k.porque})`);
  }
  // a bare list of key texts is a valid confianza@1 for the engine, and the schema asks for the object
  assert.ok(motor["confianza@1"]([pareja.publica]).ok);
  assert.ok(!conEsquema("confianza@1", [pareja.publica]).ok);
});

test("evento@1: every line the book writes validates against its schema, one of each fact type", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "esquemas-libro-"));
  const libro = crearLibro(dir, () => FECHA);
  const datos: Record<string, Record<string, unknown>> = {
    "aventura.empezada": { aventura: "a", zona: "z", participantes: 2 }, "aventura.terminada": { aventura: "a", resultado: "ok", duracion_s: 90, participantes: 2 },
    "aventura.abandonada": { aventura: "a", paso: "p", duracion_s: 5, participantes: 1 }, "aventura.paso": { aventura: "a", paso: "p", zona: "z" },
    "combate.inicio": { zona: "z", especie: "lobo", participantes: 3 }, "combate.fin": { zona: "z", especie: "lobo", resultado: "gana", duracion_s: 30, participantes: 3 },
    "criatura.abatida": { zona: "z", especie: "lobo", arma: "arco" }, "persona.cae": { zona: "z", participantes: 1 },
  };
  assert.deepEqual(Object.keys(datos).sort(), Object.keys(TIPOS_EVENTO).sort(), "this test must cover every fact type the engine knows");
  for (const [tipo, d] of Object.entries(datos)) assert.ok(libro.registrar(tipo, d), tipo);
  const fichero = readdirSync(dir).find((n) => n.startsWith("eventos-"))!;
  const lineas = readFileSync(join(dir, fichero), "utf8").trim().split("\n");
  assert.equal(lineas.length, Object.keys(datos).length);
  for (const l of lineas) { const r = conEsquema("evento@1", JSON.parse(l)); assert.ok(r.ok, `${l} → ${r.paths.join(", ")}`); }
});

// ---------- (d) the lists the schemas copy are the engine's own ----------
const prop = (formato: string, ...ruta: string[]): S => ruta.reduce((x: S, k) => x?.[k], esquemas.get(formato));
const paso = (tipo: string): S => prop("mision@1", "$defs", "paso", "allOf").find((x: S) => x.if.properties.tipo.const === tipo).then;
const ordenado = (xs: readonly unknown[]) => [...xs].map(String).sort();

test("the closed lists a schema copies are the engine's own (a new value there fails here until the schema follows)", () => {
  assert.deepEqual(prop("mision@1", "$defs", "paso", "properties", "tipo", "enum"), [...TIPOS_PASO]);
  assert.deepEqual(paso("hace").properties.accion.enum, [...ACCIONES_HACE]);
  assert.deepEqual(ordenado(paso("hace").properties.modelo.enum), ordenado(biblioteca.modelos.map((m) => m.id)));
  assert.deepEqual(prop("mision@1", "$defs", "recompensa", "allOf", "1", "then", "properties", "color", "enum"), [...COLORES_SEMILLA]);
  assert.deepEqual(prop("pnj@1", "properties", "voz", "enum"), [...VOCES_PNJ]);
  assert.deepEqual(prop("pnj@1", "$defs", "condicion", "properties", "estado", "enum"), [...ESTADOS]);
  assert.deepEqual(prop("cosa@1", "$defs", "condicion", "properties", "estado", "enum"), [...ESTADOS]);
  assert.deepEqual(prop("pnj@1", "$defs", "accion", "properties", "tipo", "enum"), [...ACCIONES, "despedir"].filter((x, i, a) => a.indexOf(x) === i));
  assert.deepEqual(prop("secuencia@1", "$defs", "pista", "properties", "tipo", "enum"), [...TIPOS_PISTA]);
  assert.deepEqual(prop("secuencia@1", "$defs", "pista", "allOf", "3", "then", "properties", "sonido", "enum"), [...SOUNDS]);
  assert.equal(prop("secuencia@1", "properties", "duracion", "maximum"), LIM_SECUENCIA.duracion);
  assert.equal(prop("secuencia@1", "properties", "pistas", "maxItems"), LIM_SECUENCIA.pistas);
  assert.deepEqual(prop("habitante@1", "properties", "escalon", "enum"), [...ESCALONES]);
  assert.deepEqual(prop("habitante@1", "properties", "saludo", "properties", "gesto", "enum"), [...GESTOS]);
  assert.deepEqual(prop("habitante@1", "properties", "verbos", "items", "enum"), [...NOMBRES_VERBOS]);
  assert.ok(prop("habitante@1", "properties", "cerebro", "properties", "saber", "pattern").startsWith(`^${SABER_CARPETA}/`));
  assert.deepEqual(prop("ficha@1", "properties", "avatar", "enum"), [...AVATARES_CASA]);
  assert.equal(prop("ficha@1", "properties", "aforo", "maximum"), AFORO_MAX);
  assert.deepEqual(Object.keys(prop("ficha@1", "properties", "audio", "properties", "avisos", "properties")), [...AVISOS_MISION]);
  assert.deepEqual(Object.keys(prop("ficha@1", "properties", "tema", "properties")).filter((k) => (TEMA_COLORES as readonly string[]).includes(k)), [...TEMA_COLORES]);
  assert.deepEqual(prop("ficha@1", "properties", "tema", "properties", "titulos", "enum"), [...TEMA_LETRAS]);
  assert.deepEqual(prop("ficha@1", "properties", "tema", "properties", "forma", "enum"), [...TEMA_FORMAS]);
  assert.deepEqual(prop("ficha@1", "properties", "interfaz", "properties", "ocultar", "items", "enum"), [...INTERFAZ_OCULTABLES]);
  assert.deepEqual(prop("agente@1", "properties", "presencia", "enum"), [...PRESENCIAS]);
  assert.deepEqual(prop("evento@1", "properties", "tipo", "enum"), Object.keys(TIPOS_EVENTO));
  const porTipo = new Map<string, string[]>(prop("evento@1", "allOf").map((x: S) => [x.if.properties.tipo.const, x.then.properties.datos.propertyNames.enum]));
  for (const [tipo, claves] of Object.entries(TIPOS_EVENTO)) assert.deepEqual(porTipo.get(tipo), [...claves], tipo);
});

test("the ranges, lists and format tags that entorno@1, naturaleza@1, espacio-base@1 and condiciones@1 copy are the engine's own", () => {
  // entorno@1: every field the engine knows (RUTAS gives its place in the file; CAMPOS its kind and range) is in the schema with the same range
  for (const [campo, ruta, color] of RUTAS) {
    const f = CAMPOS[campo] as any, nodo: S = ruta.split(".").reduce((x: S, k) => x?.properties?.[k], esquemas.get("entorno@1"));
    assert.ok(nodo, `entorno@1 has no «${ruta}» (the engine's field ${campo})`);
    const s = nodo.$ref ? resolver(esquemas.get("entorno@1"), nodo.$ref) : nodo;
    if (color) assert.equal(s.pattern, "^#[0-9a-fA-F]{6}$", `${ruta}: colour`);
    else if (f.kind === "bool") assert.equal(s.type, "boolean", ruta);
    else if (f.kind === "enum") assert.deepEqual(s.enum, [...f.values], ruta);
    else if (f.kind === "text") { assert.equal(s["x-maxBytes"], f.maxBytes, ruta); assert.equal(s.maxLength, f.maxBytes, ruta); }
    else { assert.equal(s.minimum, f.min, `${ruta}: minimum`); assert.equal(s.maximum, f.max, `${ruta}: maximum`); }
  }
  const E = (...r: string[]) => prop("entorno@1", "properties", ...r);
  assert.equal(E("schema").const, ESQUEMA_ENTORNO);
  assert.deepEqual(E("preset").enum, [...PRESETS, "propio"]);
  assert.deepEqual(E("cielo", "properties", "tipo").enum, [...CIELOS]);
  assert.deepEqual(E("suelo", "properties", "tipo").enum, [...SUELOS]);
  assert.deepEqual(E("suelo", "properties", "forma").enum, [...SUELO_FORMAS]);
  assert.deepEqual(E("tono", "properties", "curva").enum, [...TONOS]);
  assert.deepEqual(E("vuelo").enum, [...VUELOS]);
  assert.deepEqual(E("tema").enum, [...TEMAS]);
  assert.deepEqual(E("camara", "properties", "inicio").enum, [...CAMARA_INICIOS]);
  assert.equal(E("camara", "properties", "distanciaMax").minimum, CAMARA_MAX_MIN); assert.equal(E("camara", "properties", "distanciaMax").maximum, CAMARA_MAX_MAX);
  assert.equal(E("caminos").maxItems, CAMINOS_MAX);
  assert.deepEqual([E("suelo").then.properties.radio.minimum, E("suelo").then.properties.radio.maximum], [DISCO_RADIO_MIN, DISCO_RADIO_MAX]);
  for (const [k, min, max] of [["andar", MOV_ANDAR_MIN, MOV_ANDAR_MAX], ["correr", MOV_CORRER_MIN, MOV_CORRER_MAX], ["fov", MOV_FOV_MIN, MOV_FOV_MAX]] as const) { assert.equal(E("movimiento", "properties", k).minimum, min, k); assert.equal(E("movimiento", "properties", k).maximum, max, k); }
  const A = (k: string) => E("aparicion", "properties", k);
  assert.deepEqual([A("x").minimum, A("x").maximum, A("z").minimum, A("z").maximum], [-APARICION_XZ_MAX, APARICION_XZ_MAX, -APARICION_XZ_MAX, APARICION_XZ_MAX]);
  assert.deepEqual([A("radio").minimum, A("radio").maximum, A("giro").minimum, A("giro").maximum], [APARICION_RADIO_MIN, APARICION_RADIO_MAX, -APARICION_GIRO_MAX, APARICION_GIRO_MAX]);
  assert.deepEqual([E("sueloMinimo").minimum, E("sueloMinimo").maximum, E("vuelta", "properties", "y").minimum, E("vuelta", "properties", "y").maximum], [SUELO_MIN, SUELO_MAX, SUELO_MIN, SUELO_MAX]);
  assert.equal(E("caminos", "items", "properties", "desde").$ref, "#/$defs/punto");
  assert.equal(prop("entorno@1", "$defs", "punto", "items", "maximum"), APARICION_XZ_MAX);
  // naturaleza@1 and espacio-base@1
  assert.equal(prop("naturaleza@1", "properties", "schema", "const"), ESQUEMA_NATURALEZA);
  assert.deepEqual(prop("naturaleza@1", "properties", "paleta", "enum"), [...PALETAS]); assert.deepEqual(prop("naturaleza@1", "properties", "estacion", "enum"), [...PALETAS]);
  assert.equal(prop("espacio-base@1", "properties", "schema", "const"), ESQUEMA_ESPACIO_BASE);
  assert.equal(prop("espacio-base@1", "properties", "agentes", "maximum"), AGENTES_MAX);
  // condiciones@1
  assert.equal(prop("condiciones@1", "properties", "formato", "const"), CONDICIONES);
  assert.deepEqual(prop("condiciones@1", "$defs", "capa", "properties", "capa", "enum"), [...CAPAS]);
  assert.deepEqual(prop("condiciones@1", "properties", "capas", "prefixItems").map((x: S) => x.properties.capa.const), [...CAPAS]);
  assert.equal(prop("condiciones@1", "properties", "capas", "maxItems"), CAPAS.length);
  assert.deepEqual(prop("condiciones@1", "$defs", "punto", "properties", "tipo", "enum"), [...TIPOS_PUNTO]);
  assert.equal(prop("condiciones@1", "$defs", "capa", "properties", "versionWeb", "maxLength"), VERSION_WEB_MAX);
});

// ---------- (c) every format the engine names has a schema, or says why not yet ----------
/** World files an author may write by hand that still have no public schema. A row leaves this list when its schema lands. */
const AUN_NO: Record<string, string> = {
  "marco@1": "the frame of an interface piece: only designed so far (docs/BACKLOG.md U3; packages/client/src/densidad.ts names it) — no reader or validator exists, so there is nothing to keep a schema honest against; its schema lands with its validator, never before",
  "particulas@1": "aventura/particulas/*.json: the particle emitters (the checker is in packages/schema/src/particulas.ts)",
};
/** Formats the engine reads or writes that nobody authors by hand (generated, sent over the wire, or a copy of another service's answer). */
const NO_SE_ESCRIBE: Record<string, string> = {
  "trazo@1": "a brush stroke the page paints and uploads",
  "condiciones-estado@1": "a message of the server's door",
  "condiciones-comunidad@1": "a copy of another service's answer",
  "community-terms-public@1": "another service's answer",
  "informe-importacion-hyp@1": "a report the importer writes",
  "informe-importacion-hyperfy@1": "a report the importer writes",
  "numinia-recibo@1": "a receipt the page prints",
  "habitantes-turnos@1": "the counter of model turns an AI neighbour has used today, written by the inhabitants' service on disk (tope-diario.ts)",
  "enjambre-ia@1": "the JSON report of the swarm recipe (tools/enjambre-ia.ts), printed for a person or an agent to read",
};
function* fuentes(dir: string): Generator<string> {
  for (const n of readdirSync(dir).sort()) {
    if (n === "node_modules" || n === ".git" || n === "dist") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* fuentes(p);
    else if (/\.(ts|mjs)$/.test(n)) yield p;
  }
}

test("every format the engine's source names has a public schema, or is listed here as not yet / not written by hand", () => {
  const nombrados = new Set<string>();
  for (const d of ["packages", "features", "apps", "tools"]) for (const p of fuentes(join(RAIZ, d))) {
    for (const m of readFileSync(p, "utf8").matchAll(/["'`]([a-z][a-z0-9-]*@\d+)["'`]/g)) nombrados.add(m[1]);
  }
  for (const f of ["habitante@1", "ficha@1", "agente@1", "mision@1", "pnj@1", "cosa@1", "secuencia@1", "objeto@1", "evento@1"]) assert.ok(nombrados.has(f), `${f} is no longer named in the source: the test's list of formats is stale`);
  const sinFormato = [...nombrados].filter((f) => !esquemas.has(f) && !(f in AUN_NO) && !(f in NO_SE_ESCRIBE)).sort();
  assert.deepEqual(sinFormato, [], `the engine names a format with no schema and no entry in AUN_NO / NO_SE_ESCRIBE: ${sinFormato.join(", ")}`);
  for (const f of [...Object.keys(AUN_NO), ...Object.keys(NO_SE_ESCRIBE)]) {
    assert.ok(!esquemas.has(f), `${f} now has a schema: take it off the «not yet» lists`);
    assert.ok(nombrados.has(f), `${f} is listed as not yet but the source no longer names it: take it off`);
  }
});

test("each schema file is well formed: draft 2020-12, a stable $id, a title, its own format as the `formato` constant, and nothing required that it does not describe", () => {
  assert.ok(esquemas.size >= 9);
  const ids = new Set<string>();
  for (const [formato, s] of esquemas) {
    assert.equal(s.$schema, "https://json-schema.org/draft/2020-12/schema", formato);
    assert.equal(s.$id, `urn:numinia:schema:${formato}`, formato);
    assert.ok(!ids.has(s.$id), `${s.$id} is used twice`); ids.add(s.$id);
    assert.ok(typeof s.title === "string" && s.title.startsWith(formato), `${formato}: the title starts with the format`);
    assert.ok(typeof s.description === "string" && s.description.length > 40, `${formato}: needs a description`);
    // the format tag: `formato` (most), `v` (evento), or `schema: "numinia-engine/<format>"` (the three files of entorno/)
    const marca = formato === "evento@1" ? s.properties.v : s.properties.formato ?? s.properties.schema;
    assert.equal(marca.const, s.properties.schema ? `numinia-engine/${formato}` : formato, `${formato}: the format constant`);
    for (const k of s.required ?? []) assert.ok(k in s.properties, `${formato}: required «${k}» is not in properties`);
    // every property says what it is for, or is self-explanatory by being one of the format tags
    const sinTexto = Object.entries<S>(s.properties).filter(([k, p]) => !p.description && !["formato", "v", "id", "tipo", "notas"].includes(k) && !(p.$ref && esquemas.get(formato)?.$defs?.[p.$ref.split("/").pop()!]?.description)).map(([k]) => k);
    assert.ok(sinTexto.length <= 8, `${formato}: most properties should carry a description (without: ${sinTexto.join(", ")})`);
    revisar(s, s, {}, "", []); // the checker must understand every keyword of the file (it throws on one it does not)
    const recorre = (x: S, vistos = new Set<S>()): void => { if (!x || typeof x !== "object" || vistos.has(x)) return; vistos.add(x); for (const [k, v] of Object.entries(x)) { if (k === "properties" || k === "$defs") { for (const sub of Object.values(v as object)) recorre(sub, vistos); } else if (!ANOTACIONES.has(k) || k === "$defs") recorre(v, vistos); } if (x.pattern) new RegExp(x.pattern, "u"); };
    recorre(s);
  }
});
