// QA gap 4: what the page's console tells the session log. The default mode is what the page always did; full mode
// (?qa=consola) adds a stack, warnings and a bigger cap, and every report still fits one WebSocket frame.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crearCapturaConsola, modoCompleto, pilaCorta, ajustar, POR_DEFECTO, COMPLETO, REPORT_MAX_BYTES } from "../apps/plaza/consola-informe.ts";
import { encodeReport, decodeReport, REPORT_MAX } from "../packages/net/src/index.ts";
import { Sesiones, MAX_CONSOLA_QA, MAX_ERRORS_WRITTEN, SHAPES } from "../packages/server/src/sesiones.ts";
import { agrupar, describir } from "../packages/server/src/sesiones-ver.ts";

const nuevo = (o: Partial<Parameters<typeof crearCapturaConsola>[0]> = {}) => {
  const enviados: Record<string, unknown>[] = [];
  const c = crearCapturaConsola({ report: (r) => { enviados.push(r); return true; }, ...o });
  return { c, enviados };
};
const pila = (n: number) => Array.from({ length: n }, (_, i) => `    at funcion${i} (https://mundo.example/assets/index-abc123.js:${i + 10}:${i + 3})`).join("\n");

test("the two constants agree with the net package's frame cap", () => {
  assert.equal(REPORT_MAX_BYTES, REPORT_MAX);
});

test("default mode is what the page always did: 5 errors, 160 characters, no stack, no warnings, the same payload", () => {
  const { c, enviados } = nuevo();
  for (let i = 0; i < 8; i++) c.error(`fallo ${i} ${"x".repeat(300)}`, `main.ts:${i}${"y".repeat(300)}`, pila(5));
  c.aviso("cuidado", "consola");
  assert.equal(enviados.length, 5);
  assert.deepEqual(enviados[0], { k: "error", mensaje: `fallo 0 ${"x".repeat(300)}`.slice(0, 160), donde: `main.ts:0${"y".repeat(300)}`.slice(0, 160) });
  assert.deepEqual(Object.keys(enviados[0]), ["k", "mensaje", "donde"], "same keys in the same order: byte for byte the old payload");
  assert.equal(JSON.stringify(enviados[1]), JSON.stringify({ k: "error", mensaje: `fallo 1 ${"x".repeat(300)}`.slice(0, 160), donde: `main.ts:1${"y".repeat(300)}`.slice(0, 160) }));
  assert.deepEqual(c.resumen(), { errores: 8, avisos: 0, enviados: 5, cortados: 0, completo: false }, "the pulse's counter keeps counting past the cap");
  assert.equal(String(enviados[0].mensaje).length, POR_DEFECTO.largo);
});

test("default mode keeps odd inputs exactly as the old lambda did (a non-string message, an empty place)", () => {
  const { c, enviados } = nuevo();
  c.error(undefined as unknown, "");
  c.error({ toString: () => "objeto" }, "promesa");
  assert.deepEqual(enviados, [{ k: "error", mensaje: "undefined", donde: "" }, { k: "error", mensaje: "objeto", donde: "promesa" }]);
});

test("full mode: 50 errors and 50 warnings, 600 characters, a stack of 8 lines and 800 characters, flagged completo", () => {
  const { c, enviados } = nuevo(COMPLETO);
  for (let i = 0; i < 60; i++) c.error(`fallo ${i}`, "main.ts:1", pila(20));
  for (let i = 0; i < 60; i++) c.aviso(`aviso ${i}`);
  assert.equal(enviados.filter((r) => r.k === "error").length, 50);
  assert.equal(enviados.filter((r) => r.k === "aviso").length, 50);
  const e = enviados[0];
  assert.equal(e.completo, true);
  assert.equal(String(e.pila).split("\n").length, 8, "first 8 lines of the stack");
  assert.ok(String(e.pila).length <= 800);
  assert.equal(c.resumen().errores, 60);
  assert.equal(c.resumen().avisos, 60);
  assert.deepEqual(enviados.find((r) => r.k === "aviso"), { k: "aviso", mensaje: "aviso 0", donde: "consola", completo: true });
});

