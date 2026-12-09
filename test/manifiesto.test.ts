// M16: the zone manifest (packages/server/src/manifiesto.ts) and the page's store of files by hash (apps/plaza/manifiesto.ts).
// Over a real server: upload a heavy model, place it, read /manifiesto.json. In node: the second load of a zone downloads
// nothing, a file with a false hash is refused, the hash cache is not asked twice. Plus H13's page side (lod-modelo.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { webSocketClient } from "../packages/net/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente } from "../features/objetos/client.ts";
import { Activos } from "../packages/server/src/activos.ts";
import { ColaOptimizar } from "../packages/server/src/optimizar-cola.ts";
import { ARRANQUE_M, CacheHashes, claseDe, construirManifiesto } from "../packages/server/src/manifiesto.ts";
import { crearTienda, HashFalso, leerManifiesto, sha256, type CachesLike } from "../apps/plaza/manifiesto.ts";
import { textoBytes, textoPiezas } from "../apps/plaza/carga.ts";
import { debeMejorar, ficheroDeNivel, LOD2_M, nivelParaCargar } from "../packages/render/src/lod-modelo.ts";
import { LEJOS_M, contarPiezas } from "../packages/render/src/carga-orden.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));

async function colina(n = 64): Promise<Uint8Array> {
  const doc = new Document(), buf = doc.createBuffer();
  const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), idx: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j;
    pos.set([i * 0.25 - 8, Math.sin(i * 0.12) * Math.cos(j * 0.09) * 2, j * 0.25 - 8], k * 3); nor.set([0, 1, 0], k * 3);
    if (i < n - 1 && j < n - 1) idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
  }
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(nor).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial("piedra").setBaseColorFactor([0.6, 0.5, 0.4, 1]));
  doc.createScene("escena").addChild(doc.createNode("colina").setMesh(doc.createMesh("colina").addPrimitive(prim)));
  return new NodeIO().writeBinary(doc);
}
const espera = async (f: () => boolean | Promise<boolean>, ms = 15000) => { for (let i = 0; i < ms / 50 && !(await f()); i++) await new Promise((r) => setTimeout(r, 50)); return f(); };

test("manifest: classes by where the thing stands; a pinned thing is needed to play wherever it is", () => {
  assert.equal(claseDe({ modelo: "a", x: 3, z: -4 }), "arranque");
  assert.equal(claseDe({ modelo: "a", x: ARRANQUE_M + 1, z: 0 }), "fondo");
  assert.equal(claseDe({ modelo: "a", x: 500, z: 500, fijado: true }), "arranque");
  assert.equal(ARRANQUE_M, LEJOS_M, "the same distance the page's loader calls near");
});

