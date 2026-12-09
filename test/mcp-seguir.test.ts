// MCP bridge, tools `seguir` and `parar`: the AI keeps company with a person. Two bodies in one in-memory world (a real
// instance with the chat feature, the AI through the real bridge, a person through a real ClientSession that walks with the
// stick like a page does). The server treats the AI as it treats a person: no shortcut, the body's own walk does it all.
// No network, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { STICK_MAX } from "../packages/sim/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PuenteMundo, SEGUIR_DIST_DEF, SEGUIR_DIST_MAX, SEGUIR_DIST_MIN } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
const SUB = "ia-a_seguir";

/** An in-memory world with the chat, an organization-mode bridge named «Ada · IA» and people who can join and walk. */
async function montar() {
  const PASE = `cabecera.${b64({ kind: "agent", state: "activa" })}.firma`;
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer], identitySign: signer("una-clave-de-invitados-larga"),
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
  const lineas: string[] = [];
  const puente = new PuenteMundo({ url: "wss://torre.numinia.world/ws", id: "ada", pedirPase: async () => ({ ok: true as const, pase: PASE, exp: Math.floor(Date.now() / 1000) + 600 }), mundo: "torre", abrir, log: (l) => lineas.push(l) });
  puente.arrancar();
  const fin = Date.now() + 8000;
  while (!(puente.cuerpo?.nombre && puente.cuerpo.dentro() && puente.ficha) && Date.now() < fin) await espera(20);
  assert.ok(puente.cuerpo?.dentro(), lineas.join("\n"));
  const ai = puente.cuerpo!.entidad;
  const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  /** Where the SERVER has an entity (metres): the truth, not what a body believes. */
  const donde = (e: number) => ({ x: fxToFloat(inst.sim.tf.cols.x[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) });
  const entre = (a: number, b: number) => { const p = donde(a), q = donde(b); return Math.hypot(p.x - q.x, p.z - q.z); };
  poner(ai, 0, 0);
  const cierres: (() => void)[] = [];
  /** A person at (x, z) who walks where its `palo` says (a stick, like a page): `palo.x = 1` walks +x. */
  const persona = async (x: number, z: number) => {
    const t = inst.join(1 + cierres.length), chat = crearCliente(), palo = { x: 0, z: 0 };
    const s = new ClientSession(t, { features: [chat.part], identity: keeper() });
    let n = 0; // one input per 50 ms, the page's 20 Hz: a faster stick would walk faster than anyone can
    const bombeo = setInterval(() => { t.flush(); if (++n % 5 === 0) s.tick(Math.round(palo.x * STICK_MAX), Math.round(palo.z * STICK_MAX)); }, 10);
    cierres.push(() => clearInterval(bombeo));
    const hasta = Date.now() + 4000;
    while ((s.entity < 0 || !s.who) && Date.now() < hasta) await espera(10);
    poner(s.entity, x, z);
    const nombre = s.who!.nombre;
    // the AI's body hears the person's name from the chat, and sees them where the server has them (a snapshot interpolates after a teleport)
    const visto = () => puente.cuerpo!.s.remotePositions().find((r) => r.id === s.entity);
    for (let i = 0; i < 200 && !(puente.cuerpo!.nombres.has(s.entity) && visto() && Math.hypot(visto()!.x - x, visto()!.z - z) < 0.5); i++) await espera(20);
    return { s, palo, e: s.entity, nombre };
  };
  const herr = (n: string) => puente.herramientas().find((h) => h.name === n)!;
  const usar = async (n: string, a: Record<string, unknown> = {}) => String(await herr(n).ejecutar(a));
  const cerrarTodo = () => { for (const c of cierres) c(); puente.parar(); clearInterval(motor); globalThis.fetch = fetchReal; };
  return { inst, puente, ai, persona, herr, usar, donde, entre, lineas, cerrarTodo };
}

test("`seguir` and `parar` are the last two tools, in plain Spanish, with a 1–5 m distance (default 2)", async () => {
  const m = await montar();
  try {
    const lista = m.puente.herramientas();
    assert.deepEqual(lista.slice(-2).map((h) => h.name), ["seguir", "parar"]);
    const s = m.herr("seguir");
    assert.deepEqual(s.inputSchema.required, ["persona"]);
    assert.deepEqual([SEGUIR_DIST_MIN, SEGUIR_DIST_MAX, SEGUIR_DIST_DEF], [1, 5, 2]);
    assert.deepEqual([s.inputSchema.properties.distancia.minimum, s.inputSchema.properties.distancia.maximum], [1, 5]);
    assert.match(s.description, /persona/);
    assert.match(s.description, /parar/);
    assert.deepEqual(m.herr("parar").inputSchema.properties, {});
    // out-of-range distances are refused by the protocol layer, before the tool runs
    const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => m.puente.herramientas() });
    for (const d of [0.5, 6]) {
      const r = (await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "seguir", arguments: { persona: "x", distancia: d } } })) as { result: { isError: boolean; content: { text: string }[] } };
      assert.equal(r.result.isError, true);
      assert.match(r.result.content[0].text, /distancia/);
    }
  } finally { m.cerrarTodo(); }
});

