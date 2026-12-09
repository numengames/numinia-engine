// U1R: reconnecting when the socket drops. The policy (backoff, which closes are final, giving up), the transport that swaps sockets under one
// session (fake sockets, fake clock), the session starting over on a second WELCOME, the server letting go of the old avatar of a person who came
// back, and the whole thing over a real server and real sockets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { ESPERA_BASE_MS, ESPERA_TOPE_MS, INTENTOS_MAX, Reconexion, cierreSinVuelta, esperaDelIntento, transporteReconectable } from "../packages/client/src/reconexion.ts";
import type { ClienteCrudo, EstadoConexion } from "../packages/client/src/reconexion.ts";
import { CIERRE_LLENO, CIERRE_REEMPLAZO, CIERRE_ROLES, CIERRE_SILENCIO, MSG, conReanudar, esReanudar, loopbackPair, webSocketClient } from "../packages/net/src/index.ts";
import { defineFeature, serverPart, clientPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { startServer } from "../packages/server/src/server.ts";

const tick = () => new Promise<void>((r) => setImmediate(r));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- the policy ----------

test("backoff: doubles from the base to the cap, jittered to between half and the whole of it", () => {
  assert.equal(esperaDelIntento(1, 0.999999), ESPERA_BASE_MS);
  assert.equal(esperaDelIntento(1, 0), ESPERA_BASE_MS / 2);
  assert.equal(esperaDelIntento(2, 0.999999), ESPERA_BASE_MS * 2);
  assert.equal(esperaDelIntento(3, 0.999999), ESPERA_BASE_MS * 4);
  for (let n = 1; n <= 40; n++) {
    const techo = Math.min(ESPERA_TOPE_MS, ESPERA_BASE_MS * 2 ** (n - 1));
    for (const azar of [0, 0.25, 0.5, 0.75, 0.999999]) { const ms = esperaDelIntento(n, azar); assert.ok(ms >= techo / 2 - 1 && ms <= techo, `n=${n} azar=${azar} → ${ms}`); }
  }
  assert.equal(esperaDelIntento(30, 0.999999), ESPERA_TOPE_MS, "capped");
  assert.equal(esperaDelIntento(0, 0.5), esperaDelIntento(1, 0.5), "a nonsense attempt number is the first");
  assert.ok(esperaDelIntento(5, 0.2) !== esperaDelIntento(5, 0.8), "two pages do not retry at the same instant");
});

test("policy: a page that never heard the server does not «reconnect»; roles and replacement closes are final; the rest wait; too many failures give up; Retry starts over", () => {
  const nuevo = () => new Reconexion(() => 0.999999);
  assert.deepEqual(nuevo().cerrado(1006), { accion: "fin" }, "never joined: the first failure is the page's «cannot reach the server»");
  const p = nuevo(); p.oido();
  assert.deepEqual(p.cerrado(CIERRE_ROLES), { accion: "fin" });
  assert.deepEqual(p.cerrado(CIERRE_REEMPLAZO), { accion: "fin" });
  assert.ok(cierreSinVuelta(CIERRE_ROLES) && cierreSinVuelta(CIERRE_REEMPLAZO) && !cierreSinVuelta(CIERRE_SILENCIO) && !cierreSinVuelta(CIERRE_LLENO) && !cierreSinVuelta(1006));
  assert.equal(p.estado, "conectada", "a final close is not a reconnection state");
  for (const code of [1006, 1001, CIERRE_SILENCIO, CIERRE_LLENO]) { const q = nuevo(); q.oido(); const d = q.cerrado(code); assert.equal(d.accion, "esperar", String(code)); }
  const q = nuevo(); q.oido();
  const esperas: number[] = [];
  for (let i = 0; i < INTENTOS_MAX; i++) { const d = q.cerrado(1006); assert.equal(d.accion, "esperar"); if (d.accion === "esperar") { assert.equal(d.intento, i + 1); esperas.push(d.ms); } }
  assert.equal(q.estado, "reconectando");
  assert.deepEqual(q.cerrado(1006), { accion: "rendirse" });
  assert.equal(q.estado, "caida");
  assert.ok(esperas.every((m, i) => i === 0 || m >= esperas[i - 1]), "never shorter than the one before");
  assert.ok(esperas.reduce((a, b) => a + b, 0) < 120_000 && esperas.reduce((a, b) => a + b, 0) > 20_000, `about a minute of trying (${esperas.reduce((a, b) => a + b, 0)} ms)`);
  q.reintentar(); assert.equal(q.intento, 0); assert.equal(q.estado, "reconectando");
  assert.equal(q.cerrado(1006).accion, "esperar", "after Retry the cycle is whole again");
  q.oido(); assert.equal(q.intento, 0); assert.equal(q.estado, "conectada");
});

test("the reanudar parameter: set on any address, read by the server, absent on a plain one", () => {
  assert.equal(conReanudar("ws://h:8790"), "ws://h:8790/?reanudar=1");
  assert.equal(conReanudar("wss://h/ws"), "wss://h/ws?reanudar=1");
  assert.equal(conReanudar("ws://h/ws?enlace=dardos"), "ws://h/ws?enlace=dardos&reanudar=1");
  assert.equal(esReanudar("/ws?reanudar=1"), true);
  assert.equal(esReanudar("/?a=b&reanudar=1"), true);
  assert.equal(esReanudar("/ws"), false); assert.equal(esReanudar("/ws?reanudar=0"), false); assert.equal(esReanudar(undefined), false);
});

// ---------- the transport, with fake sockets and a fake clock ----------

/** A socket we drive by hand. `abierto` = it can send; `llega` = a message from the server; `cae` = the socket closes. */
function falso(id: number) {
  const enviados: Uint8Array[] = []; let cb: ((b: Uint8Array) => void) | null = null; let cerrar!: (c: { code: number; reason: string }) => void;
  let abrir!: () => void, fallar!: (e: Error) => void;
  const raw = {
    id, enviados, abierto: false, sentBytes: 0, cerradaPorLaPagina: false,
    opened: new Promise<void>((ok, ko) => { abrir = ok; fallar = ko; }),
    closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }),
    send(b: Uint8Array) { if (raw.abierto) { enviados.push(b); raw.sentBytes += b.length; } },
    onMessage(f: (b: Uint8Array) => void) { cb = f; },
    close() { raw.cerradaPorLaPagina = true; raw.abierto = false; cerrar({ code: 1000, reason: "" }); },
    abre() { raw.abierto = true; abrir(); }, llega(b: Uint8Array) { cb?.(b); },
    cae(code: number, reason = "") { raw.abierto = false; cerrar({ code, reason }); },
    noLlega() { fallar(new Error("cannot reach")); raw.cae(1006); },
  };
  return raw;
}
type Falso = ReturnType<typeof falso>;

