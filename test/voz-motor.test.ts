// V3: the page's side of the engine voice (apps/plaza/voz-motor.ts) with a fake mouth: setting off = silence, on = said with the
// page's language, a higher importance cuts the line being said, Control cuts everything, no speechSynthesis = nothing mounted.
import { test, after } from "node:test";
import assert from "node:assert/strict";

const g = globalThis as unknown as Record<string, unknown>;
const teclas: Array<(e: { key: string; repeat: boolean }) => void> = [];
g.document = { addEventListener: (_: string, f: (e: { key: string; repeat: boolean }) => void) => { teclas.push(f); } };
const timers: Array<() => void> = [];
const setIntervalReal = g.setInterval;
g.setInterval = ((f: () => void) => { timers.push(f); return 0; }) as unknown;

const { montarVozMotor, decirVoz, vozMotorDuck } = await import("../apps/plaza/voz-motor.ts");
const { fijarIdioma } = await import("../packages/feature/src/idioma.ts");

test("no speech synthesis: nothing is mounted and decirVoz is a no-op", () => {
  montarVozMotor({ activa: () => true, sintesis: null, Habla: null });
  decirVoz("hola", 1);
  assert.equal(timers.length, 0);
  assert.equal(vozMotorDuck(), false);
});

test("the setting gates it; a line is spoken with the page language; importance cuts; Control cuts all", () => {
  const dichas: Array<{ texto: string; lang: string; fin: () => void }> = []; let cancelaciones = 0;
  class Utt { texto: string; lang = ""; rate = 1; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.texto = t; } }
  let encendida = false;
  montarVozMotor({
    activa: () => encendida,
    sintesis: { speak(u) { const x = u as Utt; dichas.push({ texto: x.texto, lang: x.lang, fin: () => x.onend?.() }); }, cancel() { cancelaciones++; } },
    Habla: Utt as never,
  });
  assert.equal(timers.length, 1, "one tick timer");
  decirVoz("apagada", 1);
  assert.equal(dichas.length, 0, "setting off: silence");
  encendida = true; fijarIdioma("es");
  decirVoz("Hola mundo", 1);
  assert.deepEqual(dichas.map((d) => [d.texto, d.lang]), [["Hola mundo", "es"]]);
  decirVoz("Cuidado, daño", 3);
  assert.equal(cancelaciones, 1, "safety cut the normal line");
  assert.equal(dichas.at(-1)!.texto, "Cuidado, daño");
  dichas.at(-1)!.fin(); // ends → the queue is empty, ducking tail then ends on ticks
  decirVoz("otra", 1); decirVoz("y otra", 1);
  teclas[0]({ key: "Control", repeat: false });
  assert.ok(cancelaciones >= 2, "Control cut what was being said");
  dichas.at(-1)!.fin(); // a voice cut calling back late changes nothing
  assert.equal(dichas.at(-1)!.texto, "otra", "the waiting line was dropped by the cut");
  const api = (g.__numinia as { voz: { estado(): { hablando: unknown; esperan: unknown[] } } }).voz;
  assert.deepEqual(api.estado().esperan, []);
});
after(() => { g.setInterval = setIntervalReal; });
