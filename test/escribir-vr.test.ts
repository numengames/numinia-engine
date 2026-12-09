// J3c (typing in VR): the capability choice, the dictation states, the controller with a fake recogniser and a fake chat box,
// and the panel's entry row (layout, hit test, press). No browser: the e2e leg tools/e2e-piernas/menu-vr.mjs walks the real page.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { formasDeEscribir, vistaEntrada, recortarBytes, textoErrorDictado, BYTES_MAX, type Capacidades } from "../apps/plaza/escribir-vr-logica.ts";
import { leerCapacidades, montarEscribirVR, type Reconocedor } from "../apps/plaza/escribir-vr.ts";
import { FRASES, TEXTO, disposicion, gradosDePx, ultimosMensajes } from "../packages/render/src/menu-chat.ts";
import { LIENZO, CONTENIDO, BOTON_MIN, idBoton, type Rect } from "../packages/render/src/menu-vr.ts";
import { createMenuInvocado, type Proveedor, type ContenidoChat } from "../packages/render/src/menu-invocado.ts";

const lienzoFalso = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" ? () => ({ data: new Uint8ClampedArray(4) }) : () => undefined), set: () => true }) });
(globalThis as { document?: unknown }).document ??= { createElement: lienzoFalso };

const caps = (o: Partial<Capacidades> = {}): Capacidades => ({ inmersivo: true, tecladoSistema: false, dictado: false, ...o });

// ── the choice, by capability ─────────────────────────────────────────────────────────────────────────────────
test("capability choice: outside a headset session nothing is offered; inside, what the browser can, keyboard first", () => {
  assert.deepEqual(formasDeEscribir(caps({ inmersivo: false, tecladoSistema: true, dictado: true })), []);
  assert.deepEqual(formasDeEscribir(caps()), []);
  assert.deepEqual(formasDeEscribir(caps({ tecladoSistema: true })), ["teclado"]);
  assert.deepEqual(formasDeEscribir(caps({ dictado: true })), ["dictado"]);
  assert.deepEqual(formasDeEscribir(caps({ tecladoSistema: true, dictado: true })), ["teclado", "dictado"]);
});
test("capabilities are read from what exists, never from a browser name", () => {
  class Falso {}
  assert.deepEqual(leerCapacidades({}, true), { inmersivo: true, tecladoSistema: false, dictado: false });
  assert.deepEqual(leerCapacidades({ virtualKeyboard: {} }, true), { inmersivo: true, tecladoSistema: true, dictado: false });
  assert.deepEqual(leerCapacidades({ cajaEnfocable: true, SpeechRecognition: Falso as never }, true), { inmersivo: true, tecladoSistema: true, dictado: true });
  assert.deepEqual(leerCapacidades({ cajaEnfocable: false, SpeechRecognition: null }, true), { inmersivo: true, tecladoSistema: false, dictado: false });
  assert.equal(leerCapacidades({ virtualKeyboard: {} }, false).inmersivo, false);
});
test("the entry row: ids per state, at most two buttons, a clear line when nothing can be offered", () => {
  const ids = (c: Capacidades, d: Parameters<typeof vistaEntrada>[1], k = false) => vistaEntrada(c, d, k).botones.map((b) => b.id);
  assert.deepEqual(ids(caps({ tecladoSistema: true, dictado: true }), { fase: "reposo" }), ["teclado", "dictar"]);
  assert.deepEqual(ids(caps({ tecladoSistema: true }), { fase: "reposo" }), ["teclado"]);
  assert.deepEqual(ids(caps({ dictado: true }), { fase: "reposo" }), ["dictar"]);
  assert.deepEqual(ids(caps({ tecladoSistema: true, dictado: true }), { fase: "reposo" }, true), ["cancelar", "dictar"], "an open keyboard offers closing it");
  assert.deepEqual(ids(caps({ dictado: true }), { fase: "escuchando" }), ["cancelar"]);
  assert.deepEqual(ids(caps({ dictado: true }), { fase: "revisar", texto: "hola" }), ["enviar", "repetir"]);
  assert.deepEqual(ids(caps({ dictado: true }), { fase: "error", why: "x" }), ["dictar"]);
  for (const c of [caps({ tecladoSistema: true, dictado: true }), caps()]) for (const d of [{ fase: "reposo" }, { fase: "escuchando" }, { fase: "revisar", texto: "a" }, { fase: "error", why: "b" }] as const) assert.ok(vistaEntrada(c, d, false).botones.length <= 2);
  const nada = vistaEntrada(caps(), { fase: "reposo" }, false);
  assert.deepEqual(nada.botones, []); assert.match(nada.nota, /phrase|frase/i, "the fallback line points to the quick phrases");
  assert.match(vistaEntrada(caps({ dictado: true }), { fase: "revisar", texto: "qué tal" }, false).nota, /qué tal/, "what was heard is shown before it is sent");
  assert.equal(vistaEntrada(caps({ dictado: true }), { fase: "error", why: "motivo" }, false).nota, "motivo");
});
test("a dictated line is cut to the chat's 200 bytes on a word, never in the middle of a letter, and is one clean line", () => {
  assert.equal(recortarBytes("  hola\n  qué\ttal  "), "hola qué tal");
  const largo = "palabra ".repeat(60), c = recortarBytes(largo);
  assert.ok(new TextEncoder().encode(c).length <= BYTES_MAX); assert.ok(c.endsWith("palabra")); assert.ok(c.length > 100);
  const acentos = recortarBytes("é".repeat(150)); assert.ok(new TextEncoder().encode(acentos).length <= BYTES_MAX); assert.ok(!acentos.includes("\ufffd"));
  assert.equal(recortarBytes(""), "");
});
test("recogniser errors say what to do; an abort says nothing", () => {
  for (const c of ["not-allowed", "service-not-allowed", "no-speech", "audio-capture", "network", "weird"]) assert.ok(textoErrorDictado(c).length > 10, c);
  assert.equal(textoErrorDictado("aborted"), "");
});

