// ADR-080 (V1 for agents): `mirar` and `oir` answer the text an AI reads AND, from the same instant, the same facts as data (MCP `structuredContent`),
// and `tools/list` declares their `outputSchema`. Three layers: (1) the MCP server alone (a tool with data, a tool without); (2) the real bridge over a
// real world (the example adventure, a person beside the AI, a placed object, a quest thing) — the data is checked against the declared schema and
// against the text, line by line, so the two cannot say different things; (3) `oir` the same way. No model anywhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startServer } from "../packages/server/src/server.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { AVISO_DATOS, ESQUEMA_MIRAR, ESQUEMA_OIR } from "../packages/agent/src/mcp-esquemas.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearMisiones } from "../features/misiones/server.ts";

const EJEMPLO_DIR = new URL("../aventuras/ejemplo", import.meta.url).pathname;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

/** The subset of JSON Schema the bridge writes (type — one or several —, enum, properties, required, additionalProperties false, items). Returns what is wrong, or []. */
function validar(e: Record<string, any>, v: unknown, ruta = "$"): string[] {
  const tipos: string[] = Array.isArray(e.type) ? e.type : [e.type];
  const es = (t: string) => t === "null" ? v === null : t === "array" ? Array.isArray(v) : t === "object" ? !!v && typeof v === "object" && !Array.isArray(v) : t === "integer" ? Number.isInteger(v) : typeof v === t;
  if (!tipos.some(es)) return [`${ruta}: ${JSON.stringify(v)} is not ${tipos.join("|")}`];
  if (Array.isArray(e.enum) && !e.enum.includes(v)) return [`${ruta}: ${JSON.stringify(v)} is not one of ${JSON.stringify(e.enum)}`];
  const malos: string[] = [];
  if (Array.isArray(v) && e.items) v.forEach((x, i) => malos.push(...validar(e.items, x, `${ruta}[${i}]`)));
  if (v && typeof v === "object" && !Array.isArray(v) && e.properties) {
    const o = v as Record<string, unknown>;
    for (const r of e.required ?? []) if (!(r in o)) malos.push(`${ruta}.${r}: missing`);
    for (const [k, x] of Object.entries(o)) {
      if (!e.properties[k]) { if (e.additionalProperties === false) malos.push(`${ruta}.${k}: not in the schema`); continue; }
      malos.push(...validar(e.properties[k], x, `${ruta}.${k}`));
    }
  }
  return malos;
}

test("the checker itself: it refuses a wrong type, a missing field, an extra field, a value outside the enum", () => {
  const e = { type: "object", properties: { a: { type: "integer" }, b: { type: ["string", "null"], enum: ["x", null] }, c: { type: "array", items: { type: "number" } } }, required: ["a", "b"], additionalProperties: false };
  assert.deepEqual(validar(e, { a: 1, b: null, c: [1.5] }), []);
  assert.equal(validar(e, { a: 1.5, b: "x" }).length, 1);
  assert.equal(validar(e, { b: "x" }).length, 1);
  assert.equal(validar(e, { a: 1, b: "y" }).length, 1);
  assert.equal(validar(e, { a: 1, b: "x", z: 1 }).length, 1);
  assert.equal(validar(e, { a: 1, b: "x", c: ["no"] }).length, 1);
  assert.equal(validar(e, [1]).length, 1);
});