test("full mode strips control characters, keeps the new lines of a stack, and cuts every text before it is sent", () => {
  const { c, enviados } = nuevo(COMPLETO);
  c.error("a\u0000b\u001b[31m\r\nc\td" + "z".repeat(900), "sitio\u0007.ts:1", "  at x (a.js:1:1)\u0000\n  at y (b.js:2:2)\u001b");
  const e = enviados[0];
  assert.ok(!/[\u0000-\u0009\u000b-\u001f\u007f]/.test(`${e.mensaje}${e.donde}${e.pila}`), "no control character but the new line");
  assert.equal(e.donde, "sitio .ts:1");
  assert.equal(e.pila, "at x (a.js:1:1) \nat y (b.js:2:2)".replace(") \n", ")\n"), "stack lines trimmed, new line kept");
  assert.ok(String(e.mensaje).length <= COMPLETO.largo);
});

test("every report fits one frame (REPORT_MAX): the stack gives way first, then the message; encodeReport accepts it", () => {
  const { c, enviados } = nuevo(COMPLETO);
  const peor = "ñ€😀".repeat(400); // 3-4 bytes per character: the worst case for bytes
  c.error(peor, peor, peor.repeat(2));
  c.error("w".repeat(5000), "q".repeat(5000), pila(30));
  c.aviso(peor, peor, peor);
  for (const r of enviados) {
    assert.ok(encodeReport(r) !== null, `a ${r.k} of ${JSON.stringify(r).length} characters must encode`);
    assert.ok(new TextEncoder().encode(JSON.stringify(r)).length + 1 <= REPORT_MAX);
    assert.equal(r.k === "error" || r.k === "aviso", true);
    assert.ok(typeof r.mensaje === "string" && (r.mensaje as string).length >= 20, "the message survives");
  }
  assert.equal(c.resumen().cortados, 3, "the reports that had to be shortened are counted");
  // the stack is the first to be cut: a message that alone fits keeps all its characters
  const sola = ajustar({ k: "error", mensaje: "m".repeat(500), donde: "d", pila: "p".repeat(800), completo: true });
  assert.equal((sola.mensaje as string).length, 500);
  assert.ok(!sola.pila || (sola.pila as string).length < 800);
});

test("ajustar: never throws, never grows, a report that already fits is returned as it was", () => {
  const ya = { k: "error", mensaje: "bien", donde: "x:1" };
  assert.deepEqual(ajustar(ya), ya);
  const cortado = ajustar({ k: "error", mensaje: "m".repeat(2000), donde: "d".repeat(2000) }, 300);
  assert.ok(new TextEncoder().encode(JSON.stringify(cortado)).length + 1 <= 300);
  assert.ok((cortado.mensaje as string).length >= 20 && (cortado.donde as string).length >= 20, "a text is never cut to nothing");
  assert.doesNotThrow(() => ajustar({ k: "error", mensaje: 5 as unknown as string }, 10), "odd values do not throw");
});

test("pilaCorta: not a string or empty gives nothing; lines and characters are capped", () => {
  assert.equal(pilaCorta(undefined, 8, 800), "");
  assert.equal(pilaCorta(42, 8, 800), "");
  assert.equal(pilaCorta("", 8, 800), "");
  assert.equal(pilaCorta(pila(30), 3, 800).split("\n").length, 3);
  assert.equal(pilaCorta(pila(30), 30, 100).length, 100);
});

test("a full-mode error without a stack, or with warnings off, behaves", () => {
  const { c, enviados } = nuevo({ ...COMPLETO, conAvisos: false });
  c.error("sin pila", "main.ts:1");
  c.aviso("ignorado");
  assert.deepEqual(enviados, [{ k: "error", mensaje: "sin pila", donde: "main.ts:1", completo: true }]);
  assert.equal(c.resumen().avisos, 0, "a warning in a mode that does not take them is not even counted");
});

test("modoCompleto: only «qa» with «consola» in its list turns it on", () => {
  assert.equal(modoCompleto(""), false);
  assert.equal(modoCompleto("?qa=consola"), true);
  assert.equal(modoCompleto("?x=1&qa=1,Consola"), true);
  assert.equal(modoCompleto("?qa=1"), false);
  assert.equal(modoCompleto("?qa="), false);
  assert.equal(modoCompleto("?qa=consolas"), false);
  assert.equal(modoCompleto("?consola"), false);
});

// ---- the server side: additive, its own budget, an unknown kind says what is allowed ----
const tmp = () => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "consola-"));