function banco(opciones: { maximo?: number } = {}) {
  const socks: Falso[] = []; const pidios: boolean[] = [];
  const relojes: { ms: number; f: () => void; vivo: boolean }[] = [];
  const estados: [EstadoConexion, number][] = [];
  const t = transporteReconectable((reanuda) => { const s = falso(socks.length); socks.push(s); pidios.push(reanuda); return s as unknown as ClienteCrudo; },
    { azar: () => 0.999999, maximo: opciones.maximo, programar: (ms, f) => { const r = { ms, f, vivo: true }; relojes.push(r); return () => { r.vivo = false; }; } });
  t.alCambiar((e, n) => estados.push([e, n]));
  const recibidos: number[] = []; t.onMessage((b) => recibidos.push(b[0]));
  const pasa = () => { const r = relojes.filter((x) => x.vivo).pop(); assert.ok(r, "a retry is waiting"); r.vivo = false; r.f(); return r; };
  return { t, socks, pidios, relojes, estados, recibidos, pasa };
}
const msg = (tipo: number) => new Uint8Array([tipo, 0, 0, 0, 0]);

test("transport: a drop shows «reconectando», retries with growing pauses asking to resume, and the session never sees the socket change", async () => {
  const B = banco();
  const s0 = B.socks[0]; s0.abre(); s0.llega(msg(MSG.WELCOME)); await tick();
  assert.deepEqual(B.recibidos, [MSG.WELCOME]); assert.equal(B.t.estado, "conectada"); assert.deepEqual(B.estados, [], "the first join is not a change");
  B.t.send(new Uint8Array(10), false); assert.equal(B.t.sentBytes, 10);
  s0.cae(1006); await tick();
  assert.equal(B.t.estado, "reconectando"); assert.deepEqual(B.estados, [["reconectando", 1]]);
  B.t.send(new Uint8Array(7), false); assert.equal(B.t.sentBytes, 10, "nothing is sent into a closed socket");
  assert.equal(B.socks.length, 1, "it waits before trying again");
  const r1 = B.pasa(); assert.ok(r1.ms >= ESPERA_BASE_MS / 2 && r1.ms <= ESPERA_BASE_MS);
  assert.equal(B.socks.length, 2); assert.deepEqual(B.pidios, [false, true], "the second socket says it is the same person coming back");
  B.socks[1].noLlega(); await tick(); // the server is still down
  assert.deepEqual(B.estados.at(-1), ["reconectando", 2]);
  const r2 = B.pasa(); assert.ok(r2.ms > r1.ms * 1.5, `the pause grows (${r1.ms} → ${r2.ms})`);
  const s2 = B.socks[2]; s2.abre(); assert.equal(B.t.estado, "reconectando", "an open socket is not yet a joined one: it must be heard first");
  s2.llega(msg(MSG.WELCOME)); await tick();
  assert.equal(B.t.estado, "conectada"); assert.deepEqual(B.estados.at(-1), ["conectada", 0]);
  assert.deepEqual(B.recibidos, [MSG.WELCOME, MSG.WELCOME], "same listener, new socket");
  B.t.send(new Uint8Array(5), false); assert.equal(B.t.sentBytes, 15, "bytes sent keep adding up across sockets");
  B.socks[0].llega(msg(MSG.SNAPSHOT)); assert.equal(B.recibidos.length, 2, "a late message of the dead socket is ignored");
  assert.equal(B.t.estado, "conectada");
});