test("`seguir`: the person walks away and the AI stays within 3 m of them; `parar` leaves it still while the person keeps walking", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(6, 0);
    const texto = await m.usar("seguir", { persona: ana.nombre });
    assert.match(texto, /Sigo a esa persona/);
    assert.doesNotMatch(texto, new RegExp(ana.nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), "a person's name is never echoed outside the fence");
    assert.match(await m.usar("mirar"), /Sigues a alguien\./);
    for (let i = 0; i < 100 && m.entre(m.ai, ana.e) > 3; i++) await espera(50);
    assert.ok(m.entre(m.ai, ana.e) <= 3, `it caught up: ${m.entre(m.ai, ana.e).toFixed(2)} m`);
    // the person walks 12 m along +x (6 s at the walk's SPEED, 2 m/s): the AI goes with them
    const antes = m.donde(m.ai).x;
    ana.palo.x = 1;
    await espera(6000);
    ana.palo.x = 0;
    await espera(1200); // the AI arrives at its distance
    assert.ok(m.donde(m.ai).x - antes > 8, `the AI walked with them: ${(m.donde(m.ai).x - antes).toFixed(1)} m`);
    assert.ok(m.entre(m.ai, ana.e) < 3, `within 3 m of the person: ${m.entre(m.ai, ana.e).toFixed(2)} m`);
    // `parar`: it stops, and the person's next walk leaves it behind
    assert.match(await m.usar("parar"), /^Parada\. Dejo de seguir a esa persona\./);
    assert.match(await m.usar("mirar"), /Estás parado\./);
    await espera(300);
    const quieta = m.donde(m.ai);
    ana.palo.x = 1;
    await espera(4000); // 8 m at 2 m/s
    ana.palo.x = 0;
    await espera(300);
    assert.ok(Math.hypot(m.donde(m.ai).x - quieta.x, m.donde(m.ai).z - quieta.z) < 0.5, "it did not move after `parar`");
    assert.ok(m.entre(m.ai, ana.e) > 5, "the person is now far from it");
    assert.equal(await m.usar("parar"), "Ya estaba parada.");
  } finally { m.cerrarTodo(); }
});

test("`seguir` with a distance: it stays about that far (5 m), and a name written in other case or as a prefix is found", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    const luis = await m.persona(4, 0);
    const corto = luis.nombre.slice(0, 5).toUpperCase();
    await m.usar("seguir", { persona: corto, distancia: 5 });
    luis.palo.z = 1;
    await espera(1500);
    luis.palo.z = 0;
    await espera(2500);
    const d = m.entre(m.ai, luis.e);
    assert.ok(d > 4 && d < 6, `about 5 m away, not on top of them: ${d.toFixed(2)} m`);
  } finally { m.cerrarTodo(); }
});

test("`seguir` somebody who is not here (or far, or nameless) gives an error an AI can act on, and starts nothing", { timeout: 20_000 }, async () => {
  const m = await montar();
  try {
    await assert.rejects(m.usar("seguir", { persona: "Nadie" }), (e: Error) => e.constructor.name === "ErrorHerramienta" && /No veo a nadie así a menos de 20 m.*«mirar»/.test(e.message));
    await assert.rejects(m.usar("seguir", { persona: "   " }), /No veo a nadie así/);
    assert.equal(m.puente.cuerpo!.meta, null, "nothing started");
    const lejos = await m.persona(60, 0); // out of the 20 m it can see
    await assert.rejects(m.usar("seguir", { persona: lejos.nombre }), /No veo a nadie así/);
    assert.equal(m.puente.cuerpo!.meta, null);
    // through the protocol it is an isError result, not a crash
    const mcp = new ServidorMcp({ nombre: "t", version: "0", herramientas: () => m.puente.herramientas() });
    const r = (await mcp.atender({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "seguir", arguments: { persona: "Nadie" } } })) as { result: { isError: boolean; content: { text: string }[] } };
    assert.equal(r.result.isError, true);
    assert.match(r.result.content[0].text, /Mira los nombres con «mirar»/);
  } finally { m.cerrarTodo(); }
});

test("`ir_a` takes over from `seguir`, and `parar` also ends a walk to a point", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(8, 0);
    await m.usar("seguir", { persona: ana.nombre });
    assert.equal(m.puente.cuerpo!.meta?.tipo, "seguir");
    await m.usar("ir_a", { x: 0, z: 10 });
    assert.equal(m.puente.cuerpo!.meta?.tipo, "ir");
    assert.match(await m.usar("parar"), /^Parada\. Dejo de andar hacia donde iba\./);
    assert.equal(m.puente.cuerpo!.meta, null);
  } finally { m.cerrarTodo(); }
});
