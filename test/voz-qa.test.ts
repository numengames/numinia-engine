// QA voice: the tester's voice kept by the server in pieces. POST /qa/voz (packages/server/src/voz-qa.ts) keeps one finished audio piece,
// the page side (packages/client/src/voz-qa.ts) cuts, names and sends them. Nothing exists outside QA mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARPETA_VOZ, VOZ_QA_INICIO_MAX_MS, VOZ_QA_MAX_MB, VOZ_QA_TOTAL_MB, inicioAcotado, nombreDeVoz, tipoDeVoz, vozValida } from "../packages/server/src/voz-qa.ts";
import { Sesiones } from "../packages/server/src/sesiones.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";
import { FORMATOS_VOZ, VOZ_COLA_MAX, VOZ_TROZO_S, cabecerasVoz, crearVozQA, elegirFormatoVoz, subirVozQA, textoPastilla, tipoParaServidor, type EstadoVoz, type GrabadorVoz, type OpcionesControlVoz, type ResultadoVozQA, type TrozoVoz } from "../packages/client/src/voz-qa.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]);
const OGG = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 2, 0, 0, 0, 0, 0, 0]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 105, 115, 111, 109, 0, 0, 0, 0]);

test("pure server parts: magic bytes, content type, the start bounded, the UTC name with milliseconds", () => {
  assert.equal(vozValida("webm", WEBM), true); assert.equal(vozValida("ogg", OGG), true); assert.equal(vozValida("mp4", MP4), true);
  assert.equal(vozValida("webm", OGG), false); assert.equal(vozValida("ogg", WEBM), false); assert.equal(vozValida("mp4", WEBM), false); assert.equal(vozValida("webm", new Uint8Array(2)), false);
  assert.equal(tipoDeVoz("audio/webm;codecs=opus"), "webm"); assert.equal(tipoDeVoz("AUDIO/OGG"), "ogg"); assert.equal(tipoDeVoz("audio/mp4"), "mp4");
  for (const mal of [undefined, "", "text/html", "video/webm", "video/mp4", "audio/mpeg", "application/octet-stream"]) assert.equal(tipoDeVoz(mal), null, String(mal));
  const R = Date.parse("2026-12-07T09:05:30.500Z");
  assert.equal(inicioAcotado(String(R - 31_000), R, 30), R - 31_000, "a believable claim is kept");
  assert.equal(inicioAcotado(String(R), R, 30), R, "now is not the future");
  assert.equal(inicioAcotado(String(R + 1), R, 30), R - 30_000, "the future is not believed: arrival − seconds");
  assert.equal(inicioAcotado(String(R - VOZ_QA_INICIO_MAX_MS - 1), R, 12.5), R - 12_500, "too old: arrival − seconds");
  assert.equal(inicioAcotado(String(R - VOZ_QA_INICIO_MAX_MS), R, 30), R - VOZ_QA_INICIO_MAX_MS, "the edge is kept");
  for (const mal of [undefined, "", "x", "NaN", "-5", ["ab"]]) assert.equal(inicioAcotado(mal, R, 30), R - 30_000, String(mal));
  assert.equal(nombreDeVoz(Date.parse("2026-12-07T09:05:03.042Z"), "webm", "ab12"), "voz-2026-12-07-09-05-03-042-ab12.webm");
  assert.equal(nombreDeVoz(Date.parse("2026-12-07T23:59:59.999Z"), "ogg", "ff00"), "voz-2026-12-07-23-59-59-999-ff00.ogg");
});

test("the published limits are in the FICHA (their values are checked against the code by test/limites-codigo.test.ts)", () => {
  const ficha = readFileSync("docs/FICHA-TECNICA.md", "utf8");
  for (const k of ["qa_voz_trozo_max_mb", "qa_voz_total_mb"]) assert.match(ficha, new RegExp(k));
  assert.equal(VOZ_QA_MAX_MB, 8); assert.equal(VOZ_QA_TOTAL_MB, 1024);
});

