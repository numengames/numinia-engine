// IA2: the MCP bridge tool `hablar` — an AI that speaks with a voice. Two layers of proof:
//  1. a bridge with a stub body and a fake clock (no sockets, no waiting): frames well formed, paced 20 ms apart (never above 50/s),
//     the 20 s cap, one utterance at a time (a new one cuts the old), the written twin always sent first, markup said as plain text,
//     no speech engine = documented fallback, a failing engine does not lose the line;
//  2. the real bridge in an in-memory world with a real instance: a person within the radius receives the frames the server forwards
//     (codec 2, 320 bytes, sequence +1 each), a person 60 m away receives nothing, and the server drops none of them.
// No model, no network, no speech engine (a sine wave stands in for it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { VOZ_MULAW, VOZ_RADIO_M, VOZ_TRAMAS_S, VOZ_TRAMA_MAX, deMulaw, loopbackPair } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { HABLAR_MAX_S, HABLAR_TRAMAS_S, TRAMA_MUESTRAS, VOZ_HZ, aPcm16, pcmDeSalida, textoPlano, tramasMulaw } from "../packages/agent/src/voz-ia.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const seno = (segundos: number, hz = 440): Int16Array => Int16Array.from({ length: Math.round(segundos * VOZ_HZ) }, (_, i) => Math.round(8000 * Math.sin((2 * Math.PI * hz * i) / VOZ_HZ)));

// ---------- layer 1: a stub body and a fake clock ----------
type Envio = { codec: number; trama: Uint8Array; ms: number };
function montarFalso(o: { voz?: (t: string) => Promise<Int16Array | Float32Array>; sacudida?: (ms: number) => number; estado?: "activa" | "dormida" } = {}) {
  const reloj = { t: 1_000_000 };
  const chat: { texto: string; canal: string; ms: number }[] = [], voz: Envio[] = [], pedidos: string[] = [];
  const cuerpo = {
    nombre: `Ada${MARCA_IA}`, dentro: () => true,
    decir: (texto: string, canal: string) => { chat.push({ texto, canal, ms: reloj.t }); return { ok: true as const }; },
    s: { sendVoice: (codec: number, trama: Uint8Array) => { voz.push({ codec, trama, ms: reloj.t }); return true; } },
  };
  const puente = new PuenteMundo({
    url: "ws://127.0.0.1:1/ws", id: "ada", firmar: () => "billete", ahora: () => reloj.t,
    dormir: async (ms) => { reloj.t += ms + (o.sacudida?.(ms) ?? 0); await new Promise((r) => setImmediate(r)); },
    ...(o.voz ? { voz: async (t: string) => { pedidos.push(t); return o.voz!(t); } } : {}),
  });
  (puente as unknown as { cuerpo: unknown }).cuerpo = cuerpo;
  if (o.estado) puente.estado = o.estado;
  const hablar = (a: Record<string, unknown>) => puente.herramientas().find((h) => h.name === "hablar")!.ejecutar(a) as Promise<string>;
  return { puente, reloj, chat, voz, pedidos, hablar };
}
const separaciones = (v: Envio[]) => v.slice(1).map((e, i) => e.ms - v[i].ms);
const maxPorSegundo = (v: Envio[]) => Math.max(0, ...v.map((e, i) => v.filter((x, j) => j >= i && x.ms - e.ms < 1000).length));

