// tools/enjambre-ia.ts, its pure parts (tools/lib/enjambre-ia.ts): the pace, the seeding, the brain and the shape of the
// report. No server, no clock, no network: the load itself is measured by running the tool (docs/extender/enjambre-ia.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPublicKey } from "node:crypto";
import {
  armarInforme, cerebroEco, claveDeAgente, eco, FRASE_MAX, ficheroDeAgente, idDeAgente, PASEO_MAX_M, PASEO_MIN_M, RITMO_MAX_MS, RITMO_MIN_MS, ritmoMs, rngSembrado, semillaDeAgente,
} from "../tools/lib/enjambre-ia.ts";
import type { Muestra, VentanaServidor } from "../tools/lib/enjambre-ia.ts";
import { AGENTE_ID } from "../packages/instance/src/identidad.ts";
import { validarAgente } from "../packages/server/src/aventura.ts";
import { clavePublica } from "../packages/agent/src/llave.ts";

test("seeded randomness repeats: the same seed gives the same sequence, another seed another one", () => {
  const a = rngSembrado(7), b = rngSembrado(7), c = rngSembrado(8);
  const sa = Array.from({ length: 20 }, a), sb = Array.from({ length: 20 }, b), sc = Array.from({ length: 20 }, c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
  assert.notEqual(semillaDeAgente(1, 0), semillaDeAgente(1, 1), "neighbouring agents do not share a seed");
  assert.equal(semillaDeAgente(1, 5), semillaDeAgente(1, 5));
});

test("pace: one action every 2–5 s, whole milliseconds, spread across the range, the same for the same seed", () => {
  const rng = rngSembrado(3), ms = Array.from({ length: 2000 }, () => ritmoMs(rng));
  assert.ok(ms.every((x) => Number.isInteger(x) && x >= RITMO_MIN_MS && x <= RITMO_MAX_MS));
  assert.ok(Math.min(...ms) < RITMO_MIN_MS + 200 && Math.max(...ms) > RITMO_MAX_MS - 200, "it uses the whole range");
  const media = ms.reduce((a, b) => a + b, 0) / ms.length;
  assert.ok(media > 3300 && media < 3700, `mean ${media} ms is about 3.5 s`);
  assert.equal(ritmoMs(() => 0), RITMO_MIN_MS);
  assert.equal(ritmoMs(() => 0.999999999), RITMO_MAX_MS);
  const r1 = rngSembrado(9), r2 = rngSembrado(9);
  assert.deepEqual(Array.from({ length: 10 }, () => ritmoMs(r1)), Array.from({ length: 10 }, () => ritmoMs(r2)));
});

test("agent ids and files are valid for the world's door; keys are derived from the seed and match their public half", () => {
  for (const i of [0, 9, 199, 1999]) {
    const f = ficheroDeAgente(1, i);
    assert.match(idDeAgente(i), AGENTE_ID);
    assert.equal(f.id, idDeAgente(i));
    const v = validarAgente(f, `agentes/${f.id}.json`);
    assert.equal(v.ok, true, v.ok ? "" : v.issues.map((x) => x.message).join("; "));
    assert.ok(clavePublica(f.clave), "a real Ed25519 public key");
    assert.equal(f.clave, ficheroDeAgente(1, i).clave, "the same seed and index give the same key");
    const x = (createPublicKey(claveDeAgente(1, i)).export({ format: "jwk" }) as { x: string }).x;
    assert.equal(f.clave, `ed25519:${x}`);
  }
  assert.notEqual(ficheroDeAgente(1, 0).clave, ficheroDeAgente(1, 1).clave);
  assert.notEqual(ficheroDeAgente(1, 0).clave, ficheroDeAgente(2, 0).clave);
  assert.equal(JSON.stringify(ficheroDeAgente(1, 0)).includes("PRIVATE"), false, "never a private key in the world's file");
});

test("echo brain: look → walk → say in a loop, walks of 4–15 m, an echo that never nests and is cut", () => {
  const pensar = cerebroEco(rngSembrado(5));
  const vista = { x: 10, z: -4, oido: null as string | null };
  const pasos: string[] = [];
  for (let i = 0; i < 9; i++) {
    const d = pensar(vista);
    pasos.push(d.herramienta);
    if (d.herramienta === "ir_a") {
      const dist = Math.hypot(Number(d.args.x) - vista.x, Number(d.args.z) - vista.z);
      assert.ok(dist >= PASEO_MIN_M - 0.2 && dist <= PASEO_MAX_M + 0.2, `walk of ${dist} m`);
    }
    if (d.herramienta === "decir") { assert.equal(d.args.canal, "cerca"); assert.ok(String(d.args.texto).length > 0 && String(d.args.texto).length <= FRASE_MAX + 5); }
  }
  assert.deepEqual(pasos, ["mirar", "ir_a", "decir", "mirar", "ir_a", "decir", "mirar", "ir_a", "decir"]);
  // same seed, same views → same decisions
  const a = cerebroEco(rngSembrado(5)), b = cerebroEco(rngSembrado(5));
  for (let i = 0; i < 12; i++) assert.deepEqual(a(vista), b(vista));
  // the echo
  assert.equal(eco("hola a todos", () => 0), "eco: hola a todos");
  assert.equal(eco("eco: eco: hola", () => 0), "eco: hola", "never «eco: eco:»");
  assert.equal(eco("x".repeat(300), () => 0).length, "eco: ".length + FRASE_MAX);
  assert.ok(!eco("/orden", () => 0).startsWith("/"), "never says an order");
  assert.ok(!eco(null, () => 0).startsWith("eco:"), "nothing heard: a greeting");
});

const ventana = (o: Partial<VentanaServidor> & { p99?: number; steal?: number; espera?: number } = {}): VentanaServidor => ({
  conectados: 50, bytesEnviados: o.bytesEnviados ?? 0, tickMs: { p50: 0.5, p99: o.p99 ?? 4, peor: 9 }, respuestaTickMs: { p99: 6 },
  proceso: { cpuPct: 10, anfitrion: { cpuPct: 30, stealPct: o.steal ?? 0 }, esperaCpu: { pct: o.espera ?? 0 } }, memoriaMB: { rss: 200 },
});

test("report shape: the numbers are medians of the steady windows, bytes per agent per second, and the warnings say why a number is not reliable", () => {
  const muestras: Muestra[] = [
    { t: 0, m: ventana({ bytesEnviados: 0, p99: 90 }) },          // warm-up: ignored
    { t: 8, m: ventana({ bytesEnviados: 1_000_000, p99: 3 }) },
    { t: 10, m: ventana({ bytesEnviados: 1_100_000, p99: 5 }) },
    { t: 12, m: ventana({ bytesEnviados: 1_200_000, p99: 7 }) },
  ];
  const r = armarInforme({
    n: 10, secs: 30, calentamientoS: 8, semilla: 1, muestras, dentro: 10, fallaron: 0, primerError: "", caidos: 0,
    acciones: { mirar: 30, ir_a: 30, decir: 30 }, errores: {}, bytesRx: 100_000, bytesTx: 20_000, ventanaS: 20, bucleAgentesP99Ms: 2, carga: "load average: 1,0",
  });
  assert.equal(r.esquema, "enjambre-ia@1");
  assert.equal(r.servidor.ventanas, 3);
  assert.equal(r.servidor.tickP99Ms, 5, "the median of 3, 5, 7");
  assert.equal(r.servidor.tickP99PeorMs, 7);
  assert.equal(r.servidor.bytesPorAgenteS, 5000, "(1,200,000 − 1,000,000) bytes / 10 agents / 4 s");
  assert.equal(r.agentes.bytesRecibidosPorAgenteS, 500, "100,000 / 10 agents / 20 s");
  assert.equal(r.agentes.bytesEnviadosPorAgenteS, 100);
  assert.equal(r.agentes.accionesPorAgenteS, 0.45);
  assert.equal(r.agentes.fallosTotal, 0);
  assert.equal(r.fiable, true);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(Object.keys(r), ["esquema", "pedidos", "dentro", "fallaron", "caidos", "primerError", "semilla", "segundos", "calentamientoS", "ventanaS", "servidor", "agentes", "carga", "fiable", "avisos"]);
  assert.deepEqual(Object.keys(r.servidor), ["ventanas", "tickP50Ms", "tickP99Ms", "tickP99PeorMs", "respuestaP99Ms", "cpuProcesoPct", "stealMaxPct", "rssMaxMB", "bytesPorAgenteS"]);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(r)));

  const mala = armarInforme({
    n: 10, secs: 30, calentamientoS: 8, semilla: 1, muestras: [{ t: 9, m: ventana({ steal: 3, espera: 4 }) }], dentro: 8, fallaron: 2, primerError: "no llego", caidos: 1,
    acciones: {}, errores: { decir: 4 }, bytesRx: 0, bytesTx: 0, ventanaS: 20, bucleAgentesP99Ms: 40, carga: "",
  });
  assert.equal(mala.fiable, false);
  assert.equal(mala.avisos.length, 4, mala.avisos.join(" | "));
  assert.equal(mala.agentes.fallosTotal, 4 + 2 + 1);
  assert.equal(mala.servidor.bytesPorAgenteS, null, "one window is not a span: no bytes number");
  const vacia = armarInforme({ n: 3, secs: 5, calentamientoS: 0, semilla: 1, muestras: [], dentro: 0, fallaron: 3, primerError: "", caidos: 0, acciones: {}, errores: {}, bytesRx: 0, bytesTx: 0, ventanaS: 5, bucleAgentesP99Ms: 0, carga: "" });
  assert.equal(vacia.fiable, false);
  assert.equal(vacia.agentes.bytesRecibidosPorAgenteS, 0, "nobody in: no division by zero");
});