test("Sesiones.voz: one line of kind voz with the session id and the device class of its entry; not a report a page can send", async () => {
  const dir = tmp("vozqa-ses-");
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-07T09:00:00Z") });
  s.abrir(1); s.informe(1, { k: "entrada", clase: "escritorio", aparato: "pc-rtx4080" });
  assert.equal(s.informe(1, { k: "voz", fichero: "x.webm" }), false, "a page cannot write a voz line");
  s.voz(1, { fichero: "voz-a.webm", bytes: 9, segundos: 3 }); s.voz(-1, { fichero: "voz-b.webm" });
  await s.vaciar();
  const l = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith("sesiones-"))!), "utf8").trim().split("\n").map((x) => JSON.parse(x)).filter((x) => x.k === "voz");
  assert.equal(l.length, 2);
  assert.equal(l[0].fichero, "voz-a.webm"); assert.equal(l[0].clase, "escritorio"); assert.equal(l[0].aparato, "pc-rtx4080"); assert.ok(String(l[0].sesion).startsWith("s"));
  assert.equal("sesion" in l[1], false);
});

type Subida = { tipo?: string; billete?: string | null; segundos?: string; inicio?: string };
const subir = (port: number, body: Uint8Array, o: Subida = {}) => fetch(`http://127.0.0.1:${port}/qa/voz`, {
  method: "POST", body: Buffer.from(body),
  headers: { "content-type": o.tipo ?? "audio/webm", ...(o.billete === null ? {} : { authorization: `Bearer ${o.billete ?? BILLETE}` }), ...(o.segundos ? { "x-voz-segundos": o.segundos } : {}), ...(o.inicio ? { "x-voz-inicio": o.inicio } : {}) },
});