test("manifest: a file per model with the sha256 of the bytes served, its levels as lazy files, hashes remembered", async () => {
  const dir = tmp("m16-dir-"), glb = await colina(), h = sha(glb), pocos = new Uint8Array([1, 2, 3, 4]), h2 = sha(pocos);
  writeFileSync(join(dir, `${h}.glb`), glb); writeFileSync(join(dir, `${h2}.png`), pocos);
  const opt = join(dir, "optimizados"); mkdirSync(opt);
  const copia = Buffer.from("lighter copy of the model"), l1 = Buffer.from("level one"), l2 = Buffer.from("level two");
  writeFileSync(join(opt, `${h}.glb`), copia); writeFileSync(join(opt, `${h}.lod1.glb`), l1); writeFileSync(join(opt, `${h}.lod2.glb`), l2);
  const a = new Activos(null, dir), hashes = new CacheHashes(join(dir, "hashes.json"));
  const cosas = [{ modelo: h, x: 500, z: 0 }, { modelo: h, x: 2, z: 2 }, { modelo: h2, tipo: "imagen", ext: "png", x: 300, z: 0 }, { modelo: "f".repeat(64), x: 0, z: 0 }];
  const m = await construirManifiesto("principal", cosas, a, hashes);
  const f = Object.fromEntries(m.ficheros.map((x) => [x.ruta, x]));
  assert.equal(m.schema, "numinia-engine/manifiesto@1");
  assert.deepEqual(Object.keys(f).sort(), [`/a/${h}.glb`, `/a/${h}.lod1.glb`, `/a/${h}.lod2.glb`, `/a/${h2}.png`].sort(), "a thing whose file is not here is left out");
  assert.equal(f[`/a/${h}.glb`].sha256, sha(copia), "the hash is of the lighter copy the server sends, not of the name");
  assert.equal(f[`/a/${h}.glb`].bytes, copia.length);
  assert.equal(f[`/a/${h}.glb`].clase, "arranque", "two copies, one near: the nearest class wins"); assert.equal(f[`/a/${h}.glb`].copias, 2); assert.equal(f[`/a/${h}.glb`].lods, 2);
  assert.equal(f[`/a/${h2}.png`].clase, "fondo"); assert.equal(f[`/a/${h2}.png`].sha256, h2);
  assert.deepEqual([f[`/a/${h}.lod1.glb`].clase, f[`/a/${h}.lod1.glb`].nivel, f[`/a/${h}.lod1.glb`].de, f[`/a/${h}.lod1.glb`].sha256], ["perezoso", 1, `/a/${h}.glb`, sha(l1)]);
  assert.equal(m.total.bytes, copia.length + pocos.length, "the total is what plays and follows, not the lazy levels");
  assert.deepEqual(m.clases.perezoso, { ficheros: 2, bytes: l1.length + l2.length });
  // tier copies: a picture with copies made says their sizes (`copiasPx`), `bytes` stays the original's; one without says nothing
  assert.equal(f[`/a/${h2}.png`].copiasPx, undefined, "no copy made yet: nothing to add up but the original");
  const c1024 = Buffer.alloc(2), c512 = Buffer.alloc(1);
  writeFileSync(join(opt, `${h2}.png.p1024.webp`), c1024); writeFileSync(join(opt, `${h2}.png.p512.webp`), c512);
  const conCopias = Object.fromEntries((await construirManifiesto("principal", cosas, a, hashes)).ficheros.map((x) => [x.ruta, x]));
  assert.deepEqual(conCopias[`/a/${h2}.png`].copiasPx, { "1024": 2, "512": 1 });
  assert.equal(conCopias[`/a/${h2}.png`].bytes, pocos.length, "bytes (and sha256) stay the original's");
  assert.equal(conCopias[`/a/${h}.glb`].copiasPx, undefined, "models have no tier copies");
  rmSync(join(opt, `${h2}.png.p1024.webp`)); rmSync(join(opt, `${h2}.png.p512.webp`));
  // the hash cache: the second manifest, and one from a restarted server, hash nothing
  assert.equal(hashes.calculados, 4);
  await construirManifiesto("principal", cosas, a, hashes); assert.equal(hashes.calculados, 4, "second manifest: no file read");
  await hashes.guardar();
  const otra = new CacheHashes(join(dir, "hashes.json"));
  await construirManifiesto("principal", cosas, a, otra); assert.equal(otra.calculados, 0, "after a restart: still none");
  // a file that changed is hashed again
  writeFileSync(join(opt, `${h}.lod1.glb`), "level one, changed"); utimesSync(join(opt, `${h}.lod1.glb`), new Date(), new Date(Date.now() + 5000));
  const m3 = await construirManifiesto("principal", cosas, a, otra);
  assert.equal(otra.calculados, 1); assert.equal(m3.ficheros.find((x) => x.ruta === `/a/${h}.lod1.glb`)!.sha256, sha(Buffer.from("level one, changed")));
  void statSync; void readFileSync;
});

