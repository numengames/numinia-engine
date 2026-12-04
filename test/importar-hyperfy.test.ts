// H11 (importar de Hyperfy, db.sqlite+assets -> carpeta del mundo): a minimal fixture db.sqlite (built here with
// node:sqlite, the same module the importer uses) + a tiny fake asset, imported, then re-loaded by the real
// engine (FileStorage + an Instance with the real `objetos` feature, H1) to prove the output actually boots and
// places things where Hyperfy had them — not just that a JSON file was written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { importarMundoHyperfy, quaternionAEuler, leerAsset, aparicionDeSpawn, informeTexto, OBJETOS_VERSION } from "../packages/server/src/importar-hyperfy.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { leerFicha } from "../packages/server/src/aventura.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { objetos } from "../features/objetos/feature.ts";
import { leerAparicion, validarEntorno } from "../features/entorno/esquema.ts";

test("H11: OBJETOS_VERSION (hand-written, no features/ import allowed from packages/) matches the real feature", () => {
  assert.equal(OBJETOS_VERSION, objetos.version, "features/objetos/feature.ts bumped its version: update OBJETOS_VERSION in importar-hyperfy.ts too");
});

/** A minimal Hyperfy world on disk: `db.sqlite` (config, blueprints, entities) + `assets/<sha256>.glb`. */
function mundoHyperfyDePrueba(dir: string) {
  const assetsDir = join(dir, "assets");
  mkdirSync(assetsDir, { recursive: true });
  const glb = Buffer.from("glTF-fake-bytes-para-la-prueba-h11");
  const sha256 = createHash("sha256").update(glb).digest("hex");
  writeFileSync(join(assetsDir, `${sha256}.glb`), glb);

  const dbPath = join(dir, "db.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)");
  db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)");
  db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  const ins = (t: string) => db.prepare(`INSERT INTO ${t} (id, data) VALUES (?, ?)`);
  const insCfg = db.prepare("INSERT INTO config (key, value) VALUES (?, ?)");
  insCfg.run("title", "La Torre de Prueba");
  insCfg.run("desc", "Un mundo de Hyperfy hecho solo para probar el importador H11.");
  insCfg.run("playerLimit", "24");

  ins("blueprints").run("bp-silla", JSON.stringify({ name: "silla", model: `asset://${sha256}.glb` }));
  ins("blueprints").run("bp-sin-fichero", JSON.stringify({ name: "falta", model: "asset://" + "0".repeat(64) + ".glb" }));

  // 90° yaw (ry): quaternion for rotation of PI/2 around Y.
  const half = Math.PI / 4;
  ins("entities").run("ent-1", JSON.stringify({ id: "ent-1", type: "app", blueprint: "bp-silla", position: [3, 0.5, -7], quaternion: [0, Math.sin(half), 0, Math.cos(half)], scale: [2, 2, 2] }));
  ins("entities").run("ent-2", JSON.stringify({ id: "ent-2", type: "app", blueprint: "bp-sin-fichero", position: [0, 0, 0] })); // its asset is not in assets/
  ins("entities").run("ent-3", JSON.stringify({ id: "ent-3", type: "app", blueprint: "bp-que-no-existe", position: [0, 0, 0] })); // dangling blueprint ref
  db.close();
  return { dbPath, assetsDir, sha256 };
}