// ── the controller, with a fake recogniser and a fake chat box ─────────────────────────────────────────────────
function montaje(o: { env?: Parameters<typeof leerCapacidades>[0]; inmersivo?: boolean; enFoco?: () => unknown; decir?: (t: string) => { ok: boolean; why?: string } } = {}) {
  const regs: FalsoReco[] = [];
  class FalsoReco implements Reconocedor {
    lang = ""; continuous = true; interimResults = true; maxAlternatives = 0; iniciado = 0; abortado = 0;
    onresult: Reconocedor["onresult"] = null; onerror: Reconocedor["onerror"] = null; onend: Reconocedor["onend"] = null;
    constructor() { regs.push(this); }
    start() { this.iniciado++; } stop() {} abort() { this.abortado++; }
    oye(texto: string) { this.onresult?.({ results: [Object.assign([{ transcript: texto }], { isFinal: true })] }); this.onend?.(); }
  }
  const caja = { abierto: false, abrir() { this.abierto = true; }, cerrar() { this.abierto = false; } };
  const dicho: string[] = [], notas: string[] = [], pendientes: (() => void)[] = [];
  const inmersivo = { v: o.inmersivo ?? true };
  const e = montarEscribirVR({ caja, decir: o.decir ?? ((t) => { dicho.push(t); return { ok: true }; }), nota: (t) => notas.push(t), inmersivo: () => inmersivo.v,
    env: () => ({ cajaEnfocable: true, SpeechRecognition: FalsoReco as never, idioma: () => "es", ...o.env }), enFoco: o.enFoco, cajaEl: o.enFoco ? "caja" : undefined, esperar: (f) => { pendientes.push(f); } });
  return { e, caja, dicho, notas, regs, inmersivo, correrEsperas: () => { while (pendientes.length) pendientes.shift()!(); } };
}
test("keyboard: pressing «teclado» opens the chat box; if the box does not keep focus the button says so instead of staying dead", () => {
  const bien = montaje({ enFoco: () => "caja" });
  bien.e.pulsar("teclado"); assert.equal(bien.caja.abierto, true); bien.correrEsperas(); assert.equal(bien.caja.abierto, true, "focus kept: the keyboard is up");
  assert.deepEqual(bien.e.vista().botones.map((b) => b.id), ["cancelar", "dictar"]);
  bien.e.pulsar("cancelar"); assert.equal(bien.caja.abierto, false);
  const mal = montaje({ enFoco: () => "otra cosa" });
  mal.e.pulsar("teclado"); mal.correrEsperas();
  assert.equal(mal.caja.abierto, false); assert.equal(mal.e.estado().fase, "error"); assert.match(mal.e.vista().nota, /keyboard|teclado/i);
});
test("dictation: listen → heard text waits → «enviar» says it near through the page's chat; nothing is sent by itself", () => {
  const m = montaje();
  m.e.pulsar("dictar");
  assert.equal(m.regs.length, 1); assert.equal(m.regs[0].iniciado, 1); assert.equal(m.regs[0].lang, "es"); assert.equal(m.regs[0].continuous, false); assert.equal(m.regs[0].interimResults, false);
  assert.equal(m.e.estado().fase, "escuchando");
  m.regs[0].oye("  hola  a todos ");
  assert.deepEqual(m.e.estado(), { fase: "revisar", texto: "hola a todos" }); assert.deepEqual(m.dicho, [], "heard is not sent");
  m.e.pulsar("enviar"); assert.deepEqual(m.dicho, ["hola a todos"]); assert.equal(m.e.estado().fase, "reposo");
});
test("dictation: «repetir» listens again; a refused line stays for another try with a note", () => {
  let acepta = false;
  const m = montaje({ decir: () => (acepta ? { ok: true } : { ok: false, why: "Estás en silencio" }) });
  m.e.pulsar("dictar"); m.regs[0].oye("uno");
  m.e.pulsar("enviar"); assert.deepEqual(m.notas, ["Estás en silencio"]); assert.deepEqual(m.e.estado(), { fase: "revisar", texto: "uno" });
  acepta = true; m.e.pulsar("enviar"); assert.equal(m.e.estado().fase, "reposo");
  m.e.pulsar("dictar"); m.regs[1].oye("dos"); m.e.pulsar("repetir"); assert.equal(m.regs.length, 3); assert.equal(m.e.estado().fase, "escuchando");
});
test("dictation: silence and errors end in a clear line; «cancelar» stops; leaving VR stops and closes", () => {
  const m = montaje();
  m.e.pulsar("dictar"); m.regs[0].onend?.(); assert.equal(m.e.estado().fase, "error", "ended with nothing heard");
  m.e.pulsar("dictar"); m.regs[1].onerror?.({ error: "not-allowed" }); assert.deepEqual(m.e.estado(), { fase: "error", why: textoErrorDictado("not-allowed") });
  m.e.pulsar("dictar"); m.e.pulsar("cancelar"); assert.equal(m.regs[2].abortado, 1); assert.equal(m.e.estado().fase, "reposo");
  m.e.pulsar("dictar"); m.inmersivo.v = false; m.e.vista(); assert.equal(m.e.estado().fase, "reposo"); assert.equal(m.regs[3].abortado, 1);
});
test("dictation: a recogniser that throws is an error line, not a crash; no recogniser = no button", () => {
  const roto = montaje({ env: { SpeechRecognition: class { constructor() { throw new Error("no"); } } as never } });
  roto.e.pulsar("dictar"); assert.equal(roto.e.estado().fase, "error");
  const sin = montaje({ env: { SpeechRecognition: null, cajaEnfocable: false } });
  assert.deepEqual(sin.e.vista().botones, []); assert.deepEqual(sin.e.formas(), []);
});
test("a long dictation is cut to what the chat takes before it is shown", () => {
  const m = montaje(); m.e.pulsar("dictar"); m.regs[0].oye("palabra ".repeat(80));
  const e = m.e.estado(); assert.equal(e.fase, "revisar");
  if (e.fase === "revisar") assert.ok(new TextEncoder().encode(e.texto).length <= BYTES_MAX);
});

