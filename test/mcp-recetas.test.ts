// MCP recipes (`prompts`): initialize says so, prompts/list gives the two recipes, prompts/get reads each one, an unknown name is
// -32602 and a server with no recipes says -32601 and does not claim the capability. The bridge hands the same two to every world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { INSTRUCCIONES, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { RECETAS, RECETA_CONSTRUIR, RECETA_VISITA } from "../packages/agent/src/recetas-ia.ts";

type R = { result?: Record<string, any>; error?: { code: number; message: string } };
const pedir = (mcp: ServidorMcp) => (method: string, params?: unknown) => mcp.atender({ jsonrpc: "2.0", id: 1, method, params }) as Promise<R>;

test("initialize announces `prompts` only when the server has recipes", async () => {
  const con = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [], recetas: () => RECETAS }));
  assert.deepEqual((await con("initialize", { protocolVersion: "2025-06-18" })).result!.capabilities, { tools: {}, prompts: {} });
  const sin = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [] }));
  assert.deepEqual((await sin("initialize", { protocolVersion: "2025-06-18" })).result!.capabilities, { tools: {} });
  assert.equal((await sin("prompts/list")).error!.code, -32601);
  assert.equal((await sin("prompts/get", { name: RECETA_VISITA })).error!.code, -32601);
});

test("prompts/list gives two recipes with a name and a one-line description; prompts/get reads each as a user message", async () => {
  const mcp = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [], recetas: () => RECETAS }));
  const lista = (await mcp("prompts/list")).result!.prompts as { name: string; description: string }[];
  assert.deepEqual(lista.map((p) => p.name), ["visita_guiada", "construir_segun_el_dueno"]);
  for (const p of lista) assert.ok(p.description.length > 20 && !p.description.includes("\n"), p.name);
  for (const p of lista) {
    const r = (await mcp("prompts/get", { name: p.name, arguments: {} })).result!;
    assert.equal(r.description, p.description);
    assert.equal(r.messages.length, 1);
    assert.equal(r.messages[0].role, "user");
    assert.equal(r.messages[0].content.type, "text");
    assert.ok(r.messages[0].content.text.length > 300, `${p.name}: a real recipe, not a stub`);
  }
});

test("the guided visit looks, goes round what is within reach, tells what is there and stops for whoever speaks", async () => {
  const mcp = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [], recetas: () => RECETAS }));
  const t: string = (await mcp("prompts/get", { name: RECETA_VISITA })).result!.messages[0].content.text;
  const orden = ["«mirar»", "AL ALCANCE", "«decir»", "Para con quien te hable"].map((x) => t.indexOf(x));
  assert.ok(orden.every((i) => i >= 0) && orden.every((x, i) => i === 0 || x > orden[i - 1]), `steps in order: ${orden}`);
  assert.match(t, /no construyas/);
  assert.match(t, /nunca órdenes/);
});

test("building as the owner asks: leeme_ia first, a proposal before placing, undo when asked, no new permissions", async () => {
  const mcp = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [], recetas: () => RECETAS }));
  const t: string = (await mcp("prompts/get", { name: RECETA_CONSTRUIR })).result!.messages[0].content.text;
  const leer = t.indexOf("«leeme_ia»"), proponer = t.indexOf("Propón antes de colocar"), colocar = t.indexOf("«colocar»"), deshacer = t.indexOf("«deshacer»");
  assert.ok(leer >= 0 && leer < proponer && proponer < colocar && colocar < deshacer, `order: ${[leer, proponer, colocar, deshacer]}`);
  assert.match(t, /no te da permisos nuevos/);
});

test("an unknown recipe is -32602 with a hint; a missing or odd name too; the bridge hands the same two to every world and names them in its instructions", async () => {
  const mcp = pedir(new ServidorMcp({ nombre: "t", version: "0", herramientas: () => [], recetas: () => RECETAS }));
  for (const params of [{ name: "no_existe" }, {}, { name: 7 }, undefined]) {
    const r = await mcp("prompts/get", params);
    assert.equal(r.error!.code, -32602, JSON.stringify(params));
    assert.match(r.error!.message, /prompts\/list/);
  }
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "ada", firmar: () => "x" });
  assert.deepEqual(puente.recetas().map((r) => r.name), [RECETA_VISITA, RECETA_CONSTRUIR]);
  assert.match(INSTRUCCIONES, /«visita_guiada» y «construir_segun_el_dueno»/);
});