test("the server in QA mode keeps a voice piece named by its start time, writes its telemetry line, refuses what is not audio", async () => {
  const sesiones = tmp("vozqa-srv-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, sampleMs: 50, secret: SECRETO, qa: true, sesiones, log: () => {} });
  try {
    assert.equal((await subir(srv.port, WEBM, { billete: null })).status, 401);
    assert.equal((await subir(srv.port, WEBM, { billete: "no-es-un-billete" })).status, 401);
    assert.equal((await subir(srv.port, WEBM, { tipo: "text/html" })).status, 415);
    assert.equal((await subir(srv.port, WEBM, { tipo: "video/webm" })).status, 415, "a video type is not a voice piece");
    assert.equal((await subir(srv.port, MP4, { tipo: "audio/webm" })).status, 422, "the bytes must agree with the type");
    assert.equal((await subir(srv.port, WEBM, { tipo: "audio/ogg" })).status, 422);
    assert.equal((await subir(srv.port, new Uint8Array(0))).status, 422);
    const inicio = Date.now() - 31_007;
    const r = await subir(srv.port, WEBM, { segundos: "30.26", inicio: String(inicio) });
    assert.equal(r.status, 201);
    const j = await r.json() as { fichero: string; bytes: number; segundos: number; inicio: string };
    assert.equal(j.fichero.startsWith(nombreDeVoz(inicio, "webm", "").slice(0, -5)), true, `named by the start time: ${j.fichero}`);
    assert.match(j.fichero, /^voz-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}-[0-9a-f]{4}\.webm$/);
    assert.equal(j.bytes, WEBM.length); assert.equal(j.segundos, 30.3); assert.equal(j.inicio, new Date(inicio).toISOString());
    assert.equal(JSON.stringify(j).includes(sesiones), false, "no disk path in the answer");
    assert.equal(statSync(join(sesiones, CARPETA_VOZ, j.fichero)).size, WEBM.length);
    assert.deepEqual(readdirSync(join(sesiones, CARPETA_VOZ)), [j.fichero], "no temporary file left behind");
    // a claim from the future, and a missing one: the arrival minus the seconds
    const antes = Date.now();
    const f = await subir(srv.port, OGG, { tipo: "audio/ogg;codecs=opus", segundos: "20", inicio: String(antes + 3_600_000) });
    assert.equal(f.status, 201);
    const jf = await f.json() as { fichero: string; inicio: string };
    assert.match(jf.fichero, /\.ogg$/);
    const t = Date.parse(jf.inicio); assert.ok(t >= antes - 20_000 - 50 && t <= Date.now() - 20_000 + 50, `the future is not believed (${jf.inicio})`);
    const m = await subir(srv.port, MP4, { tipo: "audio/mp4" });
    assert.equal(m.status, 201); assert.match(((await m.json()) as { fichero: string }).fichero, /\.mp4$/);
    const leer = () => { const x = readdirSync(sesiones).find((y) => y.startsWith("sesiones-")); return x ? readFileSync(join(sesiones, x), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((l) => l.k === "voz") : []; };
    let lineas = leer();
    for (let i = 0; i < 100 && lineas.length < 3; i++) { await new Promise((ok) => setTimeout(ok, 50)); lineas = leer(); } // the server flushes every sampleMs
    assert.equal(lineas.length, 3);
    assert.equal(lineas[0].fichero, j.fichero); assert.equal(lineas[0].bytes, WEBM.length); assert.equal(lineas[0].segundos, 30.3); assert.equal(lineas[0].tipo, "webm"); assert.equal(lineas[0].inicio, j.inicio);
    assert.equal(JSON.stringify(lineas).includes(sesiones), false, "no disk path in the telemetry");
    assert.equal(JSON.stringify(lineas).includes("127.0.0.1"), false, "no address in the telemetry");
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json() as { qa: boolean };
    assert.equal(st.qa, true);
    const nada = await (await fetch(`http://127.0.0.1:${srv.port}/no-existe`)).json() as { hay: string[] };
    assert.ok(nada.hay.includes("POST /qa/voz (modo QA)"), "the 404 lists the route in QA mode");
  } finally { await srv.close(); }
});

test("outside QA mode the route does not exist and nothing is written", async () => {
  const sesiones = tmp("vozqa-off-");
  for (const qa of [undefined, false]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, sesiones, log: () => {}, ...(qa === undefined ? {} : { qa }) });
    try {
      const r = await subir(srv.port, WEBM);
      assert.equal(r.status, 404); const j = await r.json() as { hay: string[] };
      assert.equal(j.hay.some((h) => h.includes("/qa/voz")), false);
      assert.equal(existsSync(join(sesiones, CARPETA_VOZ)), false);
    } finally { await srv.close(); }
  }
});

test("the cap: a piece over the size is cut with 413 and nothing is kept; the total cap says 507", async () => {
  const sesiones = tmp("vozqa-cap-");
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, qa: true, sesiones, log: () => {}, vozQA: { topeMB: 0.0001, totalMB: 0.00002 } });
  try {
    const grande = new Uint8Array(1000); grande.set(WEBM);
    assert.equal((await subir(srv.port, grande)).status, 413);
    assert.deepEqual(readdirSync(join(sesiones, CARPETA_VOZ)), []);
    assert.equal((await subir(srv.port, WEBM)).status, 201); // 12 bytes of the 20 allowed
    assert.equal((await subir(srv.port, WEBM)).status, 507);
    assert.equal(readdirSync(join(sesiones, CARPETA_VOZ)).length, 1);
  } finally { await srv.close(); }
});

test("a server with a sessions folder that already holds voice counts it toward the total after a restart", async () => {
  const sesiones = tmp("vozqa-reinicio-");
  const a = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, qa: true, sesiones, log: () => {}, vozQA: { totalMB: 0.00002 } });
  try { assert.equal((await subir(a.port, WEBM)).status, 201); } finally { await a.close(); }
  const b = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, qa: true, sesiones, log: () => {}, vozQA: { totalMB: 0.00002 } });
  try { assert.equal((await subir(b.port, WEBM)).status, 507); } finally { await b.close(); }
});

// ---- the page side ----

