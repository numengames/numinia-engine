// The skill for coding agents (skills/enter-a-numinia-world/SKILL.md): its header is well formed, its folder name is its `name`, every
// relative link points at a file that exists, every tool it names exists in the bridge, the order it teaches is the bridge's own
// first tool, and llms.txt points at it. A skill that names a tool the bridge no longer has teaches an agent to fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";

const CARPETA = "skills/enter-a-numinia-world", FICHERO = join(CARPETA, "SKILL.md");
const texto = readFileSync(FICHERO, "utf8");
const cabecera = /^---\n([\s\S]*?)\n---\n/.exec(texto);

test("SKILL.md starts with a YAML header with `name` (the folder's name) and a `description` that says when to use it", () => {
  assert.ok(cabecera, "a YAML header between --- lines");
  const campos = Object.fromEntries(cabecera![1].split("\n").map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
  assert.equal(campos.name, "enter-a-numinia-world"); assert.equal(campos.name, CARPETA.split("/").pop());
  assert.match(campos.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.match(campos.description, /^Use when /); assert.ok(campos.description.length <= 1024, "a description fits in 1024 characters");
});

test("every relative link of the skill points at a file of this repository", () => {
  const enlaces = [...texto.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]).filter((u) => !/^[a-z]+:/.test(u));
  assert.ok(enlaces.some((u) => u.endsWith("packages/agent/README.md")), "it links the bridge's README instead of repeating it");
  for (const u of enlaces) assert.ok(existsSync(join(dirname(FICHERO), u)), `${u} does not exist`);
});

test("the tools the skill teaches exist in the bridge, and `leeme_ia` is the first one it lists", () => {
  const puente = new PuenteMundo({ url: "ws://127.0.0.1:9/ws", id: "ia-prueba", firmar: () => "x" });
  const reales = puente.herramientas().map((h) => h.name);
  const ensenadas = ["leeme_ia", "mirar", "ir_a", "usar", "decir", "oir", "colocar", "mover", "borrar", "deshacer"];
  for (const n of ensenadas) { assert.ok(reales.includes(n), `the bridge has no tool ${n}`); assert.ok(texto.includes(`\`${n}\``) || texto.includes(`**\`${n}\`**`), `the skill does not name ${n}`); }
  assert.equal(reales[0], "leeme_ia");
  const orden = ["leeme_ia", "mirar", "ir_a", "usar", "decir", "colocar", "deshacer"].map((n) => texto.indexOf(`**\`${n}\``));
  assert.ok(orden.every((p, i) => p >= 0 && (i === 0 || p > orden[i - 1])), "the skill's steps come in the order: leeme_ia, mirar, ir_a, usar, decir, colocar, deshacer");
});

test("the skill teaches both ways in, never asks to paste a key in a chat, and names its settings as the bridge reads them", () => {
  const puente = readFileSync("tools/mcp-mundo.ts", "utf8");
  for (const v of ["MUNDO_URL", "AGENTE_ID", "AGENTE_CLAVE", "AGENTE_TOKEN", "NUMINIA_URL", "AGENTE_ORG"]) { assert.ok(texto.includes(v), `the skill does not name ${v}`); assert.ok(puente.includes(v), `the bridge does not read ${v}`); }
  assert.match(texto, /Never print one, never ask the user to paste one into the chat/);
  assert.match(texto, /<material fiable="no">/);
});

test("llms.txt points at the skill", () => {
  assert.ok(readFileSync("llms.txt", "utf8").includes(FICHERO));
});