test("transport: after INTENTOS_MAX failures it gives up («caida») and only Retry tries again; a server that opens and closes at once never resets the count", async () => {
  const B = banco({ maximo: 3 });
  B.socks[0].abre(); B.socks[0].llega(msg(MSG.WELCOME)); B.socks[0].cae(1006); await tick();
  for (let i = 0; i < 3; i++) { B.pasa(); B.socks.at(-1)!.abre(); B.socks.at(-1)!.cae(CIERRE_LLENO, "lleno 3/3"); await tick(); } // open, then refused: not a join
  assert.equal(B.t.estado, "caida"); assert.deepEqual(B.estados.at(-1), ["caida", 4]);
  assert.equal(B.socks.length, 4);
  assert.equal(B.relojes.filter((x) => x.vivo).length, 0, "nothing more is scheduled");
  B.t.adelantar(); assert.equal(B.socks.length, 4, "nothing to hurry");
  B.t.reintentar(); assert.equal(B.socks.length, 5, "Retry tries at once");
  assert.deepEqual(B.estados.at(-1), ["reconectando", 0]);
  B.socks[4].abre(); B.socks[4].llega(msg(MSG.WELCOME)); await tick();
  assert.equal(B.t.estado, "conectada");
  B.t.reintentar(); assert.equal(B.socks.length, 5, "Retry does nothing when connected");
});

test("transport: «adelantar» skips the rest of the pause once; close() while waiting ends it for good; a final close resolves `closed` and nothing is retried", async () => {
  const B = banco();
  B.socks[0].abre(); B.socks[0].llega(msg(MSG.WELCOME)); B.socks[0].cae(1006); await tick();
  B.t.adelantar(); assert.equal(B.socks.length, 2, "the network came back: try now");
  B.t.adelantar(); assert.equal(B.socks.length, 2, "the pause is over: nothing to skip");
  B.socks[1].cae(1006); await tick(); assert.equal(B.relojes.filter((x) => x.vivo).length, 1);
  let cerro: { code: number } | null = null; void B.t.closed.then((c) => { cerro = c; });
  B.t.close(); await tick();
  assert.deepEqual(cerro, { code: 1000, reason: "cerrada" }); assert.equal(B.relojes.filter((x) => x.vivo).length, 0, "the pending retry is cancelled");
  assert.equal(B.socks.length, 2);

  const C = banco(); let fin: { code: number } | null = null; void C.t.closed.then((c) => { fin = c; });
  C.socks[0].abre(); C.socks[0].llega(msg(MSG.WELCOME)); C.socks[0].cae(CIERRE_ROLES, "fuera"); await tick();
  assert.equal(fin!.code, CIERRE_ROLES); assert.equal(C.socks.length, 1); assert.equal(C.relojes.length, 0);

  const D = banco(); let fin2: { code: number } | null = null; void D.t.closed.then((c) => { fin2 = c; });
  D.socks[0].noLlega(); await tick(); // the very first socket never reached the server
  assert.equal(fin2!.code, 1006); assert.equal(D.socks.length, 1, "no reconnection for a page that never joined: it says «cannot reach the server»");
  await assert.rejects(D.t.opened, /cannot reach/);

  const E = banco(); E.socks[0].abre(); E.socks[0].llega(msg(MSG.WELCOME)); await tick();
  let fin3: { code: number } | null = null; void E.t.closed.then((c) => { fin3 = c; });
  E.t.close(); await tick(); assert.equal(E.socks[0].cerradaPorLaPagina, true); assert.equal(fin3!.code, 1000); assert.equal(E.socks.length, 1, "closing yourself is not a drop");
});

