// The page's «is the jump held» state (apps/plaza/salto-sostenido.ts): what it tells the sim and when.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearSaltoSostenido } from "../apps/plaza/salto-sostenido.ts";

test("salto sostenido: a key held is not released, let go is; before any press nothing is said", () => {
  const s = crearSaltoSostenido();
  assert.equal(s.soltado(), false, "never pressed: no bit (a bot-like input)");
  s.tecla(true); assert.equal(s.soltado(), false);
  s.tecla(false); assert.equal(s.soltado(), true);
});

test("salto sostenido: the on-screen button works the same, and the last control pressed is the one that counts", () => {
  const s = crearSaltoSostenido();
  s.boton(true); assert.equal(s.soltado(), false);
  s.boton(false); assert.equal(s.soltado(), true);
  s.tecla(true); assert.equal(s.soltado(), false, "the key took over");
  s.boton(false); assert.equal(s.soltado(), false, "the button going up changes nothing now");
});

test("salto sostenido: a jump from VR, AR or a pad is never reported as released", () => {
  const s = crearSaltoSostenido();
  s.tecla(true); s.tecla(false); assert.equal(s.soltado(), true);
  s.otro(); assert.equal(s.soltado(), false);
});
