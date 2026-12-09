// cerradura: the code is never kept in clear. The seal (salted, iterated SHA-256, features/cerradura/sello.ts) is checked against
// node:crypto; a lock placed through the intent saves only a seal; a world saved by the old version (clear `c:<id>` in the
// snapshot and in the journal) is migrated on load and its files rewritten; the world zip carries no plain code; the store
// description names the keys the server really uses; the refusals follow the world's language (es fallback).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FileStorage } from "../packages/server/src/datos.ts";
import { exportarMundo, importarMundo } from "../packages/server/src/mundo-zip.ts";
import type { FeatureStorage, Saved, StorageOp } from "../packages/feature/src/index.ts";
import { cerradura } from "../features/cerradura/feature.ts";
import { crearCerradura, CLAVE_FALLOS } from "../features/cerradura/server.ts";
import { crearCliente } from "../features/cerradura/client.ts";
import { coincide, esSello, RONDAS, sellar, sha256 } from "../features/cerradura/sello.ts";
import { textoCerradura, TEXTOS_CERRADURA } from "../features/cerradura/textos.ts";

const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const sign = signer("una-clave-de-prueba-larga");
const keeper = (id: string): GuestKeeper => ({ load: () => id, save: () => {} });
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

function mundo(ids: string[], o: { storage?: FeatureStorage; idioma?: string; logs?: string[] } = {}) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearCerradura({ idioma: o.idioma })], log: (l) => o.logs?.push(l), identitySign: sign, puede: () => true, storage: o.storage });
  const pages = ids.map((id, i) => {
    const t = inst.join(i), cli = crearCliente();
    const s = new ClientSession(t, { identity: keeper(id), features: [cli.part] });
    return { t, s, c: cli.cerradura };
  });
  const pump = (ticks = 2) => { for (let i = 0; i < ticks; i++) { for (const p of pages) p.t.flush(); inst.tick(); for (const p of pages) p.t.flush(); } };
  return { inst, pages, pump };
}

/** A world folder as the previous version left it: clear codes in the snapshot (`c:p1`) and in the journal (`c:p3`). */
function mundoAntiguo(): string {
  const datos = join(tmp("cerradura-antigua-"), "datos");
  mkdirSync(datos, { recursive: true });
  const valor = (x: number) => ({ value: { metodo: "codigo", llave: "", abierta: false, nombre: "Puerta", x, y: 0, z: 2, evento: "" }, at: { x, z: 2 } });
  writeFileSync(join(datos, "cerradura.json"), JSON.stringify({ schema: "numinia-engine/datos@1", feature: "cerradura", version: 1, state: [["p1", valor(1)], ["p3", valor(3)]], store: [["c:p1", "73519846"], ["i:p1:ana", 2]] }));
  writeFileSync(join(datos, "cerradura.jsonl"), JSON.stringify({ t: "2026-12-01T10:00:00.000Z", v: 1, op: "k", key: "c:p3", value: "24680" }) + "\n");
  return datos;
}
const leer = (datos: string, f: string) => readFileSync(join(datos, f), "utf8");