test("transport: what arrives before the first listener waits (the newest snapshot only) and goes to it in order", () => {
  const socks: Falso[] = [];
  const t = transporteReconectable(() => { const s = falso(0); socks.push(s); return s as unknown as ClienteCrudo; });
  socks[0].abre(); socks[0].llega(msg(MSG.WELCOME)); socks[0].llega(msg(MSG.SNAPSHOT)); socks[0].llega(msg(MSG.CATALOG)); socks[0].llega(new Uint8Array([MSG.SNAPSHOT, 9]));
  const vistos: number[][] = []; t.onMessage((b) => vistos.push([...b].slice(0, 2)));
  assert.deepEqual(vistos.map((v) => v[0]), [MSG.WELCOME, MSG.CATALOG, MSG.SNAPSHOT]);
  assert.equal(vistos.at(-1)![1], 9, "the newer snapshot");
});

// ---------- the session over a world that keeps its state and forgets nobody ----------

const cosas = defineFeature({
  id: "cosas", version: 1, describe: "Things in the world (test of U1R).",
  state: { describe: "Each thing and its colour.", fields: { color: { kind: "int", min: 0, max: 9 } }, card: { role: "objeto", name: "Cosa {key}" } },
});
const secreto = signer("una-clave-de-prueba-larga-para-u1r");
const llavero = (): GuestKeeper & { token: string | null } => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };

function mundoConIdentidad() {
  let api!: ServerApi; const reemplazadas: number[] = [];
  const inst: Instance = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [serverPart(cosas, (a) => { api = a; })], identitySign: secreto, now: () => Date.parse("2026-12-05T12:00:00Z"),
    reemplazar: (e) => { reemplazadas.push(e); inst.disconnect(e); } }); // what the host does: closes that socket, whose close removes the avatar
  const pares: { s: ReturnType<typeof loopbackPair>[0]; c: ReturnType<typeof loopbackPair>[1] }[] = [];
  const crear = (reanuda: boolean): ClienteCrudo => {
    const [s, c] = loopbackPair(); inst.connect(s, undefined, undefined, undefined, reanuda); pares.push({ s, c });
    let cerrar!: (x: { code: number; reason: string }) => void;
    const closed = new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; });
    return Object.assign(c, { opened: Promise.resolve(), closed, close() { cerrar({ code: 1000, reason: "" }); }, cae: (code: number) => cerrar({ code, reason: "" }) }) as unknown as ClienteCrudo;
  };
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { for (const p of pares) p.s.flush(); inst.tick(); for (const p of pares) p.c.flush(); } };
  return { inst, api: () => api, crear, pump, pares, reemplazadas };
}