test("`hablar` is listed after `decir`, with Spanish text, an annotation like its neighbours and the same input as `decir`", async () => {
  const m = montarFalso();
  const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => m.puente.herramientas() });
  const r = (await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/list" })) as { result: { tools: { name: string; description: string; inputSchema: { required: string[]; properties: Record<string, { maxLength?: number }> }; annotations: Record<string, unknown> }[] } };
  const nombres = r.result.tools.map((t) => t.name), h = r.result.tools.find((t) => t.name === "hablar")!;
  assert.equal(nombres[nombres.indexOf("decir") + 1], "hablar");
  assert.deepEqual(h.inputSchema.required, ["texto"]);
  assert.equal(h.inputSchema.properties.texto.maxLength, 190);
  assert.deepEqual(h.annotations, { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
  assert.match(h.description, /CON VOZ/);
  assert.match(h.description, new RegExp(`${HABLAR_MAX_S} s`));
});

test("no speech engine: `hablar` is `decir` and says so (the line goes out once, nothing is sent as voice)", async () => {
  const m = montarFalso();
  const t = await m.hablar({ texto: "Hola a todos" });
  assert.deepEqual(m.chat.map((c) => [c.texto, c.canal]), [["Hola a todos", "cerca"]]);
  assert.equal(m.voz.length, 0);
  assert.match(t, /solo escrito: este puente no tiene motor de voz/);
  assert.match(t, /--voz-cmd/);
  await m.hablar({ texto: "A la zona", canal: "zona" });
  assert.equal(m.chat[1].canal, "zona");
});

test("with a speech engine: the written line goes first, then 1 s of speech is 50 well-formed µ-law frames, 20 ms apart, never above 50 a second", async () => {
  const pcm = seno(1);
  const m = montarFalso({ voz: async () => pcm });
  const t = await m.hablar({ texto: "Hola, bienvenidos" });
  assert.match(t, /Dicho \(cerca\), con voz \(1 s\)\./);
  assert.equal(m.chat.length, 1);
  assert.equal(m.voz.length, 50);
  assert.ok(m.chat[0].ms <= m.voz[0].ms, "the written twin is first");
  for (const e of m.voz) { assert.equal(e.codec, VOZ_MULAW); assert.equal(e.trama.length, TRAMA_MUESTRAS); assert.ok(e.trama.length <= VOZ_TRAMA_MAX); }
  // the audio is the engine's: decoding the frames gives the samples back within µ-law's error
  const vuelta = m.voz.flatMap((e) => [...e.trama].map(deMulaw));
  assert.equal(vuelta.length, pcm.length);
  for (let i = 0; i < pcm.length; i += 37) assert.ok(Math.abs(vuelta[i] - pcm[i]) <= Math.max(16, Math.abs(pcm[i]) * 0.04), `sample ${i}`);
  assert.deepEqual([...new Set(separaciones(m.voz))], [20], "one frame every 20 ms exactly");
  assert.ok(maxPorSegundo(m.voz) <= HABLAR_TRAMAS_S && HABLAR_TRAMAS_S <= VOZ_TRAMAS_S, "50 a second, below the server's cap");
});

test("the last frame is padded with µ-law silence; Float32 PCM is accepted and clamped", async () => {
  const flotante = Float32Array.from({ length: 800 }, (_, i) => (i % 2 ? 2 : -2)); // 50 ms, out of range on purpose
  const m = montarFalso({ voz: async () => flotante });
  await m.hablar({ texto: "uno" });
  assert.equal(m.voz.length, 3, "800 samples = 2.5 frames → 3");
  assert.deepEqual([...m.voz[2].trama.subarray(160)].filter((b) => b !== 0xff), [], "the tail is silence (0xff = µ-law zero)");
  assert.ok(Math.abs(deMulaw(m.voz[0].trama[1])) > 30000 && Math.abs(deMulaw(m.voz[0].trama[1])) <= 32124, "clamped to full scale, not wrapped");
  assert.deepEqual([...aPcm16(Float32Array.of(1, -1, 0, NaN, 0.5))], [32767, -32767, 0, 0, 16384]);
});

test("the cap: a 30 s utterance sends exactly 20 s (1 000 frames), says so, and the written line is whole", async () => {
  const m = montarFalso({ voz: async () => seno(30) });
  const texto = "x".repeat(190);
  const t = await m.hablar({ texto });
  assert.equal(HABLAR_MAX_S, 20);
  assert.equal(m.voz.length, HABLAR_MAX_S * HABLAR_TRAMAS_S);
  assert.match(t, /Eran más de 20 s: el resto no se dijo/);
  assert.equal(m.chat[0].texto, texto);
  assert.ok(maxPorSegundo(m.voz) <= 50);
  const c = tramasMulaw(seno(25));
  assert.deepEqual([c.tramas.length, c.cortada, c.segundos], [1000, true, 20]);
  assert.equal(tramasMulaw(seno(2)).cortada, false);
});

test("a late timer never turns into a burst: after a stall the frames slip, still ≥ 20 ms apart", async () => {
  let n = 0;
  const m = montarFalso({ voz: async () => seno(1), sacudida: () => (++n % 7 === 0 ? 130 : n % 3) });
  await m.hablar({ texto: "con retraso" });
  assert.equal(m.voz.length, 50);
  assert.ok(Math.min(...separaciones(m.voz)) >= 20, `smallest gap ${Math.min(...separaciones(m.voz))} ms`);
  assert.ok(maxPorSegundo(m.voz) <= 50);
});

test("one utterance at a time: a second `hablar` cuts the first, which says so; frames never overlap and the second is whole", async () => {
  const m = montarFalso({ voz: async (t) => seno(t === "primera" ? 2 : 0.5) });
  const primera = m.hablar({ texto: "primera" });
  for (let i = 0; i < 400 && m.voz.length < 10; i++) await new Promise((r) => setImmediate(r));
  assert.ok(m.voz.length >= 10 && m.voz.length < 100, `the first is in the air (${m.voz.length} frames)`);
  const segunda = await m.hablar({ texto: "segunda" });
  const texto1 = await primera;
  assert.match(texto1, /la cortaron a los/);
  assert.match(segunda, /con voz \(0\.5 s\)/);
  assert.deepEqual(m.chat.map((c) => c.texto), ["primera", "segunda"], "both written lines are there");
  assert.ok(m.voz.length < 100 + 25 && m.voz.length > 25, `first cut short + 25 frames of the second (${m.voz.length})`);
  assert.ok(Math.min(...separaciones(m.voz)) >= 20, "one voice at a time: never two frames closer than 20 ms");
});

test("leaving the world or stopping the bridge cuts the voice too", async () => {
  const m = montarFalso({ voz: async () => seno(2) });
  const p = m.hablar({ texto: "me voy" });
  for (let i = 0; i < 400 && m.voz.length < 5; i++) await new Promise((r) => setImmediate(r));
  m.puente.parar();
  assert.match(await p, /la cortaron/);
  assert.ok(m.voz.length < 100);
});

test("text with markup is written and spoken as plain text; a command and an empty line are refused before anything is sent", async () => {
  const m = montarFalso({ voz: async () => seno(0.1) });
  await m.hablar({ texto: "**Hola** <b>mundo</b> [la guía](https://ejemplo.org/x) `ya` <script>alert(1)</script> 3 < 5" });
  assert.equal(m.chat[0].texto, "Hola mundo la guía ya alert(1) 3 < 5");
  assert.deepEqual(m.pedidos, [m.chat[0].texto]);
  assert.equal(textoPlano("# Título\n> cita\n_énfasis_ y ~~nada~~"), "Título cita énfasis y nada");
  await assert.rejects(m.hablar({ texto: "/dueño clave" }), /Las órdenes/);
  await assert.rejects(m.hablar({ texto: "<br>  " }), /nada que decir/);
  assert.equal(m.chat.length, 1);
});

test("a speech engine that fails or returns nothing does not lose the line: it is written and the AI is told", async () => {
  const roto = montarFalso({ voz: async () => { throw new Error("no encuentro piper"); } });
  assert.match(await roto.hablar({ texto: "hola" }), /solo escrito: el motor de voz falló \(no encuentro piper\)/);
  assert.equal(roto.chat.length, 1);
  const mudo = montarFalso({ voz: async () => new Int16Array(0) });
  assert.match(await mudo.hablar({ texto: "hola" }), /no devolvió sonido/);
  assert.equal(mudo.chat.length, 1);
  assert.equal(mudo.voz.length, 0);
});

test("asleep (organization mode) it obeys the same rule as `decir`: nothing is said or sounded unless someone called it", async () => {
  const m = montarFalso({ voz: async () => seno(0.1), estado: "dormida" });
  await assert.rejects(m.hablar({ texto: "hola" }), /Estoy dormida/);
  assert.equal(m.chat.length + m.voz.length, 0);
});

test("a speech command's output is read as raw s16le or as a WAV (16 kHz, float, stereo, 8/32/48 kHz converted); anything else says what to change", () => {
  const wav = (o: { hz?: number; canales?: number; bits?: 16 | 32; datos: ArrayBuffer; tam?: number }) => {
    const { hz = 16000, canales = 1, bits = 16, datos } = o, b = new Uint8Array(44 + datos.byteLength), dv = new DataView(b.buffer);
    b.set([...("RIFF")].map((c) => c.charCodeAt(0)), 0); dv.setUint32(4, 36 + datos.byteLength, true); b.set([...("WAVEfmt ")].map((c) => c.charCodeAt(0)), 8);
    dv.setUint32(16, 16, true); dv.setUint16(20, bits === 32 ? 3 : 1, true); dv.setUint16(22, canales, true); dv.setUint32(24, hz, true); dv.setUint32(28, hz * canales * bits / 8, true); dv.setUint16(32, canales * bits / 8, true); dv.setUint16(34, bits, true);
    b.set([...("data")].map((c) => c.charCodeAt(0)), 36); dv.setUint32(40, o.tam ?? datos.byteLength, true); b.set(new Uint8Array(datos), 44);
    return b;
  };
  const s16 = Int16Array.of(100, -200, 300, -400);
  assert.deepEqual([...(pcmDeSalida(new Uint8Array(s16.buffer)) as { pcm: Int16Array }).pcm], [100, -200, 300, -400], "raw s16le");
  assert.deepEqual([...(pcmDeSalida(wav({ datos: s16.buffer })) as { pcm: Int16Array }).pcm], [100, -200, 300, -400]);
  assert.deepEqual([...(pcmDeSalida(wav({ datos: s16.buffer, tam: 0xffffffff })) as { pcm: Int16Array }).pcm], [100, -200, 300, -400], "a streamed WAV says an impossible size");
  assert.deepEqual([...(pcmDeSalida(wav({ datos: Float32Array.of(0.25, -0.25).buffer, bits: 32 })) as { pcm: Int16Array }).pcm], [8192, -8192]);
  assert.deepEqual([...(pcmDeSalida(wav({ datos: Int16Array.of(100, 300, -100, -300).buffer, canales: 2 })) as { pcm: Int16Array }).pcm], [200, -200], "stereo averaged");
  assert.equal((pcmDeSalida(wav({ datos: new Int16Array(480).buffer, hz: 48000 })) as { pcm: Int16Array }).pcm.length, 160, "48 kHz → 16 kHz");
  assert.equal((pcmDeSalida(wav({ datos: new Int16Array(80).buffer, hz: 8000 })) as { pcm: Int16Array }).pcm.length, 160, "8 kHz → 16 kHz");
  assert.match((pcmDeSalida(wav({ datos: s16.buffer, hz: 22050 })) as { error: string }).error, /22050 Hz: el puente necesita 16 000 Hz/);
  assert.match((pcmDeSalida(wav({ datos: new Uint8Array(8).buffer, bits: 16, canales: 0 })) as { error: string }).error, /canales/);
});

// ---------- layer 2: the real bridge in an in-memory world with a real instance ----------
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

test("the server forwards the AI's voice: a person within the radius hears every frame in order (codec 2, 320 bytes, seq +1), one 60 m away hears nothing, none dropped", { timeout: 40_000 }, async () => {
  const SUB = "ia-a_hablar", PASE = `cabecera.${b64({ kind: "agent", state: "activa" })}.firma`;
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer], identitySign: signer("una-clave-de-invitados-larga"), log: () => {},
    credencial: (_e, pase) => (pase === PASE ? { id: SUB, nombre: `Ada${MARCA_IA}`, ia: true } : null) });
  const motor = setInterval(() => inst.tick(), 10);
  let cerrar = (_: { code: number; reason: string }) => {};
  const abrir = () => {
    const [servidor, cliente] = loopbackPair();
    inst.connect(servidor, 0);
    const bombeo = setInterval(() => cliente.flush(), 10);
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => cliente.send(b, r), onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => { clearInterval(bombeo); cerrar({ code: 1000, reason: "" }); } };
  };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ nombre: "La Torre" })) as typeof fetch;
  const segundos = 0.5; // 25 frames: real time, so the whole test stays short
  const puente = new PuenteMundo({ url: "wss://torre.numinia.world/ws", id: "ada", pedirPase: async () => ({ ok: true as const, pase: PASE, exp: Math.floor(Date.now() / 1000) + 600 }), mundo: "torre", abrir, log: () => {}, voz: async () => seno(segundos) });
  const cierres: (() => void)[] = [];
  try {
    puente.arrancar();
    for (let i = 0; i < 400 && !(puente.cuerpo?.nombre && puente.cuerpo.dentro()); i++) await espera(20);
    assert.ok(puente.cuerpo?.dentro(), "the AI is in the world");
    const ai = puente.cuerpo!.entidad;
    const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
    poner(ai, 0, 0);
    const oyente = async (n: number, x: number, z: number) => {
      const t = inst.join(1 + n), chat = crearCliente(), s = new ClientSession(t, { features: [chat.part], identity: keeper() });
      const tramas: { entidad: number; codec: number; seq: number; n: number }[] = [];
      s.onVoice = (v) => tramas.push({ entidad: v.entidad, codec: v.codec, seq: v.seq, n: v.trama.length });
      const bombeo = setInterval(() => t.flush(), 10); cierres.push(() => clearInterval(bombeo));
      for (let i = 0; i < 200 && (s.entity < 0 || !s.who); i++) await espera(10);
      poner(s.entity, x, z);
      return { s, tramas, chat };
    };
    const cerca = await oyente(0, 8, 0), lejos = await oyente(1, 60, 0);
    assert.ok(8 < VOZ_RADIO_M && 60 > VOZ_RADIO_M);
    for (let i = 0; i < 200 && !puente.cuerpo!.s.remotePositions().some((r) => r.id === cerca.s.entity); i++) await espera(20);
    await espera(300); // the server's area of interest settles
    const dicho = await puente.herramientas().find((h) => h.name === "hablar")!.ejecutar({ texto: "Hola, estoy aquí" });
    assert.match(String(dicho), /con voz \(0\.5 s\)/);
    await espera(300);
    assert.equal(cerca.tramas.length, 25, `all 25 frames reached the person within the radius (got ${cerca.tramas.length})`);
    assert.ok(cerca.tramas.every((t) => t.entidad === ai && t.codec === VOZ_MULAW && t.n === TRAMA_MUESTRAS));
    assert.deepEqual(cerca.tramas.slice(1).map((t, i) => (t.seq - cerca.tramas[i].seq) & 0xffff), Array(24).fill(1), "sequence +1 each, in order");
    assert.equal(lejos.tramas.length, 0, "nothing for the person 60 m away");
    assert.equal(inst.vozStats.recibidas, 25);
    assert.equal(inst.vozStats.descartadas, 0, "the server dropped none: the pacing is inside its cap");
    // the written twin reached the person's chat too
    assert.ok(cerca.chat.chat.lineas.some((l) => l.texto === "Hola, estoy aquí" && l.quien === ai), "the bubble/chat line reached the person too");
  } finally {
    for (const c of cierres) c();
    puente.parar(); clearInterval(motor); globalThis.fetch = fetchReal;
  }
});