/** The page's side with the server and the Cache API faked: counts what goes over the wire. */
function mundoFalso(ficheros: Record<string, Uint8Array>, tocar: (ruta: string, b: Uint8Array) => Uint8Array = (_r, b) => b) {
  const manifiesto = { schema: "numinia-engine/manifiesto@1", zona: "principal", origenes: ["/"], total: { ficheros: 0, bytes: 0 }, clases: { arranque: { ficheros: 1, bytes: 10 }, fondo: { ficheros: 0, bytes: 0 }, perezoso: { ficheros: 0, bytes: 0 } },
    ficheros: Object.entries(ficheros).map(([ruta, b]) => ({ ruta, sha256: sha(b), bytes: b.length, clase: "arranque", tipo: "glb", ...(ruta.includes(".lod") ? {} : { lods: 2 }) })) };
  const red = { manifiestos: 0, ficheros: [] as string[], bytes: 0 };
  const fetchFalso = (async (u: string) => {
    const ruta = new URL(u).pathname;
    if (ruta === "/manifiesto.json") { red.manifiestos++; return new Response(JSON.stringify(manifiesto)); }
    const b = ficheros[ruta]; if (!b) return new Response("no", { status: 404 });
    red.ficheros.push(ruta); const dado = tocar(ruta, b); red.bytes += dado.length; return new Response(dado as BodyInit);
  }) as unknown as typeof fetch;
  const guardado = new Map<string, ArrayBuffer>();
  const caches: CachesLike = { open: async () => ({ match: async (k: string) => (guardado.has(k) ? { arrayBuffer: async () => guardado.get(k)!.slice(0) } : undefined), put: async (k: string, r: unknown) => { guardado.set(k, await (r as Response).arrayBuffer()); } }) };
  return { red, fetchFalso, caches, guardado };
}

test("page store: the second load of a zone downloads no file; a reload costs only the manifest", async () => {
  const a = new Uint8Array(5000).map((_, i) => i % 251), b = new Uint8Array(3000).map((_, i) => (i * 7) % 253);
  const w = mundoFalso({ "/a/x.glb": a, "/a/y.glb": b });
  const cargar = async () => { const t = crearTienda({ origen: "http://mundo", fetch: w.fetchFalso, caches: w.caches }); const r = await Promise.all([t.leer("http://mundo/a/x.glb"), t.leer("http://mundo/a/y.glb")]); return { t, r }; };
  const primera = await cargar();
  assert.deepEqual(w.red.ficheros.sort(), ["/a/x.glb", "/a/y.glb"]); assert.equal(w.red.bytes, 8000);
  assert.deepEqual(new Uint8Array(primera.r[0]!), a); assert.equal(primera.t.estadisticas().bytesDescargados, 8000);
  const antes = { ...w.red, ficheros: [...w.red.ficheros] };
  const segunda = await cargar();
  assert.deepEqual(w.red.ficheros, antes.ficheros, "no file was asked of the network the second time");
  assert.equal(w.red.bytes, 8000); assert.equal(w.red.manifiestos, 2);
  assert.deepEqual(new Uint8Array(segunda.r[1]!), b);
  assert.deepEqual([segunda.t.estadisticas().desdeCache, segunda.t.estadisticas().bytesDescargados, segunda.t.estadisticas().bytesDeCache], [2, 0, 8000]);
  assert.equal(segunda.t.lods("x"), 2); assert.equal(segunda.t.lods("nada"), 0); assert.equal(segunda.t.manifiesto()!.ficheros.length, 2);
});

test("page store: the same model asked by two copies at once is one download; a file the manifest does not list is not ours", async () => {
  const a = new Uint8Array(2000).map((_, i) => i % 200);
  const w = mundoFalso({ "/a/x.glb": a });
  const t = crearTienda({ origen: "http://mundo", fetch: w.fetchFalso, caches: w.caches });
  const [p, q] = await Promise.all([t.leer("http://mundo/a/x.glb"), t.leer("http://mundo/a/x.glb")]);
  assert.equal(w.red.ficheros.length, 1); assert.deepEqual(new Uint8Array(p!), new Uint8Array(q!)); assert.notEqual(p, q, "each caller gets its own buffer (the loader may take it)");
  assert.equal(await t.leer("http://mundo/a/otro.glb"), null);
});

