// Errors that say how to fix (ERR1B): the readers that still printed the raw JSON engine message now say the usual cause
// (explicarJson). One test per reader: the path/file stays, the engine message stays, a «pista» is added. Text only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { checkFolder } from "../packages/cli/src/check.ts";
import { leerApps } from "../packages/server/src/apps.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { leerHyp } from "../packages/server/src/importar-hyp.ts";
import { leerGlb } from "../packages/server/src/vrm.ts";
import { ESQUEMA, importarMundo } from "../packages/server/src/mundo-zip.ts";
import { ErrorZip } from "../packages/server/src/zip.ts";
import { leerConfianza } from "../features/bienes/server.ts";
import { leerEscena } from "../features/director/escena.ts";

const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const COMA = "{\n  \"a\": 1,\n}\n";           // trailing comma: the commonest slip
const COMILLAS = "{ 'a': 1 }";               // single quotes
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

test("check: invalid JSON says the file, the engine message and the usual cause", () => {
  const d = tmp("err1b-check-");
  writeFileSync(join(d, "roto.json"), COMA);
  writeFileSync(join(d, "vacio.json"), "");
  const msgs = checkFolder(d, "/").issues.map((i) => `${i.path}: ${i.message}`).join("\n");
  assert.match(msgs, /roto\.json: invalid JSON: .*line 3 column 1\); pista: sobra la coma antes de \} o \]/);
  assert.match(msgs, /vacio\.json: invalid JSON: .*pista: el fichero está vacío/);
});

test("apps: a broken app.json says why (trailing comma, single quotes)", () => {
  for (const [texto, pista] of [[COMA, /pista: sobra la coma/], [COMILLAS, /pista: JSON pide comillas dobles/]] as const) {
    const dir = tmp("err1b-apps-"), app = join(dir, "mi-app");
    mkdirSync(app);
    writeFileSync(join(app, "app.json"), texto);
    const r = leerApps(dir).rechazadas.flatMap((x) => x.issues.map((i) => `${i.path}: ${i.message}`)).join("\n");
    assert.match(r, /app\.json: no es JSON válido: /);
    assert.match(r, pista);
  }
});

test("pase: a broken MOTOR_PASE_CLAVE document says why and what to copy", () => {
  const r = leerClave("{ 'alg': 'Ed25519' }");
  assert.equal(r.ok, false);
  const m = r.ok ? "" : r.issues.map((i) => `${i.path}: ${i.message}`).join("\n");
  assert.match(m, /^MOTOR_PASE_CLAVE: parece el JSON de \/\.well-known\/world-pass-key\.json pero no es JSON válido \(.*pista: JSON pide comillas dobles.*\): copia el documento entero/);
});

test(".hyp: a header that is not JSON says why; a header that is not UTF-8 says so", () => {
  const con = (cab: Uint8Array) => { const n = Buffer.alloc(4); n.writeUInt32LE(cab.length, 0); return Buffer.concat([n, cab, Buffer.alloc(16)]); };
  const a = leerHyp(con(Buffer.from(COMA)));
  assert.equal(a.ok, false);
  assert.match(a.ok ? "" : a.issues[0].message, /^la cabecera no es JSON válido: .*pista: sobra la coma/);
  const b = leerHyp(con(Buffer.from([0x7b, 0xff, 0xfe, 0x7d])));
  assert.match(b.ok ? "" : b.issues[0].message, /^la cabecera no es JSON válido: .*pista: la cabecera no es texto UTF-8/);
});

test("glb: a broken JSON chunk says why", () => {
  const cuerpo = Buffer.from(COMILLAS);
  const cab = Buffer.alloc(20);
  cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + cuerpo.length, 8);
  cab.writeUInt32LE(cuerpo.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
  const r = leerGlb(Buffer.concat([cab, cuerpo]));
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : `${r.issues[0].path}: ${r.issues[0].message}`, /^glb\.json: JSON roto: .*pista: JSON pide comillas dobles/);
});

/** A stored (no compression) zip, enough for importarMundo. */
function zipCrudo(entradas: { nombre: string; datos: Uint8Array }[]): Buffer {
  const partes: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const e of entradas) {
    const n = Buffer.from(e.nombre), d = Buffer.from(e.datos), crc = crc32(d);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt32LE(crc, 14); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE((3 << 8) | 20, 4); c.writeUInt16LE(20, 6);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE((0o100644 << 16) >>> 0, 38); c.writeUInt32LE(off, 42);
    partes.push(l, n, d); central.push(c, n); off += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10); fin.writeUInt32LE(dir.length, 12); fin.writeUInt32LE(off, 16);
  return Buffer.concat([...partes, dir, fin]);
}

test("mundo zip: a broken mundo.json and a broken datos/*.json say why", async () => {
  const d = tmp("err1b-zip-");
  const z1 = join(d, "uno.zip");
  writeFileSync(z1, zipCrudo([{ nombre: "mundo.json", datos: Buffer.from(COMA) }]));
  await assert.rejects(importarMundo(z1, join(d, "d1")), (e: unknown) => e instanceof ErrorZip && /^mundo\.json no es JSON válido \(.*pista: sobra la coma.*\): ábrelo, arréglalo/.test(e.message));
  const roto = Buffer.from(COMA);
  const m = { esquema: ESQUEMA, motor: { build: "x", commit: "x", imagen: "x" }, creado: "2026-12-08T00:00:00.000Z", ficheros: [{ ruta: "datos/objetos.json", bytes: roto.length, sha256: sha(roto) }] };
  const z2 = join(d, "dos.zip");
  writeFileSync(z2, zipCrudo([{ nombre: "mundo.json", datos: Buffer.from(JSON.stringify(m)) }, { nombre: "datos/objetos.json", datos: roto }]));
  await assert.rejects(importarMundo(z2, join(d, "d2")), (e: unknown) => e instanceof ErrorZip && /^«datos\/objetos\.json» no es JSON válido \(.*pista: sobra la coma/.test(e.message));
});

test("bienes: a broken confianza.json says why", () => {
  const r = leerConfianza(COMILLAS);
  assert.equal(r.emisores.length, 0);
  assert.match(r.problemas[0], /^no es JSON válido \(.*pista: JSON pide comillas dobles/);
});

test("director: a broken scene file says the file and why", () => {
  const r = leerEscena("taberna.json", COMA);
  assert.equal(r.ok, false);
  const i = r.ok ? null : r.issues.find((x) => x.path === "taberna.json");
  assert.match(i?.message ?? "", /^no es JSON válido: .*line 3 column 1\); pista: sobra la coma/);
});
