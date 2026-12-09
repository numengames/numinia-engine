// A world's own phrase for a button often starts with the key («E: pulsar», the house convention in disparadores.json). The page
// already draws the key in its own badge (and the person may have moved «use» to another key, a phone has no key at all, the
// headset says «trigger»), so the key written in the words is dropped before showing them: no «E  E: pulsar», no big phone
// button called «E:».
import { test } from "node:test";
import assert from "node:assert/strict";
import { contextoDe, promptVisible, sinTecla } from "../packages/client/src/movil.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";

test("a key written at the start of a world's phrase is dropped", () => {
  assert.equal(sinTecla("E: pulsar"), "pulsar");
  assert.equal(sinTecla("E: press"), "press");
  assert.equal(sinTecla("e:pulsar el Botón rojo"), "pulsar el Botón rojo");
  assert.equal(sinTecla("  F :  abrir la puerta"), "abrir la puerta");
  assert.equal(sinTecla("pulsar Botón rojo"), "pulsar Botón rojo", "no key, nothing changes");
  assert.equal(sinTecla("Nota: lee el cartel"), "Nota: lee el cartel", "a word before a colon is not a key");
  assert.equal(sinTecla("E:"), "E:", "a key with nothing after it stays as written (never an empty prompt)");
});

test("what the page shows has no key in the words, in both languages", () => {
  assert.equal(promptVisible("E: pulsar", "es"), "pulsar");
  assert.equal(promptVisible("E: pulsar", "en"), "press");
  assert.equal(promptVisible("E: press", "en"), "press");
  assert.equal(promptVisible("E: pulsar Botón rojo", "en"), "press Botón rojo");
});

test("the big phone button takes its word from the phrase, not from the key", () => {
  fijarIdioma("es");
  assert.equal(contextoDe("E: pulsar").verbo, "Pulsar");
  assert.equal(contextoDe("E: hablar con Lumen").verbo, "Hablar");
});