test("sha256: the pure implementation gives node:crypto's answer at every block boundary", () => {
  for (const n of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000]) {
    const datos = new Uint8Array(n).map((_, i) => (i * 31 + 7) & 255);
    assert.equal(hex(sha256(datos)), createHash("sha256").update(datos).digest("hex"), `length ${n}`);
  }
  assert.equal(hex(sha256(new TextEncoder().encode("abc"))), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("seal: a fresh salt each time, the right code matches, a wrong or malformed one never does", () => {
  const a = sellar("1234"), b = sellar("1234");
  assert.ok(esSello(a) && esSello(b));
  assert.notEqual(a, b, "two seals of one code differ (own salt)");
  assert.equal(coincide("1234", a), true);
  assert.equal(coincide("1234", b), true);
  assert.equal(coincide("1235", a), false);
  assert.equal(coincide("", a), false);
  for (const roto of [undefined, null, 1234, "1234", "s1$5000$zz$00", a.slice(0, -2), a.replace("s1$", "s2$")]) assert.equal(coincide("1234", roto), false);
  const sal = new Uint8Array(16).fill(7);
  assert.equal(sellar("1234", sal, 3), sellar("1234", sal, 3), "same salt + rounds = same seal");
  assert.notEqual(sellar("1234", sal, 3), sellar("1234", sal, 4), "the rounds are part of it");
});

test("seal: one check is cheap enough for a try that is also rate-limited (a few ms, not seconds)", () => {
  const sello = sellar("73519846");
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) coincide("73519846", sello);
  const ms = (performance.now() - t0) / 10;
  assert.ok(ms < 100, `one check took ${ms.toFixed(2)} ms with ${RONDAS} rounds`);
});

test("a lock placed with a code saves a seal, never the code: not in the snapshot, not in the journal, not in the zip", async () => {
  const datos = join(tmp("cerradura-nueva-"), "datos");
  const st = new FileStorage(datos), W = mundo(["ana", "beto"], { storage: st });
  const [A, B] = W.pages;
  W.pump();
  A.c.poner({ id: "p1", metodo: "codigo", codigo: "86420", nombre: "Puerta", x: 1, z: 2 });
  W.pump();
  B.c.abrir("p1", "00000");
  W.pump();
  B.c.abrir("p1", "86420");
  W.pump();
  assert.equal(B.c.cerradura("p1")!.abierta, true, "the right code still opens it");
  await st.flush();
  const journal = leer(datos, "cerradura.jsonl");
  assert.ok(!journal.includes("86420"), "no clear code in the journal");
  assert.match(journal, /"key":"h:p1","value":"s1\$/);
  assert.ok(!/"key":"c:/.test(journal), "no clear-code key is written any more");
  // the same through the world zip
  const zip = join(tmp("cerradura-zip-"), "mundo.zip");
  const w = createWriteStream(zip);
  await exportarMundo(w, { datos, subidas: join(datos, "activos"), aventura: null, entorno: null }, { build: "t", commit: "c".repeat(40), imagen: "i" });
  await new Promise<void>((ok) => w.end(ok));
  const fuera = join(tmp("cerradura-zip-fuera-"), "mundo");
  await importarMundo(zip, fuera);
  const dentro = leer(join(fuera, "datos"), "cerradura.jsonl") + (() => { try { return leer(join(fuera, "datos"), "cerradura.json"); } catch { return ""; } })();
  assert.ok(dentro.includes("s1$"), "the seal travels");
  assert.ok(!dentro.includes("86420"), "the plain code does not");
});

test("a world saved with clear codes: each is sealed once on load, the old key goes and the files are rewritten", async () => {
  const datos = mundoAntiguo();
  assert.ok(leer(datos, "cerradura.json").includes("73519846") && leer(datos, "cerradura.jsonl").includes("24680"), "the fixture is the old layout");
  const logs: string[] = [];
  const st = new FileStorage(datos), W = mundo(["ana"], { storage: st, logs });
  const [A] = W.pages;
  W.pump();
  await st.flush();
  assert.ok(logs.some((l) => /2 código\(s\)/.test(l)), "the migration says how many it sealed");
  const foto = leer(datos, "cerradura.json"), diario = leer(datos, "cerradura.jsonl");
  for (const claro of ["73519846", "24680"]) assert.ok(!foto.includes(claro) && !diario.includes(claro), `${claro} is nowhere in the saved files`);
  assert.ok(!foto.includes('"c:'), "no clear-code key left");
  assert.equal(diario, "", "the journal was folded into the snapshot");
  assert.ok(foto.includes('"h:p1"') && foto.includes('"h:p3"'));
  assert.ok(foto.includes('"i:p1:ana"'), "other keys (the fail counters) survive the rewrite");
  A.c.abrir("p1", "00000");
  W.pump();
  assert.match(A.c.estado.ultimoRechazo, /código no es/);
  A.c.abrir("p1", "73519846");
  W.pump();
  assert.equal(A.c.cerradura("p1")!.abierta, true, "the old code still opens the migrated lock");
  A.c.abrir("p3", "24680");
  W.pump();
  assert.equal(A.c.cerradura("p3")!.abierta, true, "also the one that only lived in the journal");
  // a second start finds only seals: nothing to migrate, same behaviour
  const logs2: string[] = [];
  const W2 = mundo(["ana"], { storage: new FileStorage(datos), logs: logs2 });
  W2.pump();
  assert.ok(!logs2.some((l) => /código\(s\)/.test(l)), "nothing to migrate the second time");
  W2.pages[0].c.abrir("p1", "73519846");
  W2.pump();
  assert.equal(W2.pages[0].c.cerradura("p1")!.abierta, true);
});

class Memoria implements FeatureStorage {
  readonly ops: StorageOp[] = [];
  load(): Saved | null { return null; }
  record(_f: string, _v: number, op: StorageOp): void { this.ops.push(op); }
}

test("store description: the fail counters are `i:<id>:<quienId>`, as the server writes them", () => {
  const d = cerradura.store!.describe;
  assert.ok(d.includes("`i:<id>:<quienId>`"), d);
  assert.ok(!d.includes("f:<id>"), "the old, wrong name is gone");
  assert.ok(d.includes("`h:<id>`") && !d.includes("`c:<id>`"));
  const mem = new Memoria(), W = mundo(["ana"], { storage: mem });
  W.pump();
  W.pages[0].c.poner({ id: "p", metodo: "codigo", codigo: "9999", nombre: "x", x: 0, z: 0 });
  W.pump();
  W.pages[0].c.abrir("p", "0000");
  W.pump();
  const claves = mem.ops.filter((o) => o.op === "k").map((o) => (o as { key: string }).key);
  assert.ok(claves.some((k) => /^i:p:[^:]+$/.test(k)), `keys written: ${claves.join(", ")}`);
  assert.equal(CLAVE_FALLOS("p", "ana"), "i:p:ana");
  assert.ok(claves.every((k) => /^(h|i|k):/.test(k)), "only h:, i: and k: keys");
});

test("refusals follow the world's language: es by default, en on request, English for an unknown one", () => {
  const rechazo = (idioma: string | undefined) => {
    const W = mundo(["ana"], { idioma });
    W.pump();
    W.pages[0].c.abrir("nada");
    W.pump();
    return W.pages[0].c.estado.ultimoRechazo;
  };
  assert.match(rechazo(undefined), /No hay ninguna cerradura «nada»/);
  assert.match(rechazo("es"), /No hay ninguna cerradura/);
  assert.match(rechazo("en"), /There is no lock «nada»/);
  assert.match(rechazo("pt-br"), /There is no lock/);
  const es = Object.keys(TEXTOS_CERRADURA.es).sort(), en = Object.keys(TEXTOS_CERRADURA.en).sort();
  assert.deepEqual(es, en, "both languages have the same keys");
  for (const k of es) assert.equal([...TEXTOS_CERRADURA.es[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(), [...TEXTOS_CERRADURA.en[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(), `${k}: same placeholders`);
  assert.equal(textoCerradura("en", "no_existe"), "no_existe");
});
