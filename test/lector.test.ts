// 2026-12-07: «Listen» in a conversation and the quest card a person opens beside them. The pure half of the reader
// (apps/plaza/lector-logica.ts: sentences, where the voice is, clock, speeds) and the offer over the real plug: a line that
// offers a quest carries its card (title, summary, steps, rewards); a line that offers none carries nothing more.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { lectorAventura } from "../packages/server/src/aventura.ts";
import { crearMisiones } from "../features/misiones/server.ts";
import { crearCliente, ofertaDe } from "../features/misiones/client.ts";
import { frases, inicios, situar, letraHablada, pesoHablado, reloj, siguienteRitmo, RITMOS, inicioDeFrase, palabraEn, palabrasAtras, duracion, tituloDe } from "../apps/plaza/lector-logica.ts";
import { minutosDe } from "../apps/plaza/dialogo.ts";

test("frases: one sentence per utterance, a long one cut at a comma or a space, never inside a word", () => {
  assert.deepEqual(frases("Hola, viajera. ¿Vienes del puerto? Sí."), ["Hola, viajera.", "¿Vienes del puerto?", "Sí."]);
  assert.deepEqual(frases("Cuesta 3.5 monedas. Ya."), ["Cuesta 3.5 monedas.", "Ya."], "a decimal point is not a full stop");
  assert.deepEqual(frases("sin punto final"), ["sin punto final"]);
  const larga = `${"palabra ".repeat(30)}y luego, ${"otra ".repeat(30)}fin.`;
  const ps = frases(larga);
  assert.ok(ps.length > 1 && ps.every((p) => p.length <= 220), "every part fits a browser's utterance");
  assert.equal(ps.join(" ").replace(/\s+/g, " "), larga.replace(/\s+/g, " ").trim(), "joined, the parts are the text");
  for (const p of ps) assert.ok(!/^\S*[a-z]$/.test(p.split(" ").at(-1)!) || larga.includes(`${p} `) || larga.endsWith(p), "cut between words");
});

test("inicios and situar: where each sentence starts and which one holds a character", () => {
  const t = "Uno dos. Tres cuatro. Cinco.";
  const ps = frases(t), ss = inicios(t, ps);
  assert.deepEqual(ss, [0, 9, 22]);
  assert.deepEqual(situar(ss, 0), { indice: 0, desplazamiento: 0 });
  assert.deepEqual(situar(ss, 14), { indice: 1, desplazamiento: 5 });
  assert.deepEqual(situar(ss, 27), { indice: 2, desplazamiento: 5 });
});

test("the voice's place without word boundaries: digits weigh what they are read as, clamped to the end", () => {
  assert.equal(pesoHablado("casa"), 4);
  assert.ok(pesoHablado("1920") > 4 * 5, "four digits are said as more than four letters");
  assert.equal(letraHablada("hola mundo", 0), 0);
  assert.equal(letraHablada("hola mundo", 5), 5, "after «hola» and its pause the voice is at «mundo»");
  assert.equal(letraHablada("hola mundo", 999), 10);
});

test("clock, speeds, the head of a sentence, the word under the light and the ink behind it", () => {
  assert.equal(reloj(0), "0:00"); assert.equal(reloj(65.4), "1:05"); assert.equal(reloj(-3), "0:00");
  assert.equal(duracion(180, 1), 60); assert.equal(duracion(180, 2), 30);
  let r = 1; const vistos: number[] = [];
  for (let i = 0; i < RITMOS.length; i++) { r = siguienteRitmo(r); vistos.push(r); }
  assert.deepEqual(vistos, [1.25, 1.5, 2, 0.75, 1], "one button steps through every speed and back");
  assert.equal(siguienteRitmo(3), 1, "an unknown speed goes back to 1×");
  const t = "Ve al pilar. Luego vuelve conmigo.";
  assert.equal(inicioDeFrase(t, 20), 13);
  assert.equal(inicioDeFrase(t, 3), 0);
  assert.deepEqual(palabraEn(t, 14), [13, 18]);
  assert.deepEqual(palabraEn(t, 999).length, 2);
  assert.equal(palabrasAtras(t, 26, 2), 13, "two words behind «conmigo»… is «Luego»");
  assert.equal(minutosDe("una frase corta"), "· <1 min");
  assert.equal(minutosDe("palabra ".repeat(400)), "· ~2 min");
});

const leer = lectorAventura(new URL("../aventuras/ejemplo", import.meta.url).pathname);
const EJEMPLO = { misiones: leer("misiones"), pnj: leer("pnj"), cosas: leer("cosas") };
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };

test("a line that offers a quest carries its card (title, summary, steps, rewards); one that offers none carries nothing more", () => {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: crearMisiones({ aventura: EJEMPLO }), log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), now: () => Date.parse("2026-10-15T12:00:00Z") });
  const cli = crearCliente(), t = inst.join(0), eventos: Record<string, unknown>[] = [];
  const s = new ClientSession(t, { features: cli.parts, identity: keeper(), view: { label() {}, bounce() {}, place() {}, tag() {} } });
  s.features.tap?.((f, e, m) => { if (f === "pnj" && e === "dialogo") eventos.push(m); });
  const pump = (n = 2) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(3);
  inst.sim.tf.cols.x[s.entity] = fx(2); inst.sim.tf.cols.z[s.entity] = fx(-2); pump(12);
  const m = cli.misiones;
  assert.ok(s.features.use("pnj", "alma").ok); pump(2);
  const primera = m.dialogo()!;
  assert.equal(primera.oferta, undefined, "the greeting offers no quest: a plain conversation");
  m.elegir(1); pump(2);
  const d = m.dialogo()!;
  assert.match(d.texto, /pilar dorado/);
  const o = d.oferta!;
  assert.ok(o, "the line that offers «primeros-pasos» carries its card");
  assert.equal(o.mision, "primeros-pasos");
  assert.ok(o.titulo.length > 0 && o.resumen.length > 0);
  assert.ok(o.objetivos.length >= 2, "one step per line");
  assert.ok(o.objetivos.every((x) => x.length > 0));
  if (eventos.length) assert.equal(String(eventos.at(-1)!.mision), "primeros-pasos");
  // the pure reading of the event: empty = no offer
  assert.equal(ofertaDe({ mision: "" }), undefined);
  assert.deepEqual(ofertaDe({ mision: "x", titulo: "T", resumen: "R", objetivos: "a\n\n b ", premios: "Insignia «Y»" }), { mision: "x", titulo: "T", resumen: "R", objetivos: ["a", "b"], premios: "Insignia «Y»" });
});

test("tituloDe: the bar of a book page is named after its first block with words, tidy and never too long", () => {
  assert.equal(tituloDe([]), "");
  assert.equal(tituloDe(["", "  \n "]), "");
  assert.equal(tituloDe(["  El   faro\n del puerto ", "Relato largo."]), "El faro del puerto", "whitespace collapsed");
  assert.equal(tituloDe(["", "Insignia", "otra"]), "Insignia", "an empty first block is skipped");
  const largo = tituloDe([`${"palabra ".repeat(30)}fin`], 40);
  assert.ok(largo.length <= 41 && largo.endsWith("…") && !largo.includes("palabr…"), "cut at a word with an ellipsis");
  assert.equal(tituloDe(["x".repeat(200)], 10), `${"x".repeat(9)}…`, "a single long word is cut at the limit");
});
