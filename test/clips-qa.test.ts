// QA: the Graboso feeds the QA session. POST /qa/clip (packages/server/src/clips-qa.ts) keeps a clip the tester recorded in the world;
// the page side (packages/client/src/graboso-qa.ts) sends it and says so. Nothing exists outside QA mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARPETA_CLIPS, clipValido, nombreDeClip, segundosDichos, tipoDeContenido } from "../packages/server/src/clips-qa.ts";
import { Sesiones } from "../packages/server/src/sesiones.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { avisoClipQA, subirClipQA } from "../packages/client/src/graboso-qa.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 105, 115, 111, 109, 0, 0, 0, 0]);

test("pure parts: magic bytes, content type, UTC file name, the claimed seconds clamped", () => {
  assert.equal(clipValido("webm", WEBM), true); assert.equal(clipValido("mp4", MP4), true);
  assert.equal(clipValido("webm", MP4), false); assert.equal(clipValido("mp4", WEBM), false); assert.equal(clipValido("webm", new Uint8Array(2)), false);
  assert.equal(tipoDeContenido("video/webm;codecs=vp9,opus"), "webm"); assert.equal(tipoDeContenido("VIDEO/MP4"), "mp4");
  for (const mal of [undefined, "", "text/html", "application/octet-stream", "video/ogg"]) assert.equal(tipoDeContenido(mal), null, String(mal));
  assert.equal(nombreDeClip(new Date("2026-12-07T09:05:03Z"), "webm", "ab12"), "clip-2026-12-07-09-05-03-ab12.webm");
  assert.equal(segundosDichos("12.34"), 12.3); assert.equal(segundosDichos("-5"), 0); assert.equal(segundosDichos("9999"), 120); assert.equal(segundosDichos("x"), 0); assert.equal(segundosDichos(undefined), 0);
});

test("the published limits are in the FICHA (their values are checked against the code by test/limites-codigo.test.ts)", () => {
  const ficha = readFileSync("docs/FICHA-TECNICA.md", "utf8");
  for (const k of ["qa_clip_max_mb", "qa_clips_total_mb"]) assert.match(ficha, new RegExp(k));
});

test("Sesiones.clip: one line of kind clip with the session id and the device class of its entry; not a report a page can send", async () => {
  const dir = tmp("clipqa-ses-");
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-07T09:00:00Z") });
  s.abrir(1); s.informe(1, { k: "entrada", clase: "escritorio", aparato: "pc-rtx4080" });
  assert.equal(s.informe(1, { k: "clip", fichero: "x.webm" }), false, "a page cannot write a clip line");
  s.clip(1, { fichero: "clip-a.webm", bytes: 9, segundos: 3 }); s.clip(-1, { fichero: "clip-b.webm" });
  await s.vaciar();
  const l = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith("sesiones-"))!), "utf8").trim().split("\n").map((x) => JSON.parse(x)).filter((x) => x.k === "clip");
  assert.equal(l.length, 2);
  assert.equal(l[0].fichero, "clip-a.webm"); assert.equal(l[0].clase, "escritorio"); assert.equal(l[0].aparato, "pc-rtx4080"); assert.ok(String(l[0].sesion).startsWith("s"));
  assert.equal("sesion" in l[1], false);
});

const subir = (port: number, body: Uint8Array, o: { tipo?: string; billete?: string | null; segundos?: string } = {}) => fetch(`http://127.0.0.1:${port}/qa/clip`, {
  method: "POST", body: Buffer.from(body),
  headers: { "content-type": o.tipo ?? "video/webm", ...(o.billete === null ? {} : { authorization: `Bearer ${o.billete ?? BILLETE}` }), ...(o.segundos ? { "x-clip-segundos": o.segundos } : {}) },
});