test("page store: a file whose sha256 is not the manifest's is refused and not kept", async () => {
  const a = new Uint8Array(4000).map((_, i) => i % 199);
  const w = mundoFalso({ "/a/x.glb": a }, (_r, b) => { const c = b.slice(); c[100] ^= 1; return c; }); // one flipped bit on the wire
  const t = crearTienda({ origen: "http://mundo", fetch: w.fetchFalso, caches: w.caches });
  await assert.rejects(() => t.leer("http://mundo/a/x.glb"), (e: unknown) => e instanceof HashFalso && /no coincide/.test((e as Error).message));
  assert.equal(w.guardado.size, 0, "nothing wrong is kept"); assert.equal(t.estadisticas().rechazados, 1);
});

/** A manifest whose one model is listed under its ORIGINAL's name but with the sha256 of the lighter copy the server sends today. */
function mundoConCopia(original: Uint8Array, copia: Uint8Array, ruta = `/a/${sha(original)}.glb`) {
  const manifiesto = { schema: "numinia-engine/manifiesto@1", zona: "principal", origenes: ["/"], total: { ficheros: 1, bytes: copia.length }, clases: { arranque: { ficheros: 1, bytes: copia.length }, fondo: { ficheros: 0, bytes: 0 }, perezoso: { ficheros: 0, bytes: 0 } },
    ficheros: [{ ruta, sha256: sha(copia), bytes: copia.length, clase: "arranque", tipo: "glb" }] };
  const guardado = new Map<string, ArrayBuffer>();
  const caches: CachesLike = { open: async () => ({ match: async (k: string) => (guardado.has(k) ? { arrayBuffer: async () => guardado.get(k)!.slice(0) } : undefined), put: async (k: string, r: unknown) => { guardado.set(k, await (r as Response).arrayBuffer()); } }) };
  const crear = (cuerpo: Uint8Array) => crearTienda({ origen: "http://mundo", caches, fetch: (async (u: string) => (new URL(u).pathname === "/manifiesto.json" ? new Response(JSON.stringify(manifiesto)) : new Response(cuerpo as unknown as BodyInit))) as unknown as typeof fetch });
  return { crear, guardado, ruta };
}

test("page store: the ORIGINAL a browser kept from before the lighter copy existed is accepted (its sha256 is the url's); anything else is still refused", async () => {
  const original = new Uint8Array(6000).map((_, i) => (i * 13) % 241), copia = new Uint8Array(2500).map((_, i) => (i * 5) % 239);
  const w = mundoConCopia(original, copia);
  // the manifest says the copy's sha256 (as the server does today); the HTTP cache of the browser answers the url with the original
  const t = w.crear(original);
  const b = await t.leer(`http://mundo${w.ruta}`);
  assert.deepEqual(new Uint8Array(b!), original, "the page gets the original and draws it");
  assert.equal(t.estadisticas().rechazados, 0); assert.equal(t.estadisticas().descargados, 1);
  assert.deepEqual([...w.guardado.keys()], [`https://activos.invalid/${sha(original)}`], "kept under ITS sha256, not under the manifest's");
  // and the copy itself, when the url answers it, is kept under its own, as before
  const w2 = mundoConCopia(original, copia); const t2 = w2.crear(copia);
  assert.deepEqual(new Uint8Array((await t2.leer(`http://mundo${w2.ruta}`))!), copia);
  assert.deepEqual([...w2.guardado.keys()], [`https://activos.invalid/${sha(copia)}`]);
  // bytes that are neither the manifest's nor the url's: refused, nothing kept
  const w3 = mundoConCopia(original, copia); const otros = original.slice(); otros[7] ^= 1;
  await assert.rejects(() => w3.crear(otros).leer(`http://mundo${w3.ruta}`), (e: unknown) => e instanceof HashFalso && /no coincide/.test((e as Error).message));
  assert.equal(w3.guardado.size, 0);
  // a level of detail is not «the file its url names»: the model's bytes there are wrong and refused
  const w4 = mundoConCopia(original, copia, `/a/${sha(original)}.lod1.glb`);
  await assert.rejects(() => w4.crear(original).leer(`http://mundo${w4.ruta}`), HashFalso);
  assert.equal(w4.guardado.size, 0);
});