// ── the panel: the entry row's layout and presses ──────────────────────────────────────────────────────────────
test("layout with the entry row: inside the content, no overlaps, buttons big enough, room for 6 lines; without it nothing moved", () => {
  const sin = disposicion(), con = disposicion(true);
  assert.deepEqual(sin.frases, con.frases); assert.equal(sin.lineasCaben >= 6, true);
  const dentro = (r: Rect) => r.x >= CONTENIDO.x && r.y >= CONTENIDO.y && r.x + r.w <= CONTENIDO.x + CONTENIDO.w && r.y + r.h <= CONTENIDO.y + CONTENIDO.h;
  const cruza = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.equal(con.entrada.length, 2);
  for (const r of [con.mensajes, ...con.entrada]) assert.ok(dentro(r), JSON.stringify(r));
  for (const r of con.entrada) { assert.ok(r.w >= BOTON_MIN && r.h >= BOTON_MIN); for (const o of [con.mensajes, con.nota, con.titulo, ...con.frases]) assert.ok(!cruza(r, o), "the entry row overlaps something"); }
  assert.ok(!cruza(con.entrada[0], con.entrada[1]));
  assert.ok(con.lineasCaben >= 6, `room for ${con.lineasCaben} lines with the entry row`);
  assert.ok(gradosDePx(TEXTO.frase) >= 1.2);
});
function panel(lineas: never[], pulsados: string[], conEntrada: boolean) {
  const m = createMenuInvocado({ scene: new THREE.Scene(), ahora: () => 1000, salir: () => {} });
  const contenido = (): ContenidoChat => ({ tipo: "chat", titulo: "Chat", mensajes: ultimosMensajes(lineas), vacio: "nada", nota: "una nota",
    entrada: conEntrada ? [{ texto: "Teclado", accion: () => { pulsados.push("teclado"); } }, { texto: "Dictar", accion: () => { pulsados.push("dictar"); } }] : undefined,
    frases: FRASES.map((texto) => ({ texto, accion: () => { pulsados.push(texto); } })) });
  m.proveedor({ contenido: (v) => (v === "chat" ? contenido() : { tipo: "lista", vacio: "", filas: [] }), desactivadas: () => new Set() } as Proveedor);
  return { m, ojo: new THREE.Vector3(0, 1.6, 0), mira: new THREE.Vector3(0, 0, -1) };
}
test("panel: the entry buttons come after the six phrases (their ids do not move), are found by the ray and run their action", () => {
  const pulsados: string[] = [], { m, ojo, mira } = panel([], pulsados, true);
  m.abrir(ojo, mira, "chat");
  assert.equal(m.estado().botones, FRASES.length + 2);
  const p = m.paneles()[0], d = disposicion(true);
  const uv = (r: Rect) => new THREE.Vector2((r.x + r.w / 2) / LIENZO.w, 1 - (r.y + r.h / 2) / LIENZO.h);
  d.frases.forEach((r, i) => assert.equal(p.fila(uv(r)), idBoton(i), `phrase ${i} keeps its id`));
  assert.equal(p.fila(uv(d.entrada[0])), idBoton(FRASES.length)); assert.equal(p.fila(uv(d.entrada[1])), idBoton(FRASES.length + 1));
  p.pulsar!(idBoton(FRASES.length)); p.pulsar!(idBoton(FRASES.length + 1)); p.pulsar!(idBoton(0));
  assert.deepEqual(pulsados, ["teclado", "dictar", FRASES[0]]);
});
test("panel: without an entry row (a browser that can neither) there are only the six phrases, as before", () => {
  const { m, ojo, mira } = panel([], [], false);
  m.abrir(ojo, mira, "chat"); assert.equal(m.estado().botones, FRASES.length);
});
