// V3: the engine's voice queue (packages/client/src/voz-cola.ts) — priorities, cutting, staleness, repeats, ducking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearColaVoz, prioridadDe, COLA_MAX, COLA_DUCK_MS, REPETIDO_MS, VIDA_MS, TEXTO_MAX } from "../packages/client/src/voz-cola.ts";
import type { Salida } from "../packages/client/src/voz-cola.ts";

function montar(activa = { v: true }) {
  let t = 1000;
  const dicho: string[] = [], paradas: string[] = [], duck: boolean[] = [];
  let fin: (() => void) | null = null, hablando = "";
  const salida: Salida = {
    hablar(texto, alTerminar) { dicho.push(texto); hablando = texto; fin = alTerminar; },
    parar() { paradas.push(hablando); hablando = ""; /* a cut voice may still call back later */ },
    duck(a) { duck.push(a); },
  };
  const c = crearColaVoz({ salida, ahora: () => t, activa: () => activa.v });
  return { c, dicho, paradas, duck, avanzar(ms: number) { t += ms; }, terminar() { const f = fin; fin = null; hablando = ""; f?.(); }, activa };
}

test("a line is said at once when nothing is being said; the rest wait their turn by priority, then arrival", () => {
  const m = montar();
  assert.equal(m.c.decir("uno", 1), "dicha");
  assert.equal(m.c.decir("dos", 1), "en-cola");
  assert.equal(m.c.decir("tres", 2), "dicha"); // 2 > 1: it cuts «uno»
  assert.deepEqual(m.dicho, ["uno", "tres"], "an important line cut the normal one");
  assert.deepEqual(m.paradas, ["uno"]);
  m.terminar(); assert.deepEqual(m.dicho, ["uno", "tres", "dos"], "the normal one that was cut is gone (stale); the waiting normal goes next");
  m.terminar(); assert.equal(m.c.estado().hablando, null);
});

test("a strictly higher priority cuts; an important line that was cut comes back first, a normal one does not; safety always cuts", () => {
  const m = montar();
  m.c.decir("importante", 2); m.c.decir("otra normal", 1);
  m.c.decir("peligro", 3);
  assert.deepEqual(m.dicho, ["importante", "peligro"]);
  m.terminar(); // «peligro» ends → the cut important one returns before the normal one
  assert.deepEqual(m.dicho, ["importante", "peligro", "importante"]);
  m.terminar(); assert.deepEqual(m.dicho.at(-1), "otra normal");
  const n = montar(); n.c.decir("a", 1); n.c.decir("b", 3); n.terminar(); assert.deepEqual(n.dicho, ["a", "b"], "a cut normal line is not read late");
  const q = montar(); q.c.decir("b", 3); assert.equal(q.c.decir("c", 3), "en-cola"); assert.deepEqual(q.paradas, [], "equal priority never cuts");
});

test("the engine's silence for ambient (0), empty and spaces-only text; long text is cut to the cap", () => {
  const m = montar();
  assert.equal(m.c.decir("fondo", 0), "ignorada");
  assert.equal(m.c.decir("   \n ", 1), "ignorada");
  m.c.decir("x".repeat(TEXTO_MAX + 100), 1);
  assert.equal(m.dicho[0].length, TEXTO_MAX);
  const w = montar(); w.c.decir("  hola \n  mundo ", 1); assert.equal(w.dicho[0], "hola mundo");
});

test("the same text twice within the window is said once; after it, again", () => {
  const m = montar();
  m.c.decir("Llegó alguien", 1); m.terminar();
  assert.equal(m.c.decir("Llegó alguien", 1), "repetida");
  m.avanzar(REPETIDO_MS + 1);
  assert.equal(m.c.decir("Llegó alguien", 1), "dicha");
});