test("H11: db.sqlite + assets -> world folder (objetos.json, activos/, ficha.json) and an informe with real counts", () => {
  const base = mkdtempSync(join(tmpdir(), "h11-"));
  const { dbPath, assetsDir, sha256 } = mundoHyperfyDePrueba(join(base, "hyperfy-mundo"));
  const destino = join(base, "mundo-numinia");

  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });

  // informe de lo traído: counts a person can check
  assert.equal(informe.entidades.leidas, 3);
  assert.equal(informe.objetos.importados, 1); // only ent-1 has both a resolvable blueprint and its asset on disk
  assert.equal(informe.objetos.omitidos.length, 2);
  assert.ok(informe.objetos.omitidos.some((o) => o.id === "ent-2"));
  assert.ok(informe.objetos.omitidos.some((o) => o.id === "ent-3"));
  assert.equal(informe.activos.copiados.length, 1);
  assert.equal(informe.activos.copiados[0].sha256, sha256);
  assert.equal(informe.ajustes.ficha, true);
  assert.ok(existsSync(join(destino, "informe-importacion.json")));
  assert.ok(existsSync(join(destino, "informe-importacion.txt")));

  // the asset actually landed where H9's /a/<sha256>.<ext> and the objetos feature expect it
  const copiado = readFileSync(join(destino, "datos", "activos", `${sha256}.glb`));
  assert.equal(createHash("sha256").update(copiado).digest("hex"), sha256);

  // H7: world settings as a ficha.json the real reader accepts
  const { ficha, problemas } = leerFicha(join(destino, "aventura"));
  assert.deepEqual(problemas, []);
  assert.equal(ficha?.nombre, "La Torre de Prueba");
  assert.equal(ficha?.descripcion, "Un mundo de Hyperfy hecho solo para probar el importador H11.");
  assert.equal(ficha?.aforo, 24);

  // H1, for real: boot the actual engine over the produced datos/ and see the thing where Hyperfy had it
  const storage = new FileStorage(join(destino, "datos"));
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearObjetos()], storage, puede: () => false });
  const estado = new Map<string, Record<string, unknown>>();
  for (const [clave, valor] of inst.features.allState()) if (clave.startsWith("objetos:")) estado.set(clave.slice("objetos:".length), valor as Record<string, unknown>);
  assert.equal(estado.size, 1);
  const o = estado.get("ent-1")!;
  assert.equal(o.modelo, sha256);
  assert.equal(o.ext, "glb");
  assert.equal(o.nombre, "silla");
  assert.equal(o.x, 3); assert.equal(o.y, 0.5); assert.equal(o.z, -7);
  assert.equal(o.sx, 2); assert.equal(o.sy, 2); assert.equal(o.sz, 2);
  assert.ok(Math.abs(Number(o.ry) - 90) < 0.5, `ry debería ser ~90°, es ${o.ry}`); // the 90° yaw quaternion above
  assert.equal(o.rx, 0); assert.equal(o.rz, 0);
});

test("H11: quaternionAEuler decodes a plain yaw back to degrees", () => {
  const half = Math.PI / 4; // 90° total
  const { rx, ry, rz } = quaternionAEuler([0, Math.sin(half), 0, Math.cos(half)]);
  assert.ok(Math.abs(ry - 90) < 0.01);
  assert.equal(rx, 0);
  assert.equal(rz, 0);
  assert.deepEqual(quaternionAEuler(undefined), { rx: 0, ry: 0, rz: 0 }); // identity when a row has none
});

test("H11: leerAsset only accepts Hyperfy's own asset:// shape", () => {
  const sha = "a".repeat(64);
  assert.deepEqual(leerAsset(`asset://${sha}.glb`), { sha256: sha, ext: "glb" });
  assert.equal(leerAsset("https://example.com/x.glb"), null);
  assert.equal(leerAsset(undefined), null);
});

test("H11: a db.sqlite with no entities at all imports zero objects without crashing (empty world)", () => {
  const base = mkdtempSync(join(tmpdir(), "h11-vacio-"));
  const dbPath = join(base, "db.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)");
  db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)");
  db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  db.close();
  const assetsDir = join(base, "assets");
  mkdirSync(assetsDir, { recursive: true });
  const destino = join(base, "mundo-numinia");
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });
  assert.equal(informe.entidades.leidas, 0);
  assert.equal(informe.objetos.importados, 0);
  assert.equal(informe.ajustes.ficha, true); // a ficha with the fallback name is still written
});

/** A synthetic world with only a `config` table (no blueprints, no entities, no `users` table: a test never carries people's data). */
function mundoSoloConfig(base: string, filas: Record<string, string>, imagen?: Buffer) {
  const assetsDir = join(base, "assets");
  mkdirSync(assetsDir, { recursive: true });
  let sha256 = "";
  if (imagen) { sha256 = createHash("sha256").update(imagen).digest("hex"); writeFileSync(join(assetsDir, `${sha256}.png`), imagen); }
  const dbPath = join(base, "db.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)");
  db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)");
  db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  const ins = db.prepare("INSERT INTO config (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(filas)) ins.run(k, v.replaceAll("<sha>", sha256));
  db.close();
  return { dbPath, assetsDir, sha256 };
}

