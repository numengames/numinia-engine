// importar-hyperfy (H11, parity with Hyperfy2: docs/HYPERFY2-PARIDAD.md, docs/BACKLOG.md H11): reads a Hyperfy
// world (its `db.sqlite` — tables `config`, `blueprints`, `entities` — plus its `assets/` folder of files named
// by their sha256) and writes a Numinia engine world folder: things placed in the world (H1, `datos/objetos.json`,
// the exact snapshot `FileStorage` reads at boot) and the world's settings (H7, `aventura/ficha.json`), with every
// asset copied into `datos/activos/<sha256>.<ext>` (the only place the engine looks for an uploaded model, H9).
// Only the `db.sqlite` + `assets/` → world folder half of H11 (the other half, a single `.hyp` → app folder, waits
// on M19's app format and is not touched here). Pure and offline: no server, no network, no asset upload API.
// Layers (tools/layers.json): packages/ never imports features/, so this module writes the `objetos` state
// entries by hand, with the same field defaults as `features/objetos/server.ts`'s `colocar` handler (OBJETOS_VERSION
// below must match `objetos.version` there; test/importar-hyperfy.test.ts boots the real feature over this
// module's output and would fail if the two ever drift apart).
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { carpetaMundo } from "./mundo-carpeta.ts";
import { FICHA, type Ficha, validarFicha } from "./aventura.ts";
import { TOPES_MB } from "../../net/src/ficheros.ts";
import { infoVrm, licenciaDeVrm } from "./vrm.ts";

/** Must match `objetos.version` in `features/objetos/feature.ts` (checked at runtime by the round-trip test). */
export const OBJETOS_VERSION = 8;

/** A Hyperfy `assets://<sha256>.<ext>` reference, or null when the string is not one. */
const ASSET_RE = /^asset:\/\/([0-9a-f]{64})\.([a-z0-9]+)$/i;
export function leerAsset(url: unknown): { sha256: string; ext: string } | null {
  const m = ASSET_RE.exec(String(url ?? ""));
  return m ? { sha256: m[1].toLowerCase(), ext: m[2].toLowerCase() } : null;
}

/** A Hyperfy blueprint, read from `blueprints.data` (JSON). Only the fields this importer uses. */
export type HyperfyBlueprint = { id: string; name?: string; model?: string; [k: string]: unknown };
/** A Hyperfy entity, read from `entities.data` (JSON). `position`/`scale` as [x,y,z]; `quaternion` as [x,y,z,w]. */
export type HyperfyEntity = { id: string; type?: string; blueprint?: string; position?: number[]; quaternion?: number[]; scale?: number[]; [k: string]: unknown };

/** Everything this importer reads from `db.sqlite`: config (key→value), every blueprint and every entity. */
export type HyperfyMundo = { config: Map<string, string>; blueprints: Map<string, HyperfyBlueprint>; entities: HyperfyEntity[] };

/** Does a table with this name exist? (older/newer Hyperfy dumps may be missing one; we read what is there.) */
function tablaExiste(db: DatabaseSync, nombre: string): boolean {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(nombre);
}

/** Opens a Hyperfy `db.sqlite` read-only and pulls `config`, `blueprints`, `entities` as plain data. Never writes to it. */
export function leerMundoHyperfy(dbPath: string): HyperfyMundo {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const config = new Map<string, string>();
    if (tablaExiste(db, "config")) for (const r of db.prepare("SELECT key, value FROM config").all() as { key: string; value: string }[]) config.set(r.key, r.value);
    const blueprints = new Map<string, HyperfyBlueprint>();
    if (tablaExiste(db, "blueprints")) {
      for (const r of db.prepare("SELECT id, data FROM blueprints").all() as { id: string; data: string }[]) {
        try { blueprints.set(r.id, { id: r.id, ...JSON.parse(r.data) }); } catch { /* a broken row is skipped; counted by the caller via blueprints.size */ }
      }
    }
    const entities: HyperfyEntity[] = [];
    if (tablaExiste(db, "entities")) {
      for (const r of db.prepare("SELECT id, data FROM entities").all() as { id: string; data: string }[]) {
        try { entities.push({ id: r.id, ...JSON.parse(r.data) }); } catch { /* skipped; counted by the caller */ }
      }
    }
    return { config, blueprints, entities };
  } finally { db.close(); }
}

