// H12c: the watcher that decides when the environment changed a key three keys every material by (packages/render/src/claves-escena.ts).
// No GPU: plain objects stand in for the scene. The frame-time effect is measured by tools/e2e-piernas/entorno-cambio.mjs (slow leg).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAVES_VACIAS, clavesQueCambian, crearVigilanteClaves, firmaClaves, type ClavesEscena } from "../packages/render/src/claves-escena.ts";

function montar(listo = true) {
  let ahora: ClavesEscena = { ...CLAVES_VACIAS, tono: 7, niebla: "fog", fondo: "color" };
  const avisos: string[][] = [];
  let carga = listo;
  const v = crearVigilanteClaves({ leer: () => ({ ...ahora }), listo: () => carga, alCambiar: (m) => { avisos.push(m); } });
  return { v, avisos, poner: (c: Partial<ClavesEscena>) => { ahora = { ...ahora, ...c }; }, cargaLista: () => { carga = true; } };
}

test("the same state asks for nothing, however often it is checked", () => {
  const { v, avisos } = montar();
  for (let i = 0; i < 5; i++) assert.deepEqual(v.revisar(), []);
  assert.equal(avisos.length, 0);
  assert.equal(v.estado().revisiones, 5);
});

test("each key that three keys a material by calls once, naming what changed", () => {
  const casos: [Partial<ClavesEscena>, string][] = [
    [{ tono: 4 }, "tono: 7 → 4"],
    [{ niebla: "no" }, "niebla: fog → no"],
    [{ luzEntorno: "2d" }, "luzEntorno: no → 2d"],
    [{ sombra: "viva" }, "sombra: no → viva"],
    [{ fondo: "textura" }, "fondo: color → textura"],
    [{ xr: true }, "xr: false → true"],
  ];
  for (const [cambio, texto] of casos) {
    const { v, avisos, poner } = montar();
    poner(cambio);
    assert.deepEqual(v.revisar(), [texto]);
    assert.deepEqual(avisos, [[texto]]);
    assert.deepEqual(v.revisar(), [], `${texto}: a second look at the same state is quiet`);
    assert.equal(avisos.length, 1);
  }
});

test("two keys changing in one apply call once, with both reasons", () => {
  const { v, avisos, poner } = montar();
  poner({ niebla: "nodo", tono: 3 });
  assert.equal(v.revisar().length, 2);
  assert.equal(avisos.length, 1);
  assert.equal(v.estado().avisos, 1);
});

test("before the loading screen comes down the state is followed but nothing is linked", () => {
  const { v, avisos, poner, cargaLista } = montar(false);
  poner({ luzEntorno: "cubo", fondo: "textura" });
  assert.deepEqual(v.revisar(), []);
  assert.equal(avisos.length, 0);
  cargaLista();
  assert.deepEqual(v.revisar(), [], "what changed under the loading screen is not asked for again");
  poner({ niebla: "no" });
  assert.deepEqual(v.revisar(), ["niebla: fog → no"]);
});

test("switched off it follows the state and stays quiet; switched on again it only reacts to the NEXT change", () => {
  const { v, avisos, poner } = montar();
  v.activar(false);
  poner({ tono: 1 });
  assert.deepEqual(v.revisar(), []);
  v.activar(true);
  assert.deepEqual(v.revisar(), []);
  poner({ tono: 2 });
  assert.equal(v.revisar().length, 1);
  assert.equal(avisos.length, 1);
  assert.equal(v.estado().activo, true);
});

test("a throwing listener never breaks the frame that checked", () => {
  let ahora: ClavesEscena = { ...CLAVES_VACIAS };
  const v = crearVigilanteClaves({ leer: () => ({ ...ahora }), listo: () => true, alCambiar: () => { throw new Error("boom"); } });
  ahora = { ...ahora, niebla: "fog" };
  const aviso = console.warn; console.warn = () => {};
  try { assert.deepEqual(v.revisar(), ["niebla: no → fog"]); } finally { console.warn = aviso; }
});

test("firmaClaves names every key on one line; clavesQueCambian is empty for equal states", () => {
  const f = firmaClaves({ ...CLAVES_VACIAS, tono: 5, niebla: "nodo" });
  for (const palabra of ["tono 5", "niebla nodo", "luz no", "sombra no", "fondo no", "xr 0"]) assert.ok(f.includes(palabra), f);
  assert.deepEqual(clavesQueCambian(CLAVES_VACIAS, { ...CLAVES_VACIAS }), []);
});