test("importer: title, description, cover and people limit come from the JSON in config.settings", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-ajustes-"));
  const { dbPath, assetsDir, sha256 } = mundoSoloConfig(base, {
    settings: JSON.stringify({ title: "Mundo de Prueba", desc: "Una descripción sintética.", image: { type: "image", url: "asset://<sha>.png" }, playerLimit: 12, voice: "spatial", rank: 0 }),
    version: "19",
  }, Buffer.from("png-falso-para-la-prueba"));
  const destino = join(base, "mundo-numinia");
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });
  assert.equal(informe.ajustes.ficha, true);
  const { ficha, problemas } = leerFicha(join(destino, "aventura"));
  assert.deepEqual(problemas, []);
  assert.equal(ficha?.nombre, "Mundo de Prueba");
  assert.equal(ficha?.descripcion, "Una descripción sintética.");
  assert.equal(ficha?.aforo, 12);
  assert.equal(ficha?.portada, `${sha256}.png`);
  assert.ok(existsSync(join(destino, "datos", "activos", `${sha256}.png`)), "the cover is copied next to the other assets");
});

test("importer: nulls and a people limit of 0 in config.settings fall through (no limit, loose keys still count)", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-ajustes-nulos-"));
  const { dbPath, assetsDir } = mundoSoloConfig(base, {
    settings: JSON.stringify({ title: "Solo Título", desc: null, image: null, playerLimit: 0 }),
    desc: "descripción suelta",
  });
  const destino = join(base, "mundo-numinia");
  importarMundoHyperfy({ dbPath, assetsDir, destino });
  const { ficha } = leerFicha(join(destino, "aventura"));
  assert.equal(ficha?.nombre, "Solo Título");
  assert.equal(ficha?.descripcion, "descripción suelta"); // settings said null: the loose row answers
  assert.equal(ficha?.aforo, undefined); // 0 = nothing asked: the engine's own ceiling stays
  assert.equal(ficha?.portada, undefined);
});

test("importer: a config.settings that is not JSON is ignored and the fallback name is used", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-ajustes-roto-"));
  const { dbPath, assetsDir } = mundoSoloConfig(base, { settings: "{no es json" });
  const destino = join(base, "mundo-numinia");
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });
  assert.equal(informe.ajustes.ficha, true);
  assert.equal(leerFicha(join(destino, "aventura")).ficha?.nombre, "Mundo importado de Hyperfy");
});

test("importer: the world's spawn becomes entorno.json `aparicion` (x, z, heading) and the lost height is reported", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-spawn-"));
  const yaw = -7.17 * Math.PI / 180; // a plain turn about Y, as the source stores it
  const { dbPath, assetsDir } = mundoSoloConfig(base, { spawn: JSON.stringify({ position: [-0.15, 116.71, -24.21], quaternion: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] }) });
  const destino = join(base, "mundo-numinia");
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });
  const entorno = JSON.parse(readFileSync(join(destino, "entorno", "entorno.json"), "utf8"));
  // the engine's own reader accepts the file and finds the square where people appear
  const ap = leerAparicion(entorno);
  assert.equal(ap.ok, true);
  assert.deepEqual(ap.ok && ap.value, { x: -0.15, z: -24.21, radio: 1, giro: 172.83 }); // 180° + (−7.17°): a plain transform faces −z, giro 0 faces +z
  assert.equal(validarEntorno(entorno).ok, true);
  assert.deepEqual(informe.aparicion, { importada: true, x: -0.15, z: -24.21, giro: 172.83, yPerdida: 116.71 });
  assert.match(informeTexto(informe), /La altura de origen \(y 116\.71 m\) se perdió/);
});