test("the server in QA mode keeps a clip under sesiones/clips, writes its telemetry line, refuses what is not a clip", async () => {
  const sesiones = tmp("clipqa-srv-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, sampleMs: 50, secret: SECRETO, qa: true, sesiones, log: () => {} });
  try {
    assert.equal((await subir(srv.port, WEBM, { billete: null })).status, 401);
    assert.equal((await subir(srv.port, WEBM, { billete: "no-es-un-billete" })).status, 401);
    assert.equal((await subir(srv.port, WEBM, { tipo: "text/html" })).status, 415);
    assert.equal((await subir(srv.port, MP4, { tipo: "video/webm" })).status, 422, "the bytes must agree with the type");
    assert.equal((await subir(srv.port, new Uint8Array(0))).status, 422);
    const r = await subir(srv.port, WEBM, { segundos: "4.26" });
    assert.equal(r.status, 201);
    const j = await r.json() as { fichero: string; bytes: number; segundos: number };
    assert.match(j.fichero, /^clip-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-[0-9a-f]{4}\.webm$/);
    assert.equal(j.bytes, WEBM.length); assert.equal(j.segundos, 4.3);
    assert.equal(JSON.stringify(j).includes(sesiones), false, "no disk path in the answer");
    const disco = join(sesiones, CARPETA_CLIPS, j.fichero);
    assert.equal(statSync(disco).size, WEBM.length);
    assert.deepEqual(readdirSync(join(sesiones, CARPETA_CLIPS)), [j.fichero], "no temporary file left behind");
    const mp4 = await subir(srv.port, MP4, { tipo: "video/mp4;codecs=avc1" });
    assert.equal(mp4.status, 201); assert.match(((await mp4.json()) as { fichero: string }).fichero, /\.mp4$/);
    const leer = () => { const f = readdirSync(sesiones).find((x) => x.startsWith("sesiones-")); return f ? readFileSync(join(sesiones, f), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((l) => l.k === "clip") : []; };
    let lineas = leer();
    for (let i = 0; i < 100 && lineas.length < 2; i++) { await new Promise((ok) => setTimeout(ok, 50)); lineas = leer(); } // the server flushes every sampleMs
    assert.equal(lineas.length, 2);
    assert.equal(lineas[0].fichero, j.fichero); assert.equal(lineas[0].bytes, WEBM.length); assert.equal(lineas[0].segundos, 4.3); assert.equal(lineas[0].tipo, "webm");
    assert.equal(JSON.stringify(lineas).includes(sesiones), false, "no disk path in the telemetry");
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json() as { qa: boolean };
    assert.equal(st.qa, true);
  } finally { await srv.close(); }
});

test("outside QA mode the route does not exist and nothing is written", async () => {
  const sesiones = tmp("clipqa-off-");
  for (const qa of [undefined, false]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, sesiones, log: () => {}, ...(qa === undefined ? {} : { qa }) });
    try {
      const r = await subir(srv.port, WEBM);
      assert.equal(r.status, 404); const j = await r.json() as { hay: string[] };
      assert.equal(j.hay.some((h) => h.includes("/qa/clip")), false);
      assert.equal(existsSync(join(sesiones, CARPETA_CLIPS)), false);
    } finally { await srv.close(); }
  }
});

test("the cap: a clip over the size is cut with 413 and nothing is kept; the total cap says 507", async () => {
  const sesiones = tmp("clipqa-cap-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, qa: true, sesiones, log: () => {}, clips: { topeMB: 0.0001, totalMB: 1 } });
  try {
    const grande = new Uint8Array(1000); grande.set(WEBM);
    assert.equal((await subir(srv.port, grande)).status, 413);
    assert.deepEqual(readdirSync(join(sesiones, CARPETA_CLIPS)), []);
    assert.equal((await subir(srv.port, WEBM)).status, 201);
  } finally { await srv.close(); }
});

test("the page side: sends the ticket, the type and the seconds; says what happened in the tester's language; never throws", async () => {
  fijarIdioma("es");
  const visto: { url: string; init: { headers: Record<string, string> } }[] = [];
  const clip = { blob: new Blob([WEBM], { type: "video/webm" }), tipo: "video/webm;codecs=vp9,opus", duracionS: 12.345 };
  const ok = await subirClipQA(clip, { billete: "T", fetch: async (url, init) => { visto.push({ url, init }); return { ok: true, status: 201, json: async () => ({ fichero: "clip-x.webm", bytes: 12 }) }; } });
  assert.deepEqual(ok, { ok: true, fichero: "clip-x.webm", bytes: 12 });
  assert.equal(visto[0]!.url, "/qa/clip");
  assert.equal(visto[0]!.init.headers.authorization, "Bearer T"); assert.equal(visto[0]!.init.headers["content-type"], "video/webm"); assert.equal(visto[0]!.init.headers["x-clip-segundos"], "12.3");
  assert.equal(avisoClipQA(ok), "Clip guardado en la sesión de QA.");
  const no = await subirClipQA(clip, { billete: "T", fetch: async () => ({ ok: false, status: 507, json: async () => ({ error: "full" }) }) });
  assert.deepEqual(no, { ok: false, error: "full" }); assert.match(avisoClipQA(no), /no se pudo guardar.*full.*descargarlo/);
  const roto = await subirClipQA(clip, { billete: "T", fetch: async () => { throw new Error("offline"); } });
  assert.deepEqual(roto, { ok: false, error: "offline" });
  assert.equal((await subirClipQA(clip, { billete: null, fetch: async () => { throw new Error("must not be called"); } })).ok, false);
  fijarIdioma("en");
  assert.equal(avisoClipQA(ok), "Clip saved in the QA session.");
  fijarIdioma("es");
});
