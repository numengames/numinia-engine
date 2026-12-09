// QA1 (D-130): the one switch of QA mode. The server allows it; only then does the page list the setting and read ?qa=;
// a QA session carries a `qa` mark in its entry and pulse reports, a normal one writes byte-identical reports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { LENTES_QA, estadoQA, lentesDeUrl, marcaQA, qaPermitida } from "../packages/client/src/qa.ts";
import { AJUSTES_MOTOR, GRUPOS_MOTOR, crearAjustes, crearCapacidades, leerNavegador } from "../packages/client/src/ajustes.ts";
import { CAPACIDADES } from "../packages/client/src/capacidades.ts";
import { Sesiones, SHAPES } from "../packages/server/src/sesiones.ts";
import { startServer } from "../packages/server/src/server.ts";
import { MSG, encodeReport } from "../packages/net/src/index.ts";

test("qaPermitida: only a literal qa: true in /status allows QA; a missing field, a string, null or a failed fetch is no", () => {
  assert.equal(qaPermitida({ qa: true }), true);
  for (const mal of [null, undefined, {}, { qa: false }, { qa: "true" }, { qa: 1 }, "qa", 7]) assert.equal(qaPermitida(mal), false, JSON.stringify(mal));
});

test("lentesDeUrl: a list of known lenses, in the plan's order, no repeats; unknown ones are said back, never applied", () => {
  assert.deepEqual(lentesDeUrl(undefined), { pedida: false, lentes: [], ignoradas: [] });
  assert.deepEqual(lentesDeUrl("?debug"), { pedida: false, lentes: [], ignoradas: [] });
  assert.deepEqual(lentesDeUrl("?qa=graficos,movimiento"), { pedida: true, lentes: ["movimiento", "graficos"], ignoradas: [] });
  assert.deepEqual(lentesDeUrl("?qa=Red, red ,CONSUMO"), { pedida: true, lentes: ["consumo", "red"], ignoradas: [] });
  assert.deepEqual(lentesDeUrl("?x=1&qa=movimiento;sonido,volar,sonido"), { pedida: true, lentes: ["movimiento"], ignoradas: ["sonido", "volar"] });
  for (const todas of ["?qa", "?qa=", "?qa=todas", "?qa=all", "?qa=1"]) assert.deepEqual(lentesDeUrl(todas).lentes, [...LENTES_QA], todas);
  for (const no of ["?qa=0", "?qa=no", "?qa=false", "?qa=off"]) assert.deepEqual(lentesDeUrl(no), { pedida: false, lentes: [], ignoradas: [] }, no);
  assert.deepEqual(lentesDeUrl("?qa=" + "x".repeat(100) + ",a,b,c,d,e,f,g,h,i").ignoradas.length, 8, "at most 8 said back");
  assert.equal(lentesDeUrl("?qa=" + "x".repeat(100)).ignoradas[0]!.length, 24, "cut at 24 characters");
  assert.deepEqual(LENTES_QA, ["movimiento", "graficos", "consumo", "interfaz", "accesibilidad", "red", "funcionamiento"]);
});

test("estadoQA: nothing happens unless the server allows it; allowed, the address or the setting switches it on", () => {
  const no = estadoQA({ status: { qa: false }, search: "?qa=movimiento,volar", ajuste: true });
  assert.deepEqual(no, { permitida: false, activa: false, lentes: [], ignoradas: ["volar"], pedidaSinPermiso: true }, "?qa= ignored, and said so");
  assert.deepEqual(estadoQA({ status: null, search: "?qa", ajuste: true }).activa, false, "a server that did not answer is a no");
  assert.equal(estadoQA({ status: { qa: false }, search: "" }).pedidaSinPermiso, false);
  const si = { qa: true };
  assert.deepEqual(estadoQA({ status: si, search: "" }), { permitida: true, activa: false, lentes: [], ignoradas: [], pedidaSinPermiso: false }, "allowed but nobody asked: off");
  assert.deepEqual(estadoQA({ status: si, search: "?qa=consumo" }).lentes, ["consumo"]);
  assert.deepEqual(estadoQA({ status: si, search: "", ajuste: true }).lentes, [...LENTES_QA], "the setting alone: every lens");
  assert.equal(estadoQA({ status: si, search: "?qa=volar" }).activa, true, "asked, but no known lens: still QA, every lens");
  assert.deepEqual(estadoQA({ status: si, search: "?qa=volar" }).ignoradas, ["volar"]);
});

test("marcaQA: «movimiento,graficos» when QA is on, an empty object otherwise (a normal report stays byte-identical)", () => {
  assert.deepEqual(marcaQA({ activa: true, lentes: ["movimiento", "graficos"] }), { qa: "movimiento,graficos" });
  assert.deepEqual(marcaQA({ activa: false, lentes: [] }), {});
  assert.deepEqual(marcaQA({ activa: true, lentes: [] }), {});
  const normal = { k: "pulso", modo: "plano", cuadros: 600 };
  assert.equal(JSON.stringify({ ...normal, ...marcaQA({ activa: false, lentes: [] }) }), JSON.stringify(normal));
});