test("importer: a world without a usable spawn writes no entorno.json; a file already there keeps its other keys", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-spawn-nada-"));
  const a = mundoSoloConfig(join(base, "a"), { spawn: "no es json" });
  const destinoA = join(base, "mundo-a");
  const informeA = importarMundoHyperfy({ dbPath: a.dbPath, assetsDir: a.assetsDir, destino: destinoA });
  assert.equal(existsSync(join(destinoA, "entorno", "entorno.json")), false);
  assert.deepEqual(informeA.aparicion, { importada: false });
  assert.equal(aparicionDeSpawn(JSON.stringify({ position: [1, 2] })), null);

  const b = mundoSoloConfig(join(base, "b"), { spawn: JSON.stringify({ position: [5000, 0, -3], quaternion: [0, 0, 0, 1] }) });
  const destinoB = join(base, "mundo-b");
  mkdirSync(join(destinoB, "entorno"), { recursive: true });
  writeFileSync(join(destinoB, "entorno", "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", hora: 7 }));
  importarMundoHyperfy({ dbPath: b.dbPath, assetsDir: b.assetsDir, destino: destinoB });
  const entorno = JSON.parse(readFileSync(join(destinoB, "entorno", "entorno.json"), "utf8"));
  assert.equal(entorno.hora, 7); // kept
  assert.deepEqual(entorno.aparicion, { x: 1960, z: -3, radio: 1, giro: 180 }); // x clamped to the walkable world; identity faces −z = 180
  assert.equal(validarEntorno(entorno).ok, true);
});

/** The inverse of `quaternionAEuler`: degrees → quaternion [x,y,z,w], Euler order YXZ (yaw, then pitch, then roll), to check a round trip. */
function eulerAQuaternion(rx: number, ry: number, rz: number): number[] {
  const r = Math.PI / 180;
  const eje = (a: number, e: "x" | "y" | "z"): number[] => { const h = a * r / 2, s = Math.sin(h), c = Math.cos(h); return e === "x" ? [s, 0, 0, c] : e === "y" ? [0, s, 0, c] : [0, 0, s, c]; };
  const mul = (a: number[], b: number[]): number[] => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return mul(mul(eje(ry, "y"), eje(rx, "x")), eje(rz, "z"));
}
const mismaRotacion = (a: number[], b: number[]) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); // 1 = the same rotation (q and −q are one)

test("importer: a pitch of exactly ±90° (the exact quaternions of two real panels) gives finite angles, not null", () => {
  // The rotation of two panels whose pitch sits on the ±90° edge: rounding makes asin's argument a hair past 1 (NaN → null in JSON).
  for (const q of [
    [-0.6644630243886747, 0.24184476264797544, 0.24184476264797528, 0.6644630243886749],
    [-0.6644630243886747, 0.2418447626479755, 0.2418447626479753, 0.6644630243886748],
  ]) {
    const e = quaternionAEuler(q);
    for (const k of ["rx", "ry", "rz"] as const) assert.ok(Number.isFinite(e[k]), `${k} must be finite, is ${e[k]}`);
    assert.equal(e.rx, -90);
    assert.ok(mismaRotacion(eulerAQuaternion(e.rx, e.ry, e.rz), q) > 0.9999, "the angles turn the object exactly as the quaternion did");
  }
});

test("importer: a ±90° pitch and its neighbours round-trip through the angles", () => {
  for (const rx of [-90, -89.9, -45, 0, 45, 89.9, 90]) for (const ry of [-170, -40, 0, 33, 120]) for (const rz of [-60, 0, 25]) {
    const q = eulerAQuaternion(rx, ry, rz);
    const e = quaternionAEuler(q);
    assert.ok([e.rx, e.ry, e.rz].every(Number.isFinite), `finite for pitch ${rx}`);
    assert.ok(mismaRotacion(eulerAQuaternion(e.rx, e.ry, e.rz), q) > 0.9999, `round trip for rx ${rx} ry ${ry} rz ${rz}: got ${JSON.stringify(e)}`);
  }
});