test("a person who comes back: same guest, new entity, the world starts over in their page, and the old avatar is gone from the server at once", async () => {
  const W = mundoConIdentidad();
  const mio = llavero(), cambios: [string, boolean][] = [];
  const esperas: (() => void)[] = [];
  const t = transporteReconectable(W.crear, { azar: () => 0.999999, programar: (_ms, f) => { esperas.push(f); return () => {}; } });
  const yo = new ClientSession(t, { identity: mio, features: [clientPart(cosas, (api) => api.state.onChange((k, v) => cambios.push([k, v !== undefined])))] });
  const otroT = W.inst.join(1); const otro = new ClientSession(otroT, { identity: llavero() }); // someone else, there all the time
  const pumpTodos = (n = 4) => { for (let i = 0; i < n; i++) { for (const p of W.pares) p.s.flush(); otroT.flush(); W.inst.tick(); for (const p of W.pares) p.c.flush(); otroT.flush(); } };
  W.api().state.set("a", { color: 1 }); W.api().state.set("b", { color: 2 });
  pumpTodos();
  assert.ok(yo.entity >= 0 && yo.who); const idAntes = yo.who!.id, entidadAntes = yo.entity;
  assert.deepEqual([...yo.features.stateOf("cosas").keys()].sort(), ["a", "b"]);
  assert.equal(W.inst.conns.length, 2);

  // the socket dies and the server has NOT noticed (its connection is still there: a ghost)
  (W.pares[0].c as unknown as { cae(c: number): void }).cae(1006); await tick();
  assert.equal(t.estado, "reconectando"); yo.desconectar(); assert.equal(yo.entity, -1, "no input is sent while cut off");
  W.api().state.delete("b"); W.api().state.set("c", { color: 3 }); // the world moves on while they are away
  assert.equal(W.inst.conns.length, 2, "the ghost is still there");
  assert.equal(esperas.length, 1); esperas[0](); // the pause is over: the new socket opens
  assert.equal(W.pares.length, 2, "a new connection was made");
  assert.equal(W.inst.conns.length, 3, "for a moment the server holds both: the ghost and the newcomer, who has not said who it is yet");
  pumpTodos(6);

  assert.equal(t.estado, "conectada");
  assert.equal(yo.who?.id, idAntes, "the same guest comes back");
  assert.deepEqual(W.reemplazadas, [entidadAntes], "the server asked its host to let go of the old connection of the same person");
  assert.equal(W.inst.conns.length, 2, "one avatar for them, not two");
  assert.equal(W.inst.conns.filter((c) => W.inst.who(c.entity)?.id === idAntes).length, 1);
  assert.ok(yo.entity >= 0 && yo.entity !== entidadAntes);
  assert.deepEqual([...yo.features.stateOf("cosas").keys()].sort(), ["a", "c"], "what was taken away while they were gone is gone from their page too");
  assert.ok(cambios.some(([k, hay]) => k === "b" && !hay), "the feature was told «b» is gone");
  assert.deepEqual(yo.remotePositions().map((r) => r.id), [otro.entity], "they see the other person, and no ghost of themselves");
  yo.tick(0, 0); pumpTodos(2); assert.ok(yo.stats.snapshots > 0, "and the input flows again");
});

test("two plain tabs of one guest coexist as ever; a connection that says it is coming back lets every older one of that guest go; another guest is never touched", () => {
  const W = mundoConIdentidad(); const k = llavero();
  const nuevaSesion = (reanuda: boolean, llave: GuestKeeper) => { const [s, c] = loopbackPair(); W.inst.connect(s, undefined, undefined, undefined, reanuda); const ses = new ClientSession(c, { identity: llave }); return { s, c, ses }; };
  const ps: { s: { flush(): void }; c: { flush(): void } }[] = [];
  const pump = () => { for (let i = 0; i < 4; i++) { for (const p of ps) p.s.flush(); W.inst.tick(); for (const p of ps) p.c.flush(); } };
  const a = nuevaSesion(false, k); ps.push(a); pump(); assert.ok(k.token && a.ses.who);
  const b = nuevaSesion(false, k); ps.push(b); pump();
  assert.equal(b.ses.who?.id, a.ses.who!.id); assert.equal(W.inst.conns.length, 2, "two tabs, two avatars, as ever"); assert.deepEqual(W.reemplazadas, []);
  const otra = nuevaSesion(true, llavero()); ps.push(otra); pump();
  assert.ok(otra.ses.who && otra.ses.who.id !== a.ses.who!.id); assert.deepEqual(W.reemplazadas, [], "a «returning» newcomer that is a different guest touches nobody");
  assert.equal(W.inst.conns.length, 3);
  const vuelve = nuevaSesion(true, k); ps.push(vuelve); pump();
  assert.equal(vuelve.ses.who?.id, a.ses.who!.id);
  assert.deepEqual([...W.reemplazadas].sort(), [a.ses.entity, b.ses.entity].sort(), "both older connections of that guest are let go");
  assert.equal(W.inst.conns.length, 2, "the other guest and the one who came back");
});