const trozo = (o: Partial<TrozoVoz> = {}): TrozoVoz => ({ blob: new Blob([WEBM], { type: "audio/webm" }), tipo: "audio/webm;codecs=opus", inicioMs: 1_765_099_503_042.4, duracionS: 30.04, ...o });

test("page pure parts: the format asked of the recorder, the content type, the headers", () => {
  assert.equal(elegirFormatoVoz(() => true), FORMATOS_VOZ[0]);
  assert.equal(elegirFormatoVoz((t) => t === "audio/mp4"), "audio/mp4");
  assert.equal(elegirFormatoVoz((t) => t.startsWith("audio/ogg")), "audio/ogg;codecs=opus");
  assert.equal(elegirFormatoVoz(() => false), "");
  assert.equal(elegirFormatoVoz(() => { throw new Error("no"); }), "");
  assert.equal(tipoParaServidor("audio/webm;codecs=opus"), "audio/webm"); assert.equal(tipoParaServidor("video/webm"), "audio/webm"); assert.equal(tipoParaServidor(""), "audio/webm");
  assert.equal(tipoParaServidor("audio/ogg; codecs=opus"), "audio/ogg"); assert.equal(tipoParaServidor("audio/mp4;codecs=mp4a.40.2"), "audio/mp4");
  assert.equal(VOZ_TROZO_S, 30);
  const h = cabecerasVoz(trozo(), "T");
  assert.deepEqual(h, { authorization: "Bearer T", "content-type": "audio/webm", "x-voz-inicio": "1765099503042", "x-voz-segundos": "30" });
});

test("page upload: sends ticket, type, start and seconds; one retry after a failure; no retry when the server said no; never throws", async () => {
  fijarIdioma("es");
  const visto: { url: string; init: { headers: Record<string, string>; keepalive?: boolean } }[] = [];
  const ok = await subirVozQA(trozo(), { billete: "T", fetch: async (url, init) => { visto.push({ url, init }); return { ok: true, status: 201, json: async () => ({ fichero: "voz-x.webm", bytes: 12 }) }; } });
  assert.deepEqual(ok, { ok: true, fichero: "voz-x.webm", bytes: 12 });
  assert.equal(visto[0]!.url, "/qa/voz"); assert.equal(visto[0]!.init.headers["x-voz-inicio"], "1765099503042"); assert.equal(visto[0]!.init.keepalive, undefined);
  await subirVozQA(trozo(), { billete: "T", alIrse: true, fetch: async (url, init) => { visto.push({ url, init }); return { ok: true, status: 201, json: async () => ({ fichero: "v", bytes: 1 }) }; } });
  assert.equal(visto[1]!.init.keepalive, true, "a small piece leaving the page asks for keepalive");
  // fails once, then works
  let n = 0; const esperas: number[] = [];
  const luego = await subirVozQA(trozo(), { billete: "T", esperar: async (ms) => { esperas.push(ms); }, fetch: async () => { n++; if (n === 1) throw new Error("offline"); return { ok: true, status: 201, json: async () => ({ fichero: "voz-y.webm" }) }; } });
  assert.equal(luego.ok, true); assert.equal(n, 2); assert.equal(esperas.length, 1);
  // fails twice: said, not thrown
  n = 0;
  const dos = await subirVozQA(trozo(), { billete: "T", esperar: async () => {}, fetch: async () => { n++; return { ok: false, status: 503, json: async () => ({ error: "busy" }) }; } });
  assert.deepEqual(dos, { ok: false, error: "busy", status: 503 }); assert.equal(n, 2);
  // 4xx: no second try
  n = 0;
  const cuatro = await subirVozQA(trozo(), { billete: "T", esperar: async () => {}, fetch: async () => { n++; return { ok: false, status: 401, json: async () => ({ error: "ticket" }) }; } });
  assert.equal(cuatro.ok, false); assert.equal(n, 1);
  assert.equal((await subirVozQA(trozo(), { billete: null, fetch: async () => { throw new Error("must not be called"); } })).ok, false);
});