test("server: an upload still waiting for its lighter copy is not sent as immutable for a year; the copy, and an original that stays as it is, are", async () => {
  const dir = tmp("p9-inmutable-"), glb = await colina(), h = sha(glb);
  writeFileSync(join(dir, `${h}.glb`), glb);
  const pedir = (a: Activos, path: string) => { const ch: Buffer[] = []; let est = 0, cab: Record<string, string> = {}; const res = { writeHead(s: number, x: Record<string, string>) { est = s; cab = x; }, write(x: Buffer) { ch.push(Buffer.from(x)); }, end(x?: Buffer | string) { if (x) ch.push(Buffer.from(x)); }, on() { return this; }, once() { return this; }, emit() { return true; } };
    a.servir(path, res as never, false); return new Promise<{ est: number; cab: Record<string, string>; cuerpo: Buffer }>((ok) => setTimeout(() => ok({ est, cab, cuerpo: Buffer.concat(ch) }), 150)); };
  const a = new Activos(null, dir), c = new ColaOptimizar(a, () => {}, true);
  c.pedir(h, "glb"); // queued, not made yet
  const antes = await pedir(a, `/a/${h}.glb`);
  assert.equal(antes.est, 200); assert.equal(antes.cab["x-optimizado"], undefined); assert.deepEqual(antes.cuerpo, Buffer.from(glb), "still the original");
  assert.match(antes.cab["cache-control"], /max-age=300/); assert.doesNotMatch(antes.cab["cache-control"], /immutable/, "a copy is coming: the url will answer other bytes");
  await c.esperar();
  const despues = await pedir(a, `/a/${h}.glb`);
  assert.equal(despues.cab["x-optimizado"], "meshopt"); assert.match(despues.cab["cache-control"], /immutable/);
  await c.parar();
  // an optimiser that is off (MOTOR_OPTIMIZAR=no) or has nothing to make: the original is final
  const dir2 = tmp("p9-inmutable2-"); writeFileSync(join(dir2, `${h}.glb`), glb);
  const a2 = new Activos(null, dir2), c2 = new ColaOptimizar(a2, () => {}, false); c2.pedir(h, "glb");
  const sin = await pedir(a2, `/a/${h}.glb`);
  assert.match(sin.cab["cache-control"], /immutable/); assert.equal(sin.cab["x-optimizado"], undefined);
  await c2.parar();
});

