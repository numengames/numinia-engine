// A floating panel moves by its title bar (apps/plaza/arrastrar.ts) and always keeps a piece inside the window, so it
// can be grabbed again after a resize or a drag past the edge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dentroDeVentana, ASA } from "../apps/plaza/arrastrar.ts";

const ventana = { w: 1280, h: 720 }, caja = { w: 420, h: 500 };

test("a spot inside the window stays where it was dropped", () => {
  assert.deepEqual(dentroDeVentana(100, 50, caja, ventana), { x: 100, y: 50 });
});

test("the title bar never leaves the top, and a strip of the panel always stays on screen", () => {
  assert.deepEqual(dentroDeVentana(-5000, -30, caja, ventana), { x: 0, y: 0 });
  const lejos = dentroDeVentana(5000, 5000, caja, ventana);
  assert.equal(lejos.y, ventana.h - ASA, "the title bar stays reachable at the bottom");
  assert.ok(ventana.w - lejos.x >= ASA * 2, "a piece of the panel stays reachable on the right");
});

test("a panel wider than the window can slide left until its right edge, never further", () => {
  const ancha = { w: 1600, h: 400 };
  assert.equal(dentroDeVentana(-9000, 0, ancha, ventana).x, 1280 - 1600);
  assert.equal(dentroDeVentana(10.6, 20.4, ancha, ventana).x, 11);
});