// a controller driven by fakes
function banco(o: { micro?: boolean; activa?: () => boolean; fallaSubir?: boolean } = {}) {
  let t = 1_000_000, cuantos = 0; const timers: { ms: number; fn: () => void; vivo: boolean }[] = [];
  const subidos: TrozoVoz[] = [], estados: EstadoVoz[] = [], consola: string[] = [], soltados: number[] = [];
  const pidio = { n: 0 }; let vivo = true; const descartados: number[] = [], alIrse: boolean[] = [];
  const opts: OpcionesControlVoz = {
    activa: o.activa ?? (() => true),
    pedirMicro: async () => { pidio.n++; return o.micro === false ? null : ({ id: `m${pidio.n}` } as unknown as MediaStream); },
    soltarMicro: () => { soltados.push(t); },
    vivo: () => vivo,
    grabador: (): GrabadorVoz => { const id = ++cuantos; const dato = () => ({ blob: new Blob([WEBM, new Uint8Array([id])], { type: "audio/webm" }), tipo: "audio/webm;codecs=opus" }); return { empezar() {}, parar: async () => dato(), instantanea: dato, descartar() { descartados.push(id); } }; },
    subir: async (tr, irse): Promise<ResultadoVozQA> => { if (o.fallaSubir) return { ok: false, error: "boom" }; subidos.push(tr); alIrse.push(irse); return { ok: true, fichero: `v${subidos.length}`, bytes: tr.blob.size }; },
    ahora: () => t,
    cada: (ms, fn) => { const x = { ms, fn, vivo: true }; timers.push(x); return () => { x.vivo = false; }; },
    alCambiar: (e) => estados.push(e), consola: (l) => consola.push(l),
  };
  const c = crearVozQA(opts);
  const pasar = async (s: number) => { t += s * 1000; for (const x of timers) if (x.vivo) x.fn(); await c.vaciar(); };
  return { c, descartados, alIrse, subidos, estados, consola, pidio, soltados, timers, pasar, avanzar: (s: number) => { t += s * 1000; }, matarMicro: () => { vivo = false; } };
}

test("controller: nothing happens before a gesture; the first gesture asks once and records; later gestures do nothing", async () => {
  const b = banco();
  assert.equal(b.c.estado.fase, "espera"); assert.equal(b.pidio.n, 0);
  await b.c.gesto(); await b.c.gesto(); await b.c.gesto();
  assert.equal(b.pidio.n, 1); assert.equal(b.c.estado.fase, "grabando");
  assert.deepEqual(b.estados.map((e) => e.fase), ["pidiendo", "grabando"]);
  assert.equal(b.timers.length, 1); assert.equal(b.timers[0]!.ms, 30_000);
});

test("controller: QA off → the gesture does not even ask for the microphone", async () => {
  const b = banco({ activa: () => false });
  await b.c.gesto();
  assert.equal(b.pidio.n, 0); assert.equal(b.c.estado.fase, "espera");
});

test("controller: a piece every 30 s, each with its own start time and length, sent in order", async () => {
  const b = banco();
  await b.c.gesto();
  await b.pasar(30); await b.pasar(30);
  assert.equal(b.subidos.length, 2);
  assert.deepEqual(b.subidos.map((s) => s.inicioMs), [1_000_000, 1_030_000], "each piece starts where the last one ended");
  assert.deepEqual(b.subidos.map((s) => s.duracionS), [30, 30]);
  assert.equal(b.c.estado.fase, "grabando"); assert.equal(b.pidio.n, 1, "the microphone is asked once");
  assert.equal(b.c.estado.subidos, 2);
});