test("the setting «QA mode» (qa.activa) exists only when the capability qaPermitida is true; off by default", () => {
  const mem = () => { const d = new Map<string, string>(); return { leer: (k: string) => d.get(k) ?? null, escribir: (k: string, t: string) => { d.set(k, t); } }; };
  const navegador = leerNavegador({ navigator: { maxTouchPoints: 0 }, matchMedia: () => ({ matches: false }), devicePixelRatio: 1 } as never);
  assert.equal(navegador.qaPermitida, false, "the browser alone never says yes");
  const caps = crearCapacidades(navegador);
  const a = crearAjustes({ capacidades: caps, guardado: mem(), mundo: "plaza" });
  assert.deepEqual(a.declarar(AJUSTES_MOTOR), []);
  const fila = () => a.lista().find((x) => x.id === "qa.activa")!;
  assert.equal(fila().visible, false, "the server did not allow QA: not listed");
  assert.equal(a.get("qa.activa"), false);
  caps.poner({ qaPermitida: true });
  assert.equal(fila().visible, true, "the server allows it: it appears");
  assert.equal(fila().valor, false, "off by default");
  assert.equal(a.set("qa.activa", true).ok, true); assert.equal(a.get("qa.activa"), true);
  assert.ok(GRUPOS_MOTOR.some((g) => g.id === "qa"));
  assert.ok(String(CAPACIDADES.qaPermitida).includes("/status"), "the capability is documented for people and agents");
  const decl = AJUSTES_MOTOR.find((s) => s.grupo === "qa" && s.id === "activa")!;
  assert.deepEqual(decl.requiere, ["qaPermitida"]); assert.equal(decl.defecto, false);
});

test("telemetry shape: entrada and pulso accept the qa text; a session without it writes the same line as before", async () => {
  assert.equal((SHAPES.entrada as Record<string, unknown>).qa, "texto"); assert.equal((SHAPES.pulso as Record<string, unknown>).qa, "texto");
  const dir = mkdtempSync(join(tmpdir(), "qa1-"));
  const s = new Sesiones({ dir, now: () => Date.parse("2026-12-05T12:00:00Z") });
  s.abrir(1); s.abrir(2);
  s.informe(1, { k: "pulso", modo: "plano", cuadros: 600 }); s.informe(1, { k: "entrada", clase: "escritorio", qa: "movimiento,graficos" });
  s.informe(2, { k: "pulso", modo: "plano", cuadros: 600 });
  await s.vaciar();
  const lineas = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith("sesiones-"))!), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lineas.find((l) => l.k === "entrada").qa, "movimiento,graficos");
  const [con, sin] = lineas.filter((l) => l.k === "pulso");
  assert.equal("qa" in con, false); assert.equal("qa" in sin, false);
  assert.deepEqual(Object.keys(con).filter((k) => k !== "sesion"), Object.keys(sin).filter((k) => k !== "sesion"));
});

const entrar = async (port: number, informes: Record<string, unknown>[]) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  ws.binaryType = "arraybuffer";
  await new Promise<void>((ok, ko) => { ws.on("message", (d: ArrayBuffer) => { if (new Uint8Array(d)[0] === MSG.WELCOME) ok(); }); ws.on("error", ko); });
  for (const r of informes) ws.send(encodeReport(r)!);
  return ws;
};
const esperarSesion = async (port: number) => {
  let r: { ahora: { entrada?: Record<string, unknown>; pulso?: Record<string, unknown> }[] } = { ahora: [] };
  for (let i = 0; i < 60 && !(r.ahora[0]?.pulso && r.ahora[0]?.entrada); i++) { await new Promise((ok) => setTimeout(ok, 25)); r = await (await fetch(`http://127.0.0.1:${port}/sesiones`)).json() as typeof r; }
  return r.ahora[0]!;
};

test("the server: /status says qa:false by default and qa:true when started in QA mode", async () => {
  for (const [qa, esperado] of [[undefined, false], [false, false], [true, true]] as const) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, ...(qa === undefined ? {} : { qa }) });
    try {
      const st = await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json() as { qa?: unknown; conectados: number };
      assert.equal(st.qa, esperado, `qa=${qa}`);
      assert.equal(qaPermitida(st), esperado);
    } finally { await srv.close(); }
  }
});

test("the server: a report's qa mark is kept only where the server allows QA; elsewhere it is dropped before it is written", async () => {
  const informes = [{ k: "entrada", clase: "escritorio", qa: "movimiento" }, { k: "pulso", modo: "plano", cuadros: 600, qa: "movimiento" }];
  for (const permitida of [true, false]) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, sampleMs: 100, qa: permitida });
    try {
      const ws = await entrar(srv.port, informes);
      const s = await esperarSesion(srv.port);
      assert.equal(s.entrada!.qa, permitida ? "movimiento" : undefined, `allowed=${permitida}: entrada`);
      assert.equal(s.pulso!.qa, permitida ? "movimiento" : undefined, `allowed=${permitida}: pulso`);
      assert.equal(s.entrada!.clase, "escritorio");
      ws.close();
    } finally { await srv.close(); }
  }
});
