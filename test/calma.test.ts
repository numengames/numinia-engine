// V7 part 1: «reduce motion» and the flash limiter for what the view draws by itself (packages/render/src/calma-politica.ts), plus the
// wiring: the page hands the screen's limiter to the view, and the view asks it before a beam swells, a bubble flashes or a trip's light begins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dtPropio, puedeDestellar, titileo } from "../packages/render/src/calma-politica.ts";
import { crearLimitadorDestellos, DESTELLOS_POR_S_MAX } from "../packages/feature/src/destellos.ts";

test("calma: the scene's own clocks stand still with reduce motion and run normally without it", () => {
  assert.equal(dtPropio(0.016, true), 0);
  assert.equal(dtPropio(0.016, false), 0.016);
});

test("calma: with reduce motion no flash begins and the limiter is not even asked", () => {
  let preguntas = 0;
  assert.equal(puedeDestellar(true, () => { preguntas++; return true; }), false);
  assert.equal(preguntas, 0, "a flash that never happens must not use up the budget of one that may");
});

test("calma: without a limiter wired a flash is allowed; with one it follows the limiter", () => {
  assert.equal(puedeDestellar(false), true);
  assert.equal(puedeDestellar(false, () => false), false);
});

test("calma: beams, bubbles and trip lights asking the screen's limiter together never start more than 3 in any second", () => {
  const t = { now: 0 };
  const pantalla = crearLimitadorDestellos(() => t.now);
  const pedir = () => pantalla.pedir();
  const inicios: number[] = [];
  // three askers (a beam's swell, a bubble's flash, a trip's light) each asking every 100 ms for 10 s
  for (t.now = 0; t.now < 10_000; t.now += 100) for (let quien = 0; quien < 3; quien++) if (puedeDestellar(false, pedir)) inicios.push(t.now);
  assert.ok(inicios.length > 0);
  for (const a of inicios) assert.ok(inicios.filter((b) => b >= a && b < a + 1000).length <= DESTELLOS_POR_S_MAX, `window at ${a} ms`);
});

test("calma: the hologram's shimmer is steady (1) with reduce motion and stays in 0.4..1 otherwise", () => {
  for (let t = 0; t < 30; t += 0.013) assert.equal(titileo(t, true), 1);
  let min = 1, max = 0;
  for (let t = 0; t < 30; t += 0.013) { const v = titileo(t, false); min = Math.min(min, v); max = Math.max(max, v); }
  assert.ok(min >= 0.4 && max <= 1, `range ${min}..${max}`);
  assert.ok(max - min > 0.05, "it does shimmer when motion is allowed");
});

test("calma: the wiring — page hands the screen limiter to the view; the view asks it (with reduce motion) before every flash", () => {
  const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const main = leer("apps/plaza/main.ts"), render = leer("packages/render/src/index.ts");
  assert.match(main, /destellos: \(\) => destellosDePantalla\(\)\.pedir\(\)/, "the plaza passes THE limiter of the screen");
  assert.match(render, /rayoDestello\(\): void \{ if \(rayoQuieto \|\| !puedeDestellar\(quieto\(\), opts\.destellos\)\) return;/, "mission swell");
  assert.match(render, /burbujaDestello\(t: Target\): void \{ if \(puedeDestellar\(quieto\(\), opts\.destellos\)\)/, "bubble flash");
  assert.match(render, /crearTeletransporte\(\{[^}]*luzPermitida: \(\) => puedeDestellar\(quieto\(\), opts\.destellos\)/, "trip light");
  assert.match(render, /rayoQuieto, \(\) => puedeDestellar\(quieto\(\), opts\.destellos\)\)/, "arrival swell of a beam");
  assert.match(render, /naturaleza\.actualizar\(dtPropioS\)/, "nature clock");
  assert.match(render, /elementos\.actualizar\(dtPropioS\)/, "water, fire and particles clock");
  assert.match(render, /crearSalon\(\{[^}]*quieto: \(\) => quieto\(\)/, "hologram shimmer");
});
