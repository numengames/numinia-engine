// MCP annotations (ADR-080): every tool the bridge lists says whether it only reads, can remove something, can be repeated, and
// that it never reaches outside the world — so a client lets an AI look without asking a person for a click each time. No world,
// no connection: the list is built from the bridge itself and read back through `tools/list`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { ANOTACIONES, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";

const NOMBRES = ["leeme_ia", "mirar", "decir", "hablar", "ir_a", "usar", "colocar", "mover", "borrar", "deshacer", "oir", "llamadas", "esperar_llamada", "gesto", "seguir", "parar"];
const LECTURAS = ["leeme_ia", "mirar", "oir", "llamadas", "esperar_llamada"];

async function lista(): Promise<{ name: string; annotations?: Record<string, unknown> }[]> {
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "prueba", firmar: () => "billete" });
  const mcp = new ServidorMcp({ nombre: "prueba", version: "0", herramientas: () => puente.herramientas() });
  const r = (await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/list" })) as { result: { tools: { name: string; annotations?: Record<string, unknown> }[] } };
  return r.result.tools;
}

test("tools/list marks all 16 tools: readings are read-only, only «borrar» and «deshacer» may destroy, nothing reaches outside the world", async () => {
  const tools = await lista();
  assert.deepEqual(tools.map((t) => t.name), NOMBRES);
  for (const t of tools) {
    assert.ok(t.annotations, `${t.name} has no annotations`);
    assert.equal(t.annotations.openWorldHint, false, `${t.name}: openWorldHint`);
    if (LECTURAS.includes(t.name)) {
      assert.equal(t.annotations.readOnlyHint, true, `${t.name}: a reading`);
      assert.equal(t.annotations.destructiveHint, undefined, `${t.name}: a reading says nothing about destroying`);
    } else {
      assert.equal(t.annotations.readOnlyHint, false, `${t.name}: changes the world`);
      assert.equal(t.annotations.destructiveHint, t.name === "borrar" || t.name === "deshacer", `${t.name}: destructiveHint`);
    }
  }
  const por = (n: string) => tools.find((t) => t.name === n)!.annotations!;
  assert.equal(por("borrar").destructiveHint, true);
  assert.equal(por("mirar").readOnlyHint, true);
  // repeating the same call leaves the same world: walking to a spot, stopping, setting an object's pose, removing an object by id
  for (const n of ["ir_a", "mover", "borrar", "parar"]) assert.equal(por(n).idempotentHint, true, n);
  // each call adds something: a line said, a new object, a thing used, a step undone, a gesture, a new person followed
  for (const n of ["decir", "hablar", "usar", "colocar", "deshacer", "gesto", "seguir"]) assert.equal(por(n).idempotentHint, false, n);
});

test("every tool the bridge builds has an entry in ANOTACIONES, and no entry is left over", () => {
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:1/ws", id: "prueba", firmar: () => "billete" });
  assert.deepEqual(Object.keys(ANOTACIONES).sort(), puente.herramientas().map((h) => h.name).sort());
});

test("a tool without annotations is listed without the field (a server of another kind keeps working)", async () => {
  const mcp = new ServidorMcp({ nombre: "p", version: "0", herramientas: () => [{ name: "eco", description: "eco", inputSchema: { type: "object", properties: {} }, ejecutar: () => "x" }] });
  const r = (await mcp.atender({ jsonrpc: "2.0", id: 1, method: "tools/list" })) as { result: { tools: Record<string, unknown>[] } };
  assert.equal("annotations" in r.result.tools[0], false);
});