// ---------- a real server, real sockets ----------

const hasta = async (f: () => boolean, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error(`timeout waiting for ${f}`); await sleep(15); } };
const servidor = () => startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });

test("over a real server: the page's socket is cut, it comes back as the same guest, and the server never holds two avatars for it", async () => {
  const srv = await servidor();
  const url = `ws://127.0.0.1:${srv.port}/ws`; const mio = llavero();
  const crudos: ReturnType<typeof webSocketClient>[] = [], direcciones: string[] = [];
  try {
    const t = transporteReconectable((reanuda) => { const u = reanuda ? conReanudar(url) : url; direcciones.push(u); const w = webSocketClient(u); crudos.push(w); return w; }, { base: 20, tope: 60 });
    const estados: EstadoConexion[] = []; t.alCambiar((e) => estados.push(e));
    const yo = new ClientSession(t, { identity: mio });
    await hasta(() => yo.entity >= 0 && !!yo.who);
    const id = yo.who!.id;
    assert.equal(srv.metrics().conectados, 1);
    crudos[0].close(); // the connection is cut
    await hasta(() => crudos.length === 2 && t.estado === "conectada" && !!yo.who && yo.entity >= 0);
    assert.deepEqual(direcciones, [url, conReanudar(url)]);
    assert.equal(yo.who!.id, id, "the same guest");
    await hasta(() => srv.metrics().conectados === 1);
    assert.deepEqual(estados, ["reconectando", "conectada"]);
  } finally { await srv.close(); }
});

test("over a real server: a connection that says it is coming back closes the older ones of the same guest with CIERRE_REEMPLAZO, and the transport treats that as final", async () => {
  const srv = await servidor();
  const url = `ws://127.0.0.1:${srv.port}/ws`; const mio = llavero();
  try {
    const viejas: { w: ReturnType<typeof webSocketClient>; ses: ClientSession }[] = [];
    for (let i = 0; i < 2; i++) { const w = webSocketClient(url); const ses = new ClientSession(w, { identity: mio }); viejas.push({ w, ses }); await hasta(() => !!ses.who); } // one after the other: the second brings the first one's token
    assert.equal(viejas[1].ses.who!.id, viejas[0].ses.who!.id);
    await hasta(() => srv.metrics().conectados === 2);
    const cierres = viejas.map((v) => v.w.closed);
    const nueva = webSocketClient(conReanudar(url)); const ns = new ClientSession(nueva, { identity: mio });
    const codigos = (await Promise.all(cierres)).map((c) => c.code);
    assert.deepEqual(codigos, [CIERRE_REEMPLAZO, CIERRE_REEMPLAZO]);
    await hasta(() => !!ns.who && srv.metrics().conectados === 1);
    assert.equal(ns.who!.id, viejas[0].ses.who!.id);
    nueva.close();
  } finally { await srv.close(); }
});

test("over a real server: a server that goes away and comes back (same secret, same port): the page reconnects as the same guest", async () => {
  const guardado = process.env.MOTOR_SECRET; process.env.MOTOR_SECRET = "una-clave-de-prueba-muy-larga-u1r-0123456789";
  try {
    let srv = await servidor(); const port = srv.port; const url = `ws://127.0.0.1:${port}/ws`; const mio = llavero();
    const t = transporteReconectable(() => webSocketClient(url), { base: 20, tope: 100, maximo: 40 });
    const yo = new ClientSession(t, { identity: mio });
    await hasta(() => !!yo.who); const id = yo.who!.id, entidad = yo.entity;
    await srv.close(); await hasta(() => t.estado !== "conectada");
    await sleep(150); // a few failed attempts while it is down
    assert.equal(t.estado, "reconectando"); assert.ok(t.intento >= 1);
    srv = await startServer({ port, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: { build: "dev", commit: "0".repeat(40), imagen: "" } });
    await hasta(() => t.estado === "conectada" && yo.entity >= 0);
    assert.equal(yo.who!.id, id, "the token survives the restart: the same person");
    assert.equal(srv.metrics().conectados, 1); void entidad;
    t.close(); await srv.close();
  } finally { if (guardado === undefined) delete process.env.MOTOR_SECRET; else process.env.MOTOR_SECRET = guardado; }
});