test("controller: hidden closes and sends the piece in progress and goes on; going away sends it and lets the microphone go", async () => {
  const b = banco();
  await b.c.gesto(); b.avanzar(12);
  await b.c.ocultar(); await b.c.vaciar();
  assert.equal(b.subidos.length, 1); assert.equal(b.subidos[0]!.duracionS, 12); assert.equal(b.c.estado.fase, "grabando");
  b.avanzar(5);
  void b.c.ocultar(true); // not awaited: a page going away does not wait for anything
  assert.equal(b.c.estado.fase, "pausa", "decided at once"); assert.equal(b.soltados.length, 1, "the microphone is let go at once"); assert.deepEqual(b.descartados, [2]);
  await b.c.vaciar();
  assert.equal(b.subidos.length, 2); assert.equal(b.subidos[1]!.duracionS, 5); assert.deepEqual(b.alIrse, [false, true], "the last one is sent as the page leaves (keepalive)");
  assert.equal(b.timers[0]!.vivo, false, "no timer left running");
});

test("controller: a microphone the browser took away while hidden is asked for again on return", async () => {
  const b = banco();
  await b.c.gesto();
  b.matarMicro(); await b.c.volver();
  assert.equal(b.pidio.n, 2); assert.equal(b.c.estado.fase, "grabando");
});

test("controller: the pill pauses and resumes; the paused piece is kept; resuming asks again for the microphone", async () => {
  const b = banco();
  await b.c.gesto(); b.avanzar(7);
  await b.c.alternar();
  assert.equal(b.c.estado.fase, "pausa"); await b.c.vaciar(); assert.equal(b.subidos.length, 1); assert.equal(b.subidos[0]!.duracionS, 7); assert.equal(b.soltados.length, 1);
  await b.c.gesto(); assert.equal(b.c.estado.fase, "pausa", "a plain gesture does not resume what the tester paused");
  await b.c.alternar();
  assert.equal(b.c.estado.fase, "grabando"); assert.equal(b.pidio.n, 2);
});

test("controller: denied microphone → «no microphone», it does not insist, the pill can try again", async () => {
  const b = banco({ micro: false });
  await b.c.gesto(); await b.c.gesto(); await b.c.gesto();
  assert.equal(b.c.estado.fase, "sin-micro"); assert.equal(b.pidio.n, 1);
  assert.ok(b.consola.some((l) => l.startsWith("[qa]")));
  assert.equal(b.subidos.length, 0);
  await b.c.alternar(); assert.equal(b.pidio.n, 2, "tapping the pill is the tester asking again");
});

test("controller: QA switched off while recording → the last piece is kept and recording stops at the next cut", async () => {
  let activa = true;
  const b = banco({ activa: () => activa });
  await b.c.gesto(); await b.pasar(30);
  activa = false; await b.pasar(30);
  assert.equal(b.c.estado.fase, "apagada"); assert.equal(b.subidos.length, 2);
  await b.pasar(30); assert.equal(b.subidos.length, 2, "nothing more records");
});

test("controller: a failing upload is said in the console with [qa] and counted; the queue is bounded", async () => {
  const b = banco({ fallaSubir: true });
  await b.c.gesto(); await b.pasar(30);
  assert.equal(b.c.estado.fallados, 1); assert.ok(b.consola.some((l) => l.startsWith("[qa] voice piece not saved: boom")));
  assert.equal(b.c.estado.fase, "grabando", "a failing server does not stop the recording");
  assert.ok(VOZ_COLA_MAX >= 10);
});

test("the pill's words in both languages, nothing when not showing", () => {
  fijarIdioma("es");
  assert.equal(textoPastilla("grabando"), "● Voz QA"); assert.equal(textoPastilla("pausa"), "‖ Voz QA en pausa"); assert.equal(textoPastilla("sin-micro"), "Voz QA: sin micrófono");
  assert.equal(textoPastilla("espera"), ""); assert.equal(textoPastilla("apagada"), "");
  fijarIdioma("en");
  assert.equal(textoPastilla("grabando"), "● QA voice"); assert.equal(textoPastilla("pausa"), "‖ QA voice paused"); assert.equal(textoPastilla("sin-micro"), "QA voice: no microphone");
  fijarIdioma("es");
});
