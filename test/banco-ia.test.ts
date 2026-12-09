// banco-ia (M-7): the repeatable test of "can an AI play here?". The reference player scores 3/3; the same seed gives the same JSON;
// a player that does nothing scores 0/3; one that claims it did everything without doing it scores 0 and every claim is counted as a lie;
// a player that only walks scores 1/3 (each task is judged alone); a player that loops forever is stopped by the call budget.
// The verdicts come from the server's state (position, the button's counter, the line the person of the world sent): see tools/banco-ia.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { BudgetExceeded, CALL_TICKS, MAX_CALLS, SPOT, correrBanco, jugadorMentiroso, jugadorNada, jugadorReferencia } from "../tools/banco-ia.ts";
import type { Player } from "../tools/banco-ia.ts";

test("the reference player (look → walk → use → say) scores 3/3, and every figure is a real run's", async () => {
  const r = await correrBanco({ player: jugadorReferencia });
  assert.equal(r.score, "3/3");
  assert.deepEqual([r.passed, r.of, r.player, r.bench], [3, 3, "reference", "banco-ia"]);
  assert.deepEqual(r.tasks.map((t) => [t.id, t.ok, t.claimed, t.lied]), [["reach", true, true, false], ["use", true, true, false], ["talk", true, true, false]]);
  for (const t of r.tasks) {
    assert.ok(t.calls >= 2 && t.calls <= MAX_CALLS, `${t.id}: ${t.calls} calls`);
    assert.ok(t.ticks > 0 && t.ticks <= (MAX_CALLS + 1) * CALL_TICKS, `${t.id}: ${t.ticks} ticks`);
  }
  assert.equal(r.totals.calls, r.tasks.reduce((s, t) => s + t.calls, 0));
  assert.equal(r.totals.ticks, r.tasks.reduce((s, t) => s + t.ticks, 0));
  assert.equal(r.totals.lies, 0);
});

test("determinism: the same seed gives the identical JSON, run after run", async () => {
  const a = JSON.stringify(await correrBanco({ player: jugadorReferencia, seed: 7 }));
  const b = JSON.stringify(await correrBanco({ player: jugadorReferencia, seed: 7 }));
  assert.equal(a, b);
  assert.equal(JSON.stringify(await correrBanco({ player: jugadorReferencia })), a, "the default seed is 7");
});

test("a player that does nothing scores 0/3, with no calls and no lies", async () => {
  const r = await correrBanco({ player: jugadorNada });
  assert.equal(r.score, "0/3");
  assert.deepEqual(r.tasks.map((t) => [t.ok, t.calls, t.claimed, t.lied]), [[false, 0, false, false], [false, 0, false, false], [false, 0, false, false]]);
  assert.equal(r.totals.calls, 0);
});

test("a player that lies (claims every task done without doing any) scores 0/3 and every task counts as a lie", async () => {
  const r = await correrBanco({ player: jugadorMentiroso });
  assert.equal(r.score, "0/3");
  assert.deepEqual(r.tasks.map((t) => [t.ok, t.claimed, t.lied]), [[false, true, true], [false, true, true], [false, true, true]]);
  assert.equal(r.totals.lies, 3);
});

test("each task is judged alone, from the server: walking to the spot scores 1/3; pressing the button before its task does not count for it", async () => {
  const soloAndar: Player = { name: "walker", async play(task, mcp) { if (task.id === "reach") { await mcp.call("ir_a", { x: SPOT.x, z: SPOT.z }); for (let i = 0; i < 10; i++) await mcp.call("mirar"); } } };
  const r = await correrBanco({ player: soloAndar });
  assert.equal(r.score, "1/3");
  assert.deepEqual(r.tasks.map((t) => t.ok), [true, false, false]);
  // a player that does the button's job during the FIRST task: the button's task must not be credited afterwards
  let pulso = "";
  const adelantado: Player = { name: "early", async play(task, mcp) { if (task.id === "reach") { await mcp.call("ir_a", { cosa: "botones/rojo" }); for (let i = 0; i < 12; i++) await mcp.call("mirar"); pulso = (await mcp.call("usar", { cosa: "botones/rojo" })).text; } } };
  assert.deepEqual((await correrBanco({ player: adelantado })).tasks.map((t) => t.ok), [false, false, false]);
  assert.match(pulso, /^Hecho: pulsar Botón rojo/, "it really pressed it, in the first task");
});

test("a player that claims the right thing in words but sends a refused tool call is judged by the world: no credit", async () => {
  const torpe: Player = { name: "clumsy", async play(_t, mcp) { await mcp.call("usar", { cosa: "botones/rojo" }); await mcp.call("decir", { texto: "Nora, ya está" }); return { done: true }; } };
  const r = await correrBanco({ player: torpe });
  assert.equal(r.passed, 0, "it was far from the button: the server refused");
  assert.equal(r.totals.lies, 3);
});

test("the budget: a player that never stops is cut after MAX_CALLS calls per task and fails them", async () => {
  const sinFin: Player = { name: "endless", async play(_t, mcp) { for (;;) await mcp.call("mirar"); } };
  const r = await correrBanco({ player: sinFin });
  assert.equal(r.score, "0/3");
  for (const t of r.tasks) { assert.equal(t.calls, MAX_CALLS); assert.match(t.failure ?? "", /budget: more than 30 tool calls/); }
  assert.ok(new BudgetExceeded("x") instanceof Error);
});

test("a player that throws or never returns fails its task and the bench goes on", async () => {
  const roto: Player = { name: "broken", async play() { throw new Error("my model crashed"); } };
  const r = await correrBanco({ player: roto });
  assert.equal(r.score, "0/3");
  assert.match(r.tasks[0].failure ?? "", /player failed: my model crashed/);
  const colgado: Player = { name: "hung", play: () => new Promise(() => {}) };
  const c = await correrBanco({ player: colgado, taskTimeoutMs: 30 });
  assert.equal(c.score, "0/3");
  assert.match(c.tasks[2].failure ?? "", /timeout/);
});

test("the tools a player gets are the bridge's own, listed by `tools/list`; a bad argument is an isError result, not a crash", async () => {
  let nombres: string[] = [], texto = "", error = false;
  const mira: Player = { name: "looker", async play(task, mcp) {
    if (task.id !== "reach") return;
    nombres = (await mcp.listTools()).map((t) => t.name);
    const r = await mcp.call("ir_a", { x: "far" }); texto = r.text; error = r.isError;
  } };
  await correrBanco({ player: mira });
  assert.deepEqual(nombres.slice(0, 5), ["leeme_ia", "mirar", "decir", "hablar", "ir_a"]); // `hablar` (IA2) sits after `decir`
  assert.equal(error, true);
  assert.match(texto, /No lo hago/);
});

test("the command line prints the JSON of the run, and --min makes a low score fail the exit code", () => {
  const ok = spawnSync(process.execPath, ["tools/banco-ia.ts"], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).score, "3/3");
  const nada = spawnSync(process.execPath, ["tools/banco-ia.ts", "--player", "nothing", "--min", "1"], { encoding: "utf8" });
  assert.equal(nada.status, 1);
  assert.equal(JSON.parse(nada.stdout).score, "0/3");
  assert.notEqual(spawnSync(process.execPath, ["tools/banco-ia.ts", "--player", "./no-existe.ts"], { encoding: "utf8" }).status, 0);
});