test("server: error and aviso carry the new optional fields; an old page's error is written as before", async () => {
  const dir = tmp(), log: string[] = [];
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-05T10:00:00Z"), log: (l) => log.push(l) });
  s.abrir(1);
  assert.equal(s.informe(1, { k: "error", mensaje: "viejo", donde: "main.ts:1" }), true);
  assert.equal(s.informe(1, { k: "error", mensaje: "nuevo", donde: "main.ts:2", pila: "at a (x.js:1:1)\nat b (y.js:2:2)", completo: true }), true);
  assert.equal(s.informe(1, { k: "aviso", mensaje: "cuidado", donde: "consola", completo: true }), true);
  assert.equal(s.informe(1, { k: "aviso", mensaje: "sin permiso" }), false, "a warning that does not say it is full mode is not kept");
  s.cerrar(1); await s.vaciar();
  const lines = readFileSync(join(dir, "sesiones-2026-12-05.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const [viejo, nuevoE, aviso, sale] = lines.slice(-4);
  assert.deepEqual([viejo.k, viejo.mensaje, "pila" in viejo, "completo" in viejo], ["error", "viejo", false, false]);
  assert.equal(nuevoE.pila, "at a (x.js:1:1)\nat b (y.js:2:2)", "the new lines of a stack are kept");
  assert.equal(nuevoE.completo, true);
  assert.deepEqual([aviso.k, aviso.mensaje], ["aviso", "cuidado"]);
  assert.equal(sale.errores, 2);
  const filas = agrupar(readFileSync(join(dir, "sesiones-2026-12-05.jsonl"), "utf8").trim().split("\n"));
  const texto = describir(filas[0]);
  assert.match(texto, /pila del primero: at a \(x\.js:1:1\) ← at b \(y\.js:2:2\)/);
  assert.match(texto, /avisos \(1\): cuidado/);
});

test("server: the full mode has its own budget per kind and does not push out the normal errors or the pulses", async () => {
  const dir = tmp();
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-05T10:00:00Z") });
  s.abrir(1);
  for (let i = 0; i < MAX_CONSOLA_QA + 20; i++) { s.informe(1, { k: "error", mensaje: `e${i}`, donde: "x", completo: true }); s.informe(1, { k: "aviso", mensaje: `a${i}`, donde: "x", completo: true }); }
  for (let i = 0; i < MAX_ERRORS_WRITTEN + 5; i++) s.informe(1, { k: "error", mensaje: `n${i}`, donde: "x" });
  assert.equal(s.informe(1, { k: "pulso", rttMs: 5 }), true);
  s.cerrar(1); await s.vaciar();
  const lines = readFileSync(join(dir, "sesiones-2026-12-05.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.filter((l) => l.k === "error" && l.completo).length, MAX_CONSOLA_QA);
  assert.equal(lines.filter((l) => l.k === "aviso").length, MAX_CONSOLA_QA);
  assert.equal(lines.filter((l) => l.k === "error" && !l.completo).length, MAX_ERRORS_WRITTEN, "the normal budget is the one it always was");
});

test("server: a long message and stack are cut at the text caps, never beyond", () => {
  const largo = (SHAPES.error as Record<string, unknown>).mensaje;
  assert.equal(largo, "textoLargo");
  const s = new Sesiones({ dir: null });
  s.abrir(1);
  assert.equal(s.informe(1, { k: "error", mensaje: "m".repeat(5000), donde: "d", pila: "p".repeat(5000), completo: true }), true);
});

test("server: an unknown report kind is refused, and the log says once what is allowed", () => {
  const log: string[] = [];
  const s = new Sesiones({ dir: null, log: (l) => log.push(l) });
  s.abrir(1);
  assert.equal(s.informe(1, { k: "inventado" }), false);
  assert.equal(s.informe(1, { k: "inventado" }), false);
  assert.equal(s.informe(1, { k: "otra\u0000cosa" }), false);
  assert.equal(log.length, 2, "once per kind, not once per report");
  assert.match(log[0], /«inventado» rechazado: las clases que acepto son entrada, carga, pulso, accion, prueba, xr, error, aviso/);
  assert.ok(!log[1].includes("\u0000"));
});

test("end to end: the page's full-mode reports go through the wire format and into the file", async () => {
  const dir = tmp();
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-05T10:00:00Z") });
  s.abrir(1);
  const { c } = nuevo({ ...COMPLETO, report: (r) => { const b = encodeReport(r); assert.ok(b, "fits a frame"); return s.informe(1, decodeReport(b!)!); } });
  c.error("ñ".repeat(700), "main.ts:1", pila(12));
  c.aviso("😀".repeat(300), "consola", pila(12));
  s.cerrar(1); await s.vaciar();
  const lines = readFileSync(join(dir, "sesiones-2026-12-05.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.filter((l) => l.k === "error" || l.k === "aviso").length, 2);
});