/** Quaternion [x,y,z,w] → degrees `{rx,ry,rz}` in the engine's own order (yaw `ry`, then pitch `rx`, then roll `rz`;
 * three.js Euler order "YXZ"). Hyperfy's transforms are plain three.js quaternions, so this is the same maths
 * three.js itself uses to decompose one, written out so this module needs no dependency on three.js. */
export function quaternionAEuler(q: number[] | undefined): { rx: number; ry: number; rz: number } {
  const [x, y, z, w] = q && q.length === 4 ? q : [0, 0, 0, 1];
  // Rotation matrix elements this decomposition needs (standard quaternion → matrix, then YXZ Euler extraction).
  const m13 = 2 * (x * z + y * w), m23 = 2 * (y * z - x * w), m33 = 1 - 2 * (x * x + y * y);
  const m31 = 2 * (x * z - y * w), m11 = 1 - 2 * (y * y + z * z);
  const m21 = 2 * (x * y + z * w), m22 = 1 - 2 * (x * x + z * z);
  const rad2deg = 180 / Math.PI;
  // A pitch of exactly ±90° puts `m23` at ±1, and rounding in the quaternion can push it a hair past: asin of that is NaN
  // (JSON writes it as `null` and the object falls out of the schema). Clamp to [-1, 1] first, as three.js does.
  const rx = Math.asin(-Math.max(-1, Math.min(1, m23)));
  let ry: number, rz: number;
  if (Math.abs(m23) < 0.9999999) {
    ry = Math.atan2(m13, m33);
    rz = Math.atan2(m21, m22);
  } else { // gimbal lock (pitch ±90°): yaw and roll turn about the same axis, so the roll is folded into the yaw
    ry = Math.atan2(-m31, m11);
    rz = 0;
  }
  return { rx: Number((rx * rad2deg).toFixed(2)), ry: Number((ry * rad2deg).toFixed(2)), rz: Number((rz * rad2deg).toFixed(2)) };
}

/** The world's settings as one flat map: the keys inside the JSON of `config.settings` win over loose `config.<key>` rows.
 * An `image` given as `{ url: "asset://…" }` (the shape the settings JSON uses for files) is read as its url. A broken JSON
 * is ignored (the loose rows still apply). */
export function ajustesDeConfig(config: Map<string, string>): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [k, v] of config) out.set(k, v);
  const crudo = config.get("settings");
  if (crudo) {
    try {
      const j = JSON.parse(crudo) as unknown;
      if (typeof j === "object" && j !== null && !Array.isArray(j)) {
        for (const [k, v] of Object.entries(j as Record<string, unknown>)) {
          if (v === null || v === undefined || v === "") continue;
          const url = typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>).url : undefined;
          out.set(k, typeof url === "string" ? url : v);
        }
      }
    } catch { /* not JSON: the loose rows still apply */ }
  }
  return out;
}

/** Where people appear, as the engine's `entorno.json` `aparicion` (features/entorno/esquema.ts, checked by the same file's
 * reader in the tests; packages/ cannot import it): the world's `spawn` row (`{ position: [x,y,z], quaternion: [x,y,z,w] }`)
 * gives the centre (x, z) and the heading `giro` (degrees; 0 faces +z, and a plain transform faces −z, hence the 180).
 * The engine puts people on the ground of that square, so the height `y` of the source spawn has no place to go:
 * it is returned as `yPerdida` and the report says so. */