test("importer: an entity at the ±90° pitch edge is imported with finite angles and boots in the real objetos feature", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-cuaternion-"));
  const { dbPath, assetsDir, sha256 } = mundoHyperfyDePrueba(join(base, "hyperfy-mundo"));
  const db = new DatabaseSync(dbPath);
  db.prepare("INSERT INTO entities (id, data) VALUES (?, ?)").run("ent-faq", JSON.stringify({ id: "ent-faq", type: "app", blueprint: "bp-silla", position: [1, 2, 3], quaternion: [-0.6644630243886747, 0.24184476264797544, 0.24184476264797528, 0.6644630243886749], scale: [1, 1, 1] }));
  db.close();
  const destino = join(base, "mundo-numinia");
  importarMundoHyperfy({ dbPath, assetsDir, destino });
  const guardado = JSON.parse(readFileSync(join(destino, "datos", "objetos.json"), "utf8")) as { state: [string, { value: Record<string, unknown> }][] };
  const faq = guardado.state.find(([id]) => id === "ent-faq")![1].value;
  assert.equal(faq.rx, -90);
  assert.equal(faq.modelo, sha256);
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearObjetos()], storage: new FileStorage(join(destino, "datos")), puede: () => false });
  assert.ok([...inst.features.allState()].some(([clave]) => clave === "objetos:ent-faq"), "the thing survives the schema check at boot (it used to be dropped with rx: null)");
});

/** A tiny .vrm: a GLB with only its JSON chunk and a VRM 0.x (or 1.0) `meta` carrying the given licence. */
function vrmDePrueba(o: { v?: "0" | "1"; licencia?: string; url?: string; comercial?: boolean; redistribuir?: boolean; titulo?: string; autor?: string }): Buffer {
  const v = o.v ?? "0";
  const meta = v === "0"
    ? { title: o.titulo ?? "Avatar sintético", author: o.autor ?? "Autora de Prueba", licenseName: o.licencia ?? "CC_BY", commercialUssageName: o.comercial === false ? "Disallow" : "Allow", otherLicenseUrl: o.url ?? "" }
    : { name: o.titulo ?? "Avatar sintético", authors: [o.autor ?? "Autora de Prueba"], licenseUrl: "https://vrm.dev/licenses/1.0/", commercialUsage: o.comercial === false ? "personalNonProfit" : "corporation", allowRedistribution: o.redistribuir !== false, otherLicenseUrl: o.url ?? "https://creativecommons.org/licenses/by/4.0/" };
  const json = { asset: { version: "2.0" }, accessors: [{ count: 3 }, { count: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] }], extensions: v === "0" ? { VRM: { meta, humanoid: { humanBones: [{ bone: "hips", node: 0 }] } } } : { VRMC_vrm: { meta, humanoid: { humanBones: { hips: { node: 0 } } } } } };
  const texto = new TextEncoder().encode(JSON.stringify(json)), pad = (4 - (texto.length % 4)) % 4, cuerpo = new Uint8Array(texto.length + pad).fill(0x20);
  cuerpo.set(texto);
  const out = Buffer.alloc(20 + cuerpo.length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(cuerpo.length, 12); out.writeUInt32LE(0x4e4f534a, 16);
  out.set(cuerpo, 20);
  return out;
}

/** A world with one blueprint + one entity per file given (name → bytes, extension), every file in assets/. */
function mundoConModelos(base: string, ficheros: { nombre: string; ext: string; bytes: Buffer }[]) {
  const assetsDir = join(base, "assets");
  mkdirSync(assetsDir, { recursive: true });
  const dbPath = join(base, "db.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT)");
  db.exec("CREATE TABLE blueprints (id TEXT PRIMARY KEY, data TEXT)");
  db.exec("CREATE TABLE entities (id TEXT PRIMARY KEY, data TEXT)");
  const shas: string[] = [];
  ficheros.forEach((f, i) => {
    const sha256 = createHash("sha256").update(f.bytes).digest("hex");
    shas.push(sha256);
    writeFileSync(join(assetsDir, `${sha256}.${f.ext}`), f.bytes);
    db.prepare("INSERT INTO blueprints (id, data) VALUES (?, ?)").run(`bp-${i}`, JSON.stringify({ name: f.nombre, model: `asset://${sha256}.${f.ext}` }));
    db.prepare("INSERT INTO entities (id, data) VALUES (?, ?)").run(`ent-${i}`, JSON.stringify({ id: `ent-${i}`, type: "app", blueprint: `bp-${i}`, position: [i, 0, 0] }));
    if (f.ext === "vrm") db.prepare("INSERT INTO entities (id, data) VALUES (?, ?)").run(`ent-${i}-bis`, JSON.stringify({ id: `ent-${i}-bis`, type: "app", blueprint: `bp-${i}`, position: [i, 0, 5] })); // the same VRM placed twice
  });
  db.close();
  return { dbPath, assetsDir, shas };
}