test("what waits too long is dropped, never read late; safety never goes stale", () => {
  const m = montar();
  m.c.decir("hablando", 1); m.c.decir("normal", 1); m.c.decir("importante", 2.0 as 2); // cuts «hablando»
  m.avanzar(VIDA_MS[1] + 1);
  m.terminar(); // «importante» ends: «hablando» was cut (dropped), «normal» is stale
  assert.deepEqual(m.dicho, ["hablando", "importante"]);
  const s = montar(); s.c.decir("a", 3); s.c.decir("b", 3); s.avanzar(10 * 60_000); s.terminar();
  assert.deepEqual(s.dicho, ["a", "b"], "safety waits as long as it must");
});

test("the queue holds COLA_MAX: a newcomer pushes out the oldest of the lowest priority, never safety", () => {
  const m = montar();
  m.c.decir("ahora", 3);
  for (let i = 0; i < COLA_MAX + 3; i++) m.c.decir(`n${i}`, 1);
  assert.equal(m.c.estado().esperan.length, COLA_MAX);
  assert.deepEqual(m.c.estado().esperan.map((l) => l.texto), ["n3", "n4", "n5", "n6", "n7"], "the oldest normal ones left");
  m.c.decir("otro peligro", 3);
  assert.equal(m.c.estado().esperan.length, COLA_MAX);
  assert.equal(m.c.estado().esperan[0].texto, "otro peligro");
  const s = montar(); s.c.decir("a", 3); for (let i = 0; i < COLA_MAX + 2; i++) s.c.decir(`s${i}`, 3);
  assert.equal(s.c.estado().esperan.length, COLA_MAX + 2, "safety is never pushed out by lower priorities: it all waits (up to 2 × COLA_MAX)");
  for (let i = 0; i < 2 * COLA_MAX; i++) s.c.decir(`flood${i}`, 3);
  assert.equal(s.c.estado().esperan.length, 2 * COLA_MAX, "a flood of safety keeps the newest");
  assert.equal(s.c.estado().esperan.at(-1)!.texto, `flood${2 * COLA_MAX - 1}`);
});

test("ducking: down when something is said, back COLA_DUCK_MS after the last line (not between lines)", () => {
  const m = montar();
  m.c.decir("a", 1); m.c.decir("b", 1);
  assert.deepEqual(m.duck, [true]);
  m.terminar(); assert.deepEqual(m.duck, [true], "still ducked: «b» follows at once");
  m.terminar(); m.c.tic(); assert.deepEqual(m.duck, [true]);
  m.avanzar(COLA_DUCK_MS - 1); m.c.tic(); assert.deepEqual(m.duck, [true]);
  m.avanzar(2); m.c.tic(); assert.deepEqual(m.duck, [true, false]);
});

test("cortar() silences everything and returns the audio; turning the setting off does the same on the next tic", () => {
  const m = montar();
  m.c.decir("a", 1); m.c.decir("b", 1);
  m.c.cortar();
  assert.deepEqual(m.paradas, ["a"]); assert.deepEqual(m.c.estado(), { hablando: null, esperan: [], duck: false }); assert.deepEqual(m.duck, [true, false]);
  m.terminar(); assert.equal(m.dicho.length, 1, "the voice that was cut calling back late changes nothing");
  const o = montar(); o.c.decir("x", 1); o.c.decir("y", 1); o.activa.v = false; o.c.tic();
  assert.deepEqual(o.c.estado(), { hablando: null, esperan: [], duck: false });
  assert.equal(o.c.decir("z", 3), "ignorada", "off: nothing is queued");
});

test("a voice that throws is a lost line, not a stuck queue; importance maps to priority", () => {
  let t = 0; const dicho: string[] = [];
  const c = crearColaVoz({ ahora: () => t, salida: { hablar(x) { if (x === "mala") throw new Error("voz"); dicho.push(x); }, parar() {}, duck() { throw new Error("audio"); } } });
  c.decir("mala", 1); c.decir("buena", 1);
  assert.deepEqual(dicho, ["buena"]);
  assert.deepEqual([0, 1, 2, 3, undefined, 7].map((i) => prioridadDe(i)), [0, 1, 2, 3, 1, 1]);
  t += 1;
});