export type AparicionImportada = { x: number; z: number; radio: number; giro: number; yPerdida: number | null };
export const IMPORTAR_APARICION_RADIO = 1, IMPORTAR_APARICION_XZ_MAX = 1960;
export function aparicionDeSpawn(crudo: string | undefined): AparicionImportada | null {
  if (!crudo) return null;
  let j: unknown;
  try { j = JSON.parse(crudo); } catch { return null; }
  if (typeof j !== "object" || j === null) return null;
  const { position, quaternion } = j as { position?: unknown; quaternion?: unknown };
  if (!Array.isArray(position) || position.length !== 3 || !position.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const q = Array.isArray(quaternion) && quaternion.length === 4 && quaternion.every((n) => typeof n === "number" && Number.isFinite(n)) ? (quaternion as number[]) : undefined;
  const acotar = (n: number) => Math.max(-IMPORTAR_APARICION_XZ_MAX, Math.min(IMPORTAR_APARICION_XZ_MAX, Number(n.toFixed(2))));
  let giro = Number((180 + quaternionAEuler(q).ry).toFixed(2));
  if (giro > 180) giro -= 360;
  if (giro < -180) giro += 360;
  return { x: acotar(position[0]), z: acotar(position[2]), radio: IMPORTAR_APARICION_RADIO, giro, yPerdida: Math.abs(position[1]) > 0.005 ? Number(position[1].toFixed(2)) : null };
}

/** Why a VRM must not travel with a world, or (no reason) the CC licence it carries and the credit it asks for. Reads what the
 * file says about itself (vrm.ts), never what the source world claims: CC0 or CC BY, commercial use, and (VRM 1.0) redistribution
 * allowed. «Redistribution_Prohibited», «Other», no licence at all, or a file that is not a VRM → it is not copied. */
function motivoVrmNoViaja(bytes: Uint8Array): { ok: false; motivo: string } | { ok: true; licencia: "CC0" | "CC-BY"; autor: string; titulo: string } {
  const v = infoVrm(bytes);
  if (!v.ok) return { ok: false, motivo: `no se lee como VRM (${v.issues[0].message}), así que no se sabe su licencia` };
  const l = licenciaDeVrm(v.value);
  const dice = v.value.licencia.nombre || v.value.licencia.url || "ninguna";
  if (!l) return { ok: false, motivo: `la licencia que dice el propio VRM («${dice}») no es CC0 ni CC BY` };
  if (!v.value.licencia.comercial) return { ok: false, motivo: `el propio VRM no permite el uso comercial («${dice}»)` };
  if (v.value.version === "1" && v.value.licencia.redistribuir !== true) return { ok: false, motivo: "el propio VRM no permite redistribuirlo (allowRedistribution)" };
  return { ok: true, licencia: l, autor: v.value.licencia.autor, titulo: v.value.licencia.titulo };
}

/** One imported thing, in H1's own field shape (features/objetos: modelo = sha256, degrees, metres); validated
 * against the real `objetos` schema before being written, so a bad row never reaches the world folder quietly. */
export type ObjetoImportado = { id: string; value: Record<string, unknown> };

export type InformeImportacion = {
  formato: "informe-importacion-hyperfy@1";
  origen: { db: string; assets: string };
  blueprints: { leidos: number; rotos: number };
  entidades: { leidas: number };
  objetos: { importados: number; omitidos: { id: string; razon: string }[] };
  activos: { copiados: { sha256: string; ext: string; bytes: number }[]; faltan: { sha256: string; ext: string }[] };
  ajustes: { ficha: boolean; detalle?: string };
  /** Where people appear (`entorno/entorno.json` `aparicion`); `importada: false` = the source world has no usable spawn. `yPerdida`: the source height, which the engine cannot hold (people appear on the ground). */
  /** Things a person must look at before the world is shared: a model over the upload cap (copied, but the zip will refuse it), a VRM whose own licence does not let it travel (NOT copied). */
  avisos?: { tipo: "tamano" | "licencia"; archivo: string; detalle: string }[];
  /** Credit lines a world must show for the VRMs it carries under CC BY (the file's own author and title). */
  creditos?: { archivo: string; licencia: "CC0" | "CC-BY"; autor: string; titulo: string }[];
  aparicion?: { importada: boolean; x?: number; z?: number; giro?: number; yPerdida?: number | null };
};

export type OpcionesImportar = { dbPath: string; assetsDir: string; destino: string };

/** The whole import: `db.sqlite` + `assets/` → a world folder (H1 `datos/objetos.json`, H7 `aventura/ficha.json`,
 * assets copied by hash into `datos/activos/`). Idempotent (re-running overwrites the same two files). Returns the
 * Spanish "informe de lo traído" (counts), also written to `<destino>/informe-importacion.json`. */
export function importarMundoHyperfy(opts: OpcionesImportar): InformeImportacion {
  const mundo = leerMundoHyperfy(opts.dbPath);
  const carpeta = carpetaMundo(opts.destino);
  mkdirSync(carpeta.datos, { recursive: true });
  mkdirSync(carpeta.activos, { recursive: true });
  mkdirSync(carpeta.aventura, { recursive: true });

  const omitidos: { id: string; razon: string }[] = [];
  const copiados: { sha256: string; ext: string; bytes: number }[] = [];
  const faltan: { sha256: string; ext: string }[] = [];
  const yaCopiado = new Set<string>();
  const rechazados = new Set<string>();
  const avisos: NonNullable<InformeImportacion["avisos"]> = [];
  const creditos: NonNullable<InformeImportacion["creditos"]> = [];
  const state: [string, { value: Record<string, unknown> }][] = [];

  const copiarActivo = (sha256: string, ext: string): boolean => {
    const clave = `${sha256}.${ext}`;
    if (rechazados.has(clave)) return false; // already said why, once
    if (yaCopiado.has(clave)) return true;
    const destinoFichero = join(carpeta.activos, clave);
    if (existsSync(destinoFichero)) { yaCopiado.add(clave); return true; }
    const origenFichero = join(opts.assetsDir, clave);
    if (!existsSync(origenFichero)) { faltan.push({ sha256, ext }); return false; }
    const bytes = readFileSync(origenFichero);
    const real = createHash("sha256").update(bytes).digest("hex");
    if (real !== sha256) { omitidos.push({ id: clave, razon: `el fichero no tiene el sha256 que dice su nombre (es ${real})` }); return false; }
    if (ext === "vrm") { // a VRM says its own licence: only CC0 / CC BY (with its credit) that may be redistributed travels
      const v = motivoVrmNoViaja(bytes);
      if (!v.ok) { avisos.push({ tipo: "licencia", archivo: clave, detalle: `${v.motivo}; no se copia` }); omitidos.push({ id: clave, razon: v.motivo }); rechazados.add(clave); return false; }
      creditos.push({ archivo: clave, licencia: v.licencia, autor: v.autor, titulo: v.titulo });
    }
    const tope = (TOPES_MB as Record<string, number | undefined>)[ext];
    if ((ext === "glb" || ext === "vrm") && tope !== undefined && bytes.length > tope * 1024 * 1024) avisos.push({ tipo: "tamano", archivo: clave, detalle: `${(bytes.length / 1048576).toFixed(1)} MB: pasa del tope de ${tope} MB para .${ext} (limits.json upload_max_${ext}); se copia, pero el mundo no se podrá subir ni mover como zip hasta aligerarlo` });
    copyFileSync(origenFichero, destinoFichero);
    copiados.push({ sha256, ext, bytes: bytes.length });
    yaCopiado.add(clave);
    return true;
  };

  for (const e of mundo.entities) {
    const bp = e.blueprint ? mundo.blueprints.get(e.blueprint) : undefined;
    if (!bp) { omitidos.push({ id: e.id, razon: e.blueprint ? `su blueprint «${e.blueprint}» no está en blueprints` : "sin blueprint (no es una app con modelo)" }); continue; }
    const asset = leerAsset(bp.model);
    if (!asset) { omitidos.push({ id: e.id, razon: `el blueprint «${bp.id}» no tiene un model asset://<sha256>.<ext> (${JSON.stringify(bp.model)})` }); continue; }
    if (!copiarActivo(asset.sha256, asset.ext)) { omitidos.push({ id: e.id, razon: `falta o no vale el fichero ${asset.sha256}.${asset.ext}` }); continue; }
    const [x, y, z] = e.position && e.position.length === 3 ? e.position : [0, 0, 0];
    const [sx, sy, sz] = e.scale && e.scale.length === 3 ? e.scale : [1, 1, 1];
    const { rx, ry, rz } = quaternionAEuler(e.quaternion);
    const nombre = String(bp.name ?? "").trim();
    const valor = {
      modelo: asset.sha256, x, y, z, rx, ry, rz, sx, sy, sz, nombre, decorado: nombre.length === 0,
      fijado: false, animar: true, tipo: "modelo", ext: asset.ext, oculto: false, volumen: 1, solido: false, colision: "ninguna",
      bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0, alcance: "burbuja", radio: 8, huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "",
    };
    state.push([e.id, { value: valor }]);
  }

  writeFileSync(join(carpeta.datos, "objetos.json"), JSON.stringify({ schema: "numinia-engine/datos@1", feature: "objetos", version: OBJETOS_VERSION, savedAt: new Date().toISOString(), state, store: [] }));
  writeFileSync(join(carpeta.datos, "objetos.jsonl"), ""); // no pending journal: the snapshot above is already whole

  // The world's settings: the JSON in `config.settings` (what the current format keeps there: title, desc, image,
  // playerLimit…) first, then the loose `config.<clave>` rows an older dump may carry. null/empty values fall through.
  const ajustes = ajustesDeConfig(mundo.config);
  const texto = (...claves: string[]): string => { for (const c of claves) { const v = ajustes.get(c); if (typeof v === "string" && v.trim()) return v.trim(); } return ""; };
  const nombreMundo = texto("title", "name") || "Mundo importado de Hyperfy";
  const descripcion = texto("desc", "description");
  const portadaAsset = leerAsset(texto("image"));
  const portadaLista = portadaAsset && (portadaAsset.ext === "png" || portadaAsset.ext === "jpg" || portadaAsset.ext === "webp") ? copiarActivo(portadaAsset.sha256, portadaAsset.ext) : false;
  let aforoBruto = NaN; // 0 (or nothing) means "no limit set": the world keeps the engine's own ceiling
  for (const c of ["playerLimit", "maxPlayers"]) { const v = ajustes.get(c); const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; if (Number.isFinite(n) && n >= 1) { aforoBruto = n; break; } }
  const aforo = Number.isFinite(aforoBruto) && aforoBruto >= 1 && aforoBruto <= 1000 ? Math.floor(aforoBruto) : undefined;
  const ficha: Ficha = { formato: FICHA, nombre: nombreMundo.slice(0, 60), ...(descripcion ? { descripcion: descripcion.slice(0, 500) } : {}), ...(portadaLista ? { portada: `${portadaAsset!.sha256}.${portadaAsset!.ext}` } : {}), ...(aforo ? { aforo } : {}) };
  const v = validarFicha(ficha);
  let ajustesDetalle: string | undefined;
  if (v.ok) writeFileSync(join(carpeta.aventura, "ficha.json"), JSON.stringify(v.value, null, 1) + "\n");
  else ajustesDetalle = v.issues.map((i) => `${i.path}: ${i.message}`).join("; ");

  // Where people appear: entorno/entorno.json `aparicion` (merged into a file already there; every other key stays as it was).
  const ap = aparicionDeSpawn(mundo.config.get("spawn"));
  let aparicionInforme: InformeImportacion["aparicion"] = { importada: false };
  if (ap) {
    mkdirSync(carpeta.entorno, { recursive: true });
    const ficheroEntorno = join(carpeta.entorno, "entorno.json");
    let previo: Record<string, unknown> = {};
    try { const j = JSON.parse(readFileSync(ficheroEntorno, "utf8")) as unknown; if (typeof j === "object" && j !== null && !Array.isArray(j)) previo = j as Record<string, unknown>; } catch { /* none, or not JSON: written fresh */ }
    writeFileSync(ficheroEntorno, JSON.stringify({ schema: "numinia-engine/entorno@1", ...previo, aparicion: { x: ap.x, z: ap.z, radio: ap.radio, giro: ap.giro } }, null, 1) + "\n");
    aparicionInforme = { importada: true, x: ap.x, z: ap.z, giro: ap.giro, yPerdida: ap.yPerdida };
  }

  const informe: InformeImportacion = {
    formato: "informe-importacion-hyperfy@1",
    origen: { db: opts.dbPath, assets: opts.assetsDir },
    blueprints: { leidos: mundo.blueprints.size, rotos: 0 },
    entidades: { leidas: mundo.entities.length },
    objetos: { importados: state.length, omitidos },
    activos: { copiados, faltan },
    ajustes: { ficha: v.ok, detalle: ajustesDetalle },
    aparicion: aparicionInforme,
    avisos,
    creditos,
  };
  writeFileSync(join(opts.destino, "informe-importacion.json"), JSON.stringify(informe, null, 1) + "\n");
  writeFileSync(join(opts.destino, "informe-importacion.txt"), informeTexto(informe));
  return informe;
}

/** The report, as a short paragraph a person reads (criterio de hecho: "informe de lo traído"). */
export function informeTexto(i: InformeImportacion): string {
  const l: string[] = [];
  l.push(`Importación de un mundo de Hyperfy (${i.origen.db})`);
  l.push(`- Blueprints leídos: ${i.blueprints.leidos}`);
  l.push(`- Entidades leídas: ${i.entidades.leidas}`);
  l.push(`- Objetos importados (H1): ${i.objetos.importados}`);
  if (i.objetos.omitidos.length) l.push(`- Omitidos (${i.objetos.omitidos.length}): ${i.objetos.omitidos.map((o) => `${o.id} (${o.razon})`).join("; ")}`);
  l.push(`- Activos copiados: ${i.activos.copiados.length} (${i.activos.copiados.reduce((a, c) => a + c.bytes, 0)} bytes)`);
  if (i.activos.faltan.length) l.push(`- Activos que faltan en assets/: ${i.activos.faltan.map((a) => `${a.sha256}.${a.ext}`).join(", ")}`);
  l.push(`- Ajustes del mundo (H7, ficha.json): ${i.ajustes.ficha ? "importados" : `no importados (${i.ajustes.detalle})`}`);
  for (const av of i.avisos ?? []) l.push(`- AVISO (${av.tipo}) ${av.archivo}: ${av.detalle}`);
  for (const c of i.creditos ?? []) if (c.licencia === "CC-BY") l.push(`- Crédito obligatorio (CC BY) ${c.archivo}: «${c.titulo || "sin título"}», autor ${c.autor || "sin dato"}: va en el LICENCIAS.md del mundo`);
  const a = i.aparicion;
  if (a?.importada) l.push(`- Aparición (entorno/entorno.json): x ${a.x}, z ${a.z}, giro ${a.giro}°${a.yPerdida === null || a.yPerdida === undefined ? "" : `. La altura de origen (y ${a.yPerdida} m) se perdió: el motor hace aparecer a la gente sobre el suelo, no a una altura dada`}`);
  else if (a) l.push("- Aparición: el mundo de origen no trae un spawn válido; se usa la plaza de la casa.");
  l.push("- No portado por este importador: los scripts de las apps (su API no es la nuestra; M19 llevará el .hyp -> carpeta de app).");
  return l.join("\n") + "\n";
}

/** Lists the `.glb`/other files an assets/ folder has, for a quick sanity count before importing (CLI helper). */
export function contarAssets(dir: string): number {
  try { return readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()).length; } catch { return 0; }
}