test("importer: a model over the .glb cap is copied and warned about, with its size and the cap", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-tamano-"));
  const grande = Buffer.alloc(12 * 1024 * 1024 + 1, 7); // one byte over limits.json upload_max_glb (12 MB)
  const justo = Buffer.alloc(1024, 9);
  const { dbPath, assetsDir, shas } = mundoConModelos(base, [{ nombre: "grande", ext: "glb", bytes: grande }, { nombre: "pequeño", ext: "glb", bytes: justo }]);
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino: join(base, "mundo") });
  assert.equal(informe.objetos.importados, 2);
  const avisos = informe.avisos ?? [];
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].tipo, "tamano");
  assert.equal(avisos[0].archivo, `${shas[0]}.glb`);
  assert.match(avisos[0].detalle, /12\.0 MB: pasa del tope de 12 MB para \.glb/);
  assert.match(informeTexto(informe), /AVISO \(tamano\)/);
});

test("importer: a VRM that carries CC BY is copied with its credit; one that forbids redistribution is warned about and NOT copied", () => {
  const base = mkdtempSync(join(tmpdir(), "imp-licencia-"));
  const porBy = vrmDePrueba({ licencia: "CC_BY", titulo: "Heroína", autor: "Autora Uno" });
  const porCero = vrmDePrueba({ licencia: "CC0", titulo: "Huevo", autor: "Autor Dos" });
  const v1Prohibido = vrmDePrueba({ v: "1", redistribuir: false, titulo: "Prohibido 1.0" });
  const v0Prohibido = vrmDePrueba({ licencia: "Redistribution_Prohibited", titulo: "Plantilla" });
  const sinComercial = vrmDePrueba({ licencia: "CC_BY", comercial: false, titulo: "No comercial" });
  const noEsVrm = Buffer.from("esto no es un vrm de verdad, solo bytes");
  const { dbPath, assetsDir, shas } = mundoConModelos(base, [
    { nombre: "by", ext: "vrm", bytes: porBy }, { nombre: "cero", ext: "vrm", bytes: porCero }, { nombre: "v1", ext: "vrm", bytes: v1Prohibido },
    { nombre: "v0", ext: "vrm", bytes: v0Prohibido }, { nombre: "nc", ext: "vrm", bytes: sinComercial }, { nombre: "roto", ext: "vrm", bytes: noEsVrm },
  ]);
  const destino = join(base, "mundo");
  const informe = importarMundoHyperfy({ dbPath, assetsDir, destino });
  const copiado = (i: number) => existsSync(join(destino, "datos", "activos", `${shas[i]}.vrm`));
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(copiado), [true, true, false, false, false, false]);
  assert.deepEqual((informe.creditos ?? []).map((c) => [c.archivo, c.licencia, c.autor, c.titulo]), [[`${shas[0]}.vrm`, "CC-BY", "Autora Uno", "Heroína"], [`${shas[1]}.vrm`, "CC0", "Autor Dos", "Huevo"]]);
  const lic = (informe.avisos ?? []).filter((a) => a.tipo === "licencia");
  assert.deepEqual(lic.map((a) => a.archivo), [2, 3, 4, 5].map((i) => `${shas[i]}.vrm`), "one warning per refused file, even when it is placed twice");
  assert.match(lic[0].detalle, /allowRedistribution.*no se copia/);
  assert.match(lic[1].detalle, /Redistribution_Prohibited.*no es CC0 ni CC BY.*no se copia/);
  assert.match(lic[2].detalle, /no permite el uso comercial/);
  assert.match(lic[3].detalle, /no se lee como VRM/);
  // the things whose VRM did not travel are not in the world (no model, no object), and the report says it
  assert.equal(informe.objetos.importados, 4); // by ×2 + cero ×2
  assert.equal(informe.objetos.omitidos.filter((o) => o.id.startsWith("ent-")).length, 8); // 4 refused VRMs × 2 placements
  const texto = informeTexto(informe);
  assert.match(texto, /Crédito obligatorio \(CC BY\).*«Heroína», autor Autora Uno/);
  assert.doesNotMatch(texto, /Crédito obligatorio.*Huevo/); // CC0 asks for none
});
