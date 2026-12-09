import test from "node:test";
import assert from "node:assert/strict";
import { leerParametros, reparto, resumir, esSoftware, textoHud, FULL_MAX, MIX_FULL, N_MAX } from "../apps/plaza/crowd-logica.ts";

test("crowd page: defaults", () => {
  const p = leerParametros("");
  assert.deepEqual({ n: p.n, modo: p.modo, backend: p.backend, calentar: p.calentar, medida: p.medida, avisos: p.avisos }, { n: 200, modo: "vat", backend: "auto", calentar: 2, medida: 5, avisos: [] });
});

test("crowd page: reads n, modo and backend; says what it corrects", () => {
  const p = leerParametros("?n=1000&modo=mix&backend=webgl2");
  assert.equal(p.n, 1000); assert.equal(p.modo, "mix"); assert.equal(p.backend, "webgl2");
  const mal = leerParametros("?n=999999&modo=raro&backend=otro&calentar=x");
  assert.equal(mal.n, N_MAX); assert.equal(mal.modo, "vat"); assert.equal(mal.backend, "auto"); assert.equal(mal.calentar, 2);
  assert.equal(mal.avisos.length, 2);
  assert.match(mal.avisos[0], /vat/); assert.match(mal.avisos[1], /5000/);
  assert.equal(leerParametros("?n=0").n, 1);
  assert.equal(leerParametros("?n=abc").n, 200);
});

test("crowd page: how many robots of each kind", () => {
  assert.deepEqual(reparto("vat", 2000), { completos: 0, horneados: 2000, recortado: false });
  assert.deepEqual(reparto("full", 200), { completos: 200, horneados: 0, recortado: false });
  assert.deepEqual(reparto("full", 2000), { completos: FULL_MAX, horneados: 0, recortado: true });
  assert.deepEqual(reparto("mix", 1000), { completos: MIX_FULL, horneados: 1000 - MIX_FULL, recortado: false });
  assert.deepEqual(reparto("mix", 7), { completos: 7, horneados: 0, recortado: false });
  for (const m of ["full", "vat", "mix"] as const) for (const n of [50, 200, 1000, 2000]) { const r = reparto(m, n); assert.ok(r.completos + r.horneados === n || r.recortado); }
});

test("crowd page: percentiles", () => {
  assert.equal(resumir([]), null);
  assert.equal(resumir([NaN]), null);
  const r = resumir([5, 1, 3, 2, 4, Infinity])!;
  assert.equal(r.n, 5); assert.equal(r.min, 1); assert.equal(r.max, 5); assert.equal(r.p50, 3); assert.equal(r.media, 3);
  const cien = resumir(Array.from({ length: 100 }, (_, i) => i + 1))!;
  assert.equal(cien.p99, 99); assert.equal(cien.p95, 95);
});

test("crowd page: software renderers are recognised", () => {
  assert.equal(esSoftware("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"), true);
  assert.equal(esSoftware("llvmpipe (LLVM 17.0.6, 256 bits)"), true);
  assert.equal(esSoftware("ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11)"), false);
});

test("crowd page: HUD text in Spanish carries every number and the warnings", () => {
  const t = textoHud({
    modo: "full", pedidos: 2000, completos: 200, horneados: 0, recortado: true, backend: "WebGL2", software: true, fps: 12.34,
    cuadroMs: resumir([80, 82, 90]), cpuMs: resumir([60, 61]), drawCalls: 1400, triangulos: 123456,
  }, ["n=9 se queda en 10"]);
  for (const s of ["modo full", "2000 robots", "200 completos", "se recortan a 200", "12.3 fps", "p50 82.0", "1400 draw calls", "123456 triángulos", "WebGL2", "no es una cifra de GPU", "aviso: n=9"]) assert.ok(t.includes(s), s);
  const vacio = textoHud({ modo: "vat", pedidos: 50, completos: 0, horneados: 50, recortado: false, backend: "WebGL2", software: false, fps: 0, cuadroMs: null, cpuMs: null, drawCalls: 0, triangulos: 0 });
  assert.ok(vacio.includes("p50 –"));
  assert.ok(!vacio.includes("GPU"));
});