test("page store: with no manifest (older server) or no Cache API, nothing breaks", async () => {
  const sin = crearTienda({ origen: "http://mundo", fetch: (async () => new Response("no", { status: 404 })) as unknown as typeof fetch, caches: null });
  assert.equal(await sin.leer("http://mundo/a/x.glb"), null); assert.equal(sin.manifiesto(), null); assert.deepEqual(sin.totales(), { arranque: 0, fondo: 0, perezoso: 0 });
  const a = new Uint8Array(100).map((_, i) => i), w = mundoFalso({ "/a/x.glb": a });
  const t = crearTienda({ origen: "http://mundo", fetch: w.fetchFalso, caches: null });
  assert.deepEqual(new Uint8Array((await t.leer("http://mundo/a/x.glb"))!), a);
  assert.equal(leerManifiesto({ schema: "otra" }), null);
  assert.equal(await sha256(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("loading screen: the count of pieces is the same with or without bytes; the bytes read «3,2 de 8,1 MB»", () => {
  assert.equal(textoPiezas({ listas: 3, total: 5 }, "es"), "3 de 5 piezas");
  assert.equal(textoPiezas({ listas: 3, total: 5, bytes: { listos: 3.2 * 1048576, total: 8.1 * 1048576 } }, "es"), "3 de 5 piezas · 3,2 de 8,1 MB");
  assert.equal(textoBytes(99, 0, "es"), ""); assert.equal(textoBytes(20 * 1048576, 10 * 1048576, "es"), "10 de 10 MB", "never more than the total");
  // H13: a far thing (rank 2) is not counted whether it loads whole or as a level: the screen's total does not move
  const cerca = { key: "o1", distancia2: 30 ** 2, loaded: true, failed: false }, lejos = { key: "o2", distancia2: 300 ** 2, loaded: false, failed: false };
  assert.deepEqual(contarPiezas([cerca, lejos]), { total: 1, listas: 1, fallidas: 0 });
  assert.deepEqual(contarPiezas([cerca, { ...lejos, loaded: true }]), { total: 1, listas: 1, fallidas: 0 });
});

test("levels in the page: whole model near, level 1 from the near limit, level 2 far; the whole one comes back before it counts as near", () => {
  assert.equal(nivelParaCargar(10, 2), 0); assert.equal(nivelParaCargar(LEJOS_M, 2), 0);
  assert.equal(nivelParaCargar(LEJOS_M + 1, 2), 1); assert.equal(nivelParaCargar(LOD2_M + 1, 2), 2);
  assert.equal(nivelParaCargar(LOD2_M + 1, 1), 1, "only one level made: the lightest there is"); assert.equal(nivelParaCargar(500, 0), 0, "none made: the whole model");
  assert.equal(debeMejorar(200, 2), false); assert.equal(debeMejorar(LEJOS_M - 11, 1), true); assert.equal(debeMejorar(LEJOS_M - 9, 1), false); assert.equal(debeMejorar(1, 0), false);
  assert.equal(ficheroDeNivel("abc.glb", 2), "abc.lod2.glb"); assert.equal(ficheroDeNivel("abc.glb", 0), "abc.glb");
});

test("levels before the page knows where you stand: never the whole model; position near → whole, far → level; no upgrade loop without a position", () => {
  assert.notEqual(nivelParaCargar(null, 2), 0, "no position: not the whole model"); assert.equal(nivelParaCargar(null, 2), 2, "the lightest level");
  assert.equal(nivelParaCargar(null, 1), 1, "one level made: that one"); assert.equal(nivelParaCargar(NaN, 2), 2, "a non-finite distance is unknown too");
  assert.equal(nivelParaCargar(null, 0), 0, "no levels made: the whole model, as before");
  assert.equal(nivelParaCargar(5, 2), 0, "position known, near: the whole model"); assert.equal(nivelParaCargar(0, 2), 0, "standing on it is a real 0, still whole");
  assert.equal(nivelParaCargar(LEJOS_M + 1, 2), 1); assert.equal(nivelParaCargar(LOD2_M + 1, 2), 2, "position known, far: a level");
  assert.equal(debeMejorar(null, 2), false, "no position: a level is not 'near' (it would swap to the whole model at once)");
  assert.equal(debeMejorar(5, 2), true, "the first snapshot says it is near: swap to the whole model");
  assert.equal(debeMejorar(LOD2_M + 1, 2), false, "the first snapshot says it is far: keep the level");
  // loading screen: a thing drawn from a level is a loaded piece, and the later swap keeps it loaded (index.ts keeps `loaded` while `mejorando`)
  const p = { key: "a", distancia2: 0, loaded: true, failed: false };
  assert.deepEqual(contarPiezas([p]), { total: 1, listas: 1, fallidas: 0 });
});

test("over a real server: upload a heavy model, place it, /manifiesto.json lists it with its levels and hashes that match what /a/ sends", async () => {
  const dir = tmp("m16-srv-"), datos = tmp("m16-datos-"), log: string[] = [];
  const glb = await colina(), h = sha(glb);
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, construir: "todos", subidas: dir, datos, features: [crearObjetos()], log: (l) => log.push(l) });
  const base = `http://127.0.0.1:${srv.port}`;
  try {
    assert.equal((await fetch(`${base}/manifiesto.json`)).status, 200, "an empty zone has a manifest too");
    assert.equal((await fetch(`${base}/a/${h}.glb`, { method: "PUT", body: glb as BodyInit, headers: { authorization: `Bearer ${BILLETE}`, "x-nombre-fichero": "colina.glb" } })).status, 201);
    assert.ok(await espera(async () => (await fetch(`${base}/a/${h}.lod2.glb`)).status === 200), `levels made: ${log.join(" | ")}`);
    let token: string | null = BILLETE;
    const t = webSocketClient(`ws://127.0.0.1:${srv.port}`), cli = crearCliente();
    const s = new ClientSession(t, { features: [cli.part as ClientPart], identity: { load: () => token, save: (x) => { token = x; } } });
    await t.opened;
    assert.ok(await espera(() => !!s.who && cli.constructor.estado.puede));
    s.features.send("objetos", "colocar", { modelo: h, x: 400, z: 0, nombre: "Colina", decorado: false });
    assert.ok(await espera(() => s.features.stateOf("objetos").size > 0));
    t.close();
    const r = await fetch(`${base}/manifiesto.json`), m = await r.json() as { ficheros: { ruta: string; sha256: string; bytes: number; clase: string; lods?: number }[]; total: { bytes: number } };
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.deepEqual(m.ficheros.map((f) => f.ruta), [`/a/${h}.glb`, `/a/${h}.lod1.glb`, `/a/${h}.lod2.glb`]);
    assert.equal(m.ficheros[0].clase, "fondo"); assert.equal(m.ficheros[0].lods, 2);
    for (const f of m.ficheros) { // what the manifest promises is what the server sends
      const cuerpo = new Uint8Array(await (await fetch(`${base}${f.ruta}`, { headers: { "accept-encoding": "identity" } })).arrayBuffer());
      assert.equal(sha(cuerpo), f.sha256, f.ruta); assert.equal(cuerpo.length, f.bytes, f.ruta);
    }
    assert.ok(m.ficheros[1].bytes < m.ficheros[0].bytes * 2 && m.ficheros[2].bytes <= m.ficheros[1].bytes, "levels are not heavier than the model");
    assert.ok(srv.inst && readFileSync(join(dir, "hashes.json"), "utf8").includes(m.ficheros[0].sha256), "the hash cache is on disk beside the uploads");
  } finally { await srv.close(); }
});

test("page store: the loading bar adds up the picture copy of the page's tier, and the original where that copy is not made", async () => {
  const f = (ruta: string, bytes: number, clase: string, copiasPx?: Record<string, number>) => ({ ruta, sha256: "a".repeat(64), bytes, clase, tipo: "png", ...(copiasPx ? { copiasPx } : {}) });
  const manifiesto = { schema: "numinia-engine/manifiesto@1", zona: "principal", origenes: ["/"], total: { ficheros: 3, bytes: 5000 }, clases: { arranque: { ficheros: 2, bytes: 4000 }, fondo: { ficheros: 1, bytes: 1000 }, perezoso: { ficheros: 0, bytes: 0 } },
    ficheros: [f("/a/1.png", 3000, "arranque", { "1024": 400, "512": 100 }), f("/a/2.glb", 1000, "arranque"), f("/a/3.jpg", 1000, "fondo", { "512": 50 })] };
  const fetchFalso = (async () => new Response(JSON.stringify(manifiesto))) as unknown as typeof fetch;
  const t = crearTienda({ origen: "http://mundo", fetch: fetchFalso, caches: null });
  await t.listo;
  assert.deepEqual(t.totales(), { arranque: 4000, fondo: 1000, perezoso: 0 }, "no tier given: what the manifest says");
  assert.deepEqual(t.totales(1024), { arranque: 1400, fondo: 1000, perezoso: 0 }, "1024: the first picture's copy; the third has none at 1024 and counts whole");
  assert.deepEqual(t.totales(512), { arranque: 1100, fondo: 50, perezoso: 0 });
  assert.deepEqual(t.totales(2048), { arranque: 4000, fondo: 1000, perezoso: 0 }, "a tier with no copy made: the originals");
});
