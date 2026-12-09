import { test } from "node:test";
import assert from "node:assert/strict";
import { crearCambioXR, type SesionXR } from "../packages/render/src/xr-cambio.ts";
import { ID_CAMBIAR, ID_SALIR, cajaCambiar, cajaSalir, cajaCerrar, zonaDe, textoSalir, textoCambiar, otroModo, LIENZO } from "../packages/render/src/menu-vr.ts";

// a fake pair of sessions: `entrar` may be refused (a browser that wants a click), `salir` ends after a tick
function montar(opts: { rechaza?: boolean; finTardio?: boolean } = {}) {
  let ahora: SesionXR = "ar"; let rechaza = !!opts.rechaza; const log: string[] = [];
  const c = crearCambioXR({
    actual: () => ahora,
    salir: async (de) => { log.push(`salir ${de}`); if (opts.finTardio) setTimeout(() => { ahora = "plano"; }, 5); else ahora = "plano"; },
    entrar: async (a) => { log.push(`entrar ${a}`); if (rechaza) return false; ahora = a; return true; },
    fallo: () => "needs a click",
    dormir: (ms) => new Promise((ok) => setTimeout(ok, Math.min(ms, 2))),
  });
  return { c, log, quien: () => ahora, acepta: () => { rechaza = false; } };
}

test("AR to VR: ends AR, waits for the end, then starts VR", async () => {
  const m = montar({ finTardio: true });
  const r = await m.c.cambiar("vr");
  assert.deepEqual(r, { ok: true, a: "vr" });
  assert.deepEqual(m.log, ["salir ar", "entrar vr"]);
  assert.equal(m.quien(), "vr");
  assert.equal(m.c.pendiente, null);
});

test("VR to the flat page just ends the session", async () => {
  const m = montar();
  const r = await m.c.cambiar("plano");
  assert.equal(r.ok, true);
  assert.deepEqual(m.log, ["salir ar"]);
});

test("the same session again does nothing", async () => {
  const m = montar();
  assert.equal((await m.c.cambiar("ar")).ok, true);
  assert.deepEqual(m.log, []);
});

test("a refused request leaves the change pending, and a click finishes it", async () => {
  const m = montar({ rechaza: true });
  const visto: (string | null)[] = [];
  m.c.alPendiente((a) => visto.push(a));
  const r = await m.c.cambiar("vr");
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.pendiente, true);
  assert.equal(m.c.pendiente, "vr");
  assert.equal(m.c.ultimoFallo, "needs a click");
  assert.equal(m.quien(), "plano");
  m.acepta();
  const r2 = await m.c.reanudar();
  assert.deepEqual(r2, { ok: true, a: "vr" });
  assert.equal(m.c.pendiente, null);
  assert.deepEqual(visto, ["vr", null]);
});

test("a second change while one is running is refused, not doubled", async () => {
  const m = montar({ finTardio: true });
  const p = m.c.cambiar("vr");
  const r2 = await m.c.cambiar("vr");
  assert.equal(r2.ok, false);
  await p;
  assert.deepEqual(m.log, ["salir ar", "entrar vr"]);
});

test("the header names follow the session, and «Ir a …» is only a target when drawn", () => {
  assert.equal(textoSalir("ar"), "Salir de AR"); assert.equal(textoSalir("vr"), "Salir de VR");
  assert.equal(textoCambiar("ar"), "Ir a VR"); assert.equal(textoCambiar("vr"), "Ir a AR");
  assert.equal(otroModo("ar"), "vr");
  const c = cajaCambiar(), s = cajaSalir(), x = cajaCerrar();
  const centro = (b: { x: number; y: number; w: number; h: number }) => [b.x + b.w / 2, b.y + b.h / 2];
  assert.ok(c.x + c.w < s.x, "«Ir a» sits left of «Salir», not on top of it");
  assert.ok(c.x > 0 && c.x + c.w < x.x);
  // lienzo → uv: zonaDe takes u,v in 0..1 (v up); the boxes are in pixels from the top
  const uv = (b: { x: number; y: number; w: number; h: number }) => { const [px, py] = centro(b); return [px / LIENZO.w, 1 - py / LIENZO.h] as const; };
  assert.equal(zonaDe(...uv(c), [], new Set(), true), ID_CAMBIAR);
  assert.notEqual(zonaDe(...uv(c), [], new Set(), false), ID_CAMBIAR, "not drawn → not pressable");
  assert.equal(zonaDe(...uv(s), [], new Set(), true), ID_SALIR);
});