test("MCP by hand: a tool with data lists its outputSchema and answers structuredContent next to the text; a tool without data answers the text alone", async () => {
  const esquema = { type: "object", properties: { n: { type: "integer" } }, required: ["n"] };
  const mcp = new ServidorMcp({ nombre: "p", version: "0", herramientas: () => [
    { name: "con", description: "con datos", inputSchema: { type: "object", properties: {} }, ejecutar: () => "n=2", outputSchema: esquema, conDatos: () => ({ texto: "n=2", datos: { n: 2 } }) },
    { name: "sin", description: "sin datos", inputSchema: { type: "object", properties: {} }, ejecutar: () => "hola" },
    { name: "rota", description: "falla", inputSchema: { type: "object", properties: {} }, ejecutar: () => "x", outputSchema: esquema, conDatos: () => { throw new Error("no hay datos"); } },
  ] });
  const r = (m: unknown) => mcp.atender(m) as Promise<Record<string, any>>;
  const lista = (await r({ jsonrpc: "2.0", id: 1, method: "tools/list" })).result.tools as Record<string, unknown>[];
  assert.deepEqual(lista[0].outputSchema, esquema);
  assert.equal("outputSchema" in lista[1], false);
  assert.deepEqual((await r({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "con" } })).result, { content: [{ type: "text", text: "n=2" }], structuredContent: { n: 2 } });
  assert.deepEqual((await r({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sin" } })).result, { content: [{ type: "text", text: "hola" }] });
  const mala = (await r({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "rota" } })).result;
  assert.equal(mala.isError, true);
  assert.equal("structuredContent" in mala, false, "a failure carries no data");
});

test("the bridge over a real world: `mirar` and `oir` say the same in text and in data, and the data fits the declared schema", { timeout: 90_000 }, async () => {
  const raiz = mkdtempSync(join(tmpdir(), "mcp-estructurado-")), claves = join(raiz, "claves"), aventura = join(raiz, "aventura");
  const nuevo = spawnSync(process.execPath, ["tools/agente.ts", "nuevo", "hermes", "--carpeta", claves, "--nombre", "Hermes"], { encoding: "utf8" });
  assert.equal(nuevo.status, 0, nuevo.stderr);
  const publica = /Clave pública: (ed25519:\S+)/.exec(nuevo.stdout)![1];
  mkdirSync(join(aventura, "agentes"), { recursive: true });
  writeFileSync(join(aventura, "agentes", "hermes.json"), JSON.stringify({ formato: "agente@1", id: "hermes", nombre: "Hermes", responsable: "Prueba", clave: publica, rol: "administracion" }));
  const leer = lectorAventura(EJEMPLO_DIR);
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos(), ...crearMisiones({ aventura: { misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas") } })], aventura, admin: "codigo-de-administracion-largo", secret: "una-clave-de-prueba-larga", log: () => {}, version: "prueba" });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const hijo = spawn(process.execPath, ["tools/mcp-mundo.ts"], { env: { ...process.env, MUNDO_URL: url, AGENTE_ID: "hermes", AGENTE_CLAVE: join(claves, "hermes.clave") }, stdio: ["pipe", "pipe", "pipe"] });
  let errores = "", resto = "", n = 0;
  const pendientes = new Map<number, (r: Record<string, any>) => void>();
  hijo.stderr.setEncoding("utf8").on("data", (t: string) => { errores += t; });
  hijo.stdout.setEncoding("utf8").on("data", (t: string) => {
    resto += t;
    for (let i; (i = resto.indexOf("\n")) >= 0;) { const m = JSON.parse(resto.slice(0, i)); resto = resto.slice(i + 1); pendientes.get(m.id)?.(m); pendientes.delete(m.id); }
  });
  const pedir = (method: string, params?: unknown) => new Promise<Record<string, any>>((ok) => { const id = ++n; pendientes.set(id, ok); hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  /** The whole answer of a tool: its text, its data (or undefined) and whether it failed. */
  const llamar = async (name: string, args: Record<string, unknown> = {}) => { const r = (await pedir("tools/call", { name, arguments: args })).result; return { texto: String(r.content[0].text), datos: r.structuredContent as Record<string, any> | undefined, error: r.isError === true }; };
  const t = webSocketClient(url), chat = crearCliente();
  try {
    await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "prueba", version: "0" } });
    hijo.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    // 1. tools/list declares the schema of exactly these two tools
    const lista = (await pedir("tools/list")).result.tools as { name: string; outputSchema?: unknown }[];
    assert.deepEqual(lista.filter((x) => x.outputSchema).map((x) => x.name), ["mirar", "oir"]);
    assert.deepEqual(lista.find((x) => x.name === "mirar")!.outputSchema, ESQUEMA_MIRAR);
    assert.deepEqual(lista.find((x) => x.name === "oir")!.outputSchema, ESQUEMA_OIR);
    // 2. in the world, beside Alma, with a person next to it and an object it placed
    let mira = await llamar("mirar");
    for (let i = 0; i < 60 && (mira.error || !/Eres «Hermes · IA»/.test(mira.texto)); i++) { await espera(150); mira = await llamar("mirar"); }
    assert.equal(mira.error, false, `${mira.texto}\n${errores}`);
    const yo = srv.inst.conns.find((c) => c.who?.id === "ia-hermes")!;
    assert.ok(srv.inst.teletransportar(yo.entity, { x: 2, y: 0, z: -2 }, { radios: [0, 0.5] }), "beside Alma");
    const s = new ClientSession(t, { features: [chat.part], identity: keeper(), view: { label() {}, bounce() {} } });
    await t.opened;
    for (let i = 0; i < 40 && !s.who; i++) await espera(50);
    assert.ok(srv.inst.teletransportar(s.entity, { x: 4, y: 0, z: -2 }, { radios: [0, 0.5] }), "a person 2 m away");
    const puesto = await llamar("colocar", { modelo: "bloque", x: 3, z: -1, escala: 2, nombre: "mesa" });
    assert.equal(puesto.error, false, puesto.texto);
    assert.equal(puesto.datos, undefined, "a tool without data answers no structuredContent");
    for (let i = 0; i < 60 && !(/pnj\/alma[^\n]*AL ALCANCE/.test(mira.texto) && /- persona «/.test(mira.texto) && /- objeto o/.test(mira.texto)); i++) { await espera(150); mira = await llamar("mirar"); }
    const d = mira.datos!;
    assert.ok(d, "mirar answers structuredContent");
    assert.deepEqual(validar(ESQUEMA_MIRAR, d), [], "the data fits the declared schema");
    assert.equal(d.aviso, AVISO_DATOS);
    // 3. the same instant, text vs data
    const cab = /^Eres «(.+?)» \(entidad (\d+)\) en (\S+): x (-?[\d.]+) y (-?[\d.]+) z (-?[\d.]+) /.exec(mira.texto)!;
    assert.deepEqual([d.yo.nombre, d.yo.entidad, d.yo.mundo, d.yo.x, d.yo.y, d.yo.z], [cab[1], Number(cab[2]), cab[3], Number(cab[4]), Number(cab[5]), Number(cab[6])]);
    assert.equal(d.yo.va, null);
    assert.match(mira.texto, /Estás parado\./);
    const rum = /rumbo (-?[\d.]+)°.*vector de frente x (-?[\d.]+) z (-?[\d.]+)( \(aún no has andado)?/.exec(mira.texto)!;
    assert.deepEqual([d.rumbo.grados, d.rumbo.x, d.rumbo.z, d.rumbo.andado], [Number(rum[1]), Number(rum[2]), Number(rum[3]), !rum[4]]);
    assert.equal(/Construir: sí/.test(mira.texto), d.construir);
    assert.equal(d.construir, true);
    assert.equal(/Modelos que puedes colocar: (.*)\.$/m.exec(mira.texto)![1], d.modelos.map((m: { id: string; nombre: string }) => `${m.id} (${m.nombre})`).join("; "));
    assert.ok(d.modelos.some((m: { id: string }) => m.id === "bloque"));
    assert.equal(/Este mundo puede tener un LEEME-IA/.test(mira.texto), !d.leemeLeido);
    const cuenta = /Gente a menos de \d+ m: (\d+); cosas del mundo que se usan: (\d+)(?: \(al alcance ahora: (\d+);.*?\))?; objetos colocados: (\d+)/.exec(mira.texto)!;
    assert.deepEqual([d.gente.length, d.cosas.length, d.cosas.filter((x: { alAlcance: boolean }) => x.alAlcance).length, d.objetos.length], [Number(cuenta[1]), Number(cuenta[2]), Number(cuenta[3] ?? 0), Number(cuenta[4])]);
    assert.ok(d.gente.length >= 1 && d.cosas.length >= 2 && d.objetos.length === 1, JSON.stringify([d.gente.length, d.cosas.length, d.objetos.length]));
    const lineas = (re: RegExp) => mira.texto.split("\n").filter((l) => re.test(l));
    // people: name, (IA), distance, x, z — in the same order
    const personas = lineas(/^- persona «/).map((l) => /^- persona «(.*)»( \(IA\))? a ([\d.]+) m, en x (-?[\d.]+) z (-?[\d.]+)$/.exec(l)!);
    assert.deepEqual(d.gente.map((g: any) => [g.nombre, g.ia, g.distancia, g.x, g.z]), personas.map((m) => [m[1], !!m[2], Number(m[3]), Number(m[4]), Number(m[5])]));
    assert.ok(d.gente.every((g: any) => g.distancia > 0 && g.distancia < 20));
    // things: key/function, role, name, (description), distance, x, z, in reach (and what «usar» would do)
    const cosas = lineas(/^- cosa /).map((l) => /^- cosa (\S+) · (.+?) «(.*?)»(?: · (.*?))? · a ([\d.]+) m · x (-?[\d.]+) z (-?[\d.]+) · (?:AL ALCANCE: «(.*)» \(usar\)|lejos para usarla)$/.exec(l)!);
    assert.equal(cosas.length, d.cosas.length);
    d.cosas.forEach((c: any, i: number) => {
      const m = cosas[i];
      assert.deepEqual([c.clave, c.rol, c.nombre, c.descripcion, c.distancia, c.x, c.z, c.accion], [m[1], m[2], m[3], m[4], Number(m[5]), Number(m[6]), Number(m[7]), m[8]], `thing ${i}`);
      assert.equal(c.alAlcance, m[8] !== undefined);
      assert.equal(c.clave, `${c.funcion}/${c.clave.slice(c.funcion.length + 1)}`);
    });
    const alma = d.cosas.find((c: any) => c.clave === "pnj/alma");
    assert.deepEqual([alma.funcion, alma.alAlcance, alma.accion], ["pnj", true, "hablar con Alma, la guía"]);
    assert.equal(d.cosas.find((c: any) => c.clave === "misiones/regadera").alAlcance, false, "18 m away");
    // placed objects: id, model, name, distance, position, turn, scale
    const objs = lineas(/^- objeto /).map((l) => /^- objeto (\S+) · (\S+) · «(.*)» · a ([\d.]+) m · x (-?[\d.]+) y (-?[\d.]+) z (-?[\d.]+) · giro (-?[\d.]+)° · escala ([\d.]+)×([\d.]+)×([\d.]+)( · fijado)?$/.exec(l)!);
    assert.deepEqual(d.objetos.map((o: any) => [o.id, o.modelo, o.nombre, o.distancia, o.x, o.y, o.z, o.giro, o.escala.x, o.escala.y, o.escala.z, o.fijado]),
      objs.map((m) => [m[1], m[2], m[3], Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7]), Number(m[8]), Number(m[9]), Number(m[10]), Number(m[11]), !!m[12]]));
    assert.deepEqual([d.objetos[0].modelo, d.objetos[0].nombre, d.objetos[0].escala.x], ["bloque", "mesa", 2]);
    // walking: «va» says where, like the first line of the text
    assert.equal((await llamar("ir_a", { x: 6, z: -2 })).error, false);
    const andando = await llamar("mirar");
    assert.match(andando.texto, /Vas hacia x 6 z -2\./);
    assert.deepEqual(andando.datos!.yo.va, { tipo: "ir", x: 6, z: -2 });
    assert.deepEqual(validar(ESQUEMA_MIRAR, andando.datos), []);
    // 4. oir: the lines and the cursor, same as the text
    chat.chat.decir("hola Hermes, ¿me oyes?");
    let oido = await llamar("oir", { desde: 0 });
    for (let i = 0; i < 40 && !/¿me oyes\?/.test(oido.texto); i++) { await espera(100); oido = await llamar("oir", { desde: 0 }); }
    const o = oido.datos!;
    assert.ok(o, "oir answers structuredContent");
    assert.deepEqual(validar(ESQUEMA_OIR, o), []);
    assert.equal(o.aviso, AVISO_DATOS);
    const cur = /^cursor: (\d+) · (\d+) línea\(s\) nueva\(s\)/.exec(oido.texto)!;
    assert.deepEqual([o.cursor, o.nuevas, o.lineas.length, o.final], [Number(cur[1]), Number(cur[2]), Number(cur[2]), null]);
    const canal = { cerca: "cerca", zona: "a la zona", aviso: "el mundo te contesta", mundo: "pasa en el mundo" } as const;
    const oidas = oido.texto.split("\n").filter((l) => /^- \[\d+\] /.test(l)).map((l) => /^- \[(\d+)\] (\d\d:\d\d:\d\d) «(.*)» \((.*)\): «(.*)»$/.exec(l)!);
    assert.deepEqual(o.lineas.map((l: any) => [l.n, l.hora, l.nombre, canal[l.canal as keyof typeof canal], l.texto]), oidas.map((m) => [Number(m[1]), m[2], m[3], m[4], m[5]]));
    assert.ok(o.lineas.some((l: any) => l.canal === "cerca" && l.texto === "hola Hermes, ¿me oyes?"));
    // from the cursor on: nothing new, same in both
    const nada = await llamar("oir", { desde: o.cursor });
    assert.match(nada.texto, /nada nuevo/);
    assert.deepEqual([nada.datos!.cursor, nada.datos!.nuevas, nada.datos!.lineas], [o.cursor, 0, []]);
    assert.deepEqual(validar(ESQUEMA_OIR, nada.datos), []);
    // the world's own channel also fits the schema (a person of the world speaks)
    assert.equal((await llamar("ir_a", { cosa: "pnj/alma" })).error, false);
    await espera(1500);
    assert.equal((await llamar("usar", { cosa: "pnj/alma" })).error, false);
    let mundo = await llamar("oir", { desde: o.cursor });
    for (let i = 0; i < 40 && !/Soy Alma/.test(mundo.texto); i++) { await espera(100); mundo = await llamar("oir", { desde: o.cursor }); }
    assert.deepEqual(validar(ESQUEMA_OIR, mundo.datos), []);
    assert.ok(mundo.datos!.lineas.some((l: any) => l.canal === "mundo" && /Soy Alma/.test(l.texto)));
    assert.ok(!/a2\.hermes\./.test(errores), "no ticket in the bridge's log");
  } finally {
    t.close();
    hijo.stdin.end();
    await new Promise((r) => hijo.once("exit", r));
    await srv.close();
  }
});
