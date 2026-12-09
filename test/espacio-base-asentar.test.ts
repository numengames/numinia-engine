// QA Pico 2026-12-01, punto 3 (live QA: «al subir una cuesta me meto dentro de la montaña»). En el espacio base el avatar pisa la malla de colisión
// (celdas de 4 m) y el suelo se DIBUJA con celdas de 6,25–20 m según el nivel (malla.ts): al pie de una cuesta el dibujo queda por encima de los
// pies (hasta ~0,7 m en el nivel B, el de las gafas) y en VR por encima de los ojos sentado. `alturaDibujada` da la altura del relleno dibujado y
// `asentadoEn` pone encima de él al avatar y al rig de VR (render/index.ts `asentarVista`), sin tocar la simulación.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim, setMesh, PISO_SIN_SUELO } from "../packages/sim/src/index.ts";
import { terrenoMalla, TAMANO_ESPACIO_BASE } from "../packages/sim/src/terreno-malla.ts";
import { SEMILLA_BASE_DEFECTO } from "../packages/relieve/src/espacio-base.ts";
import { construirMalla, alturaDibujada } from "../packages/render/src/espacio-base/malla.ts";
import { asentadoEn } from "../packages/render/src/avatares-politica.ts";
import { crearSueloTerreno } from "../packages/client/src/suelo-terreno.ts";

const semilla = SEMILLA_BASE_DEFECTO;
const col = terrenoMalla({ semilla, tamano: TAMANO_ESPACIO_BASE, plaza: 12, estanque: false, base: true });
let seed = 11;
const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

test("alturaDibujada: en cada nivel es la altura de los triángulos del relleno que se dibujan", () => {
  for (const nivel of ["A", "B", "C", "D"] as const) {
    const m = construirMalla(semilla, nivel), paso = 400 / m.n, P = m.posicion, I = m.indiceRelleno;
    let peor = 0;
    for (let q = 0; q < 3000; q++) {
      const x = (r() - 0.5) * 398, z = (r() - 0.5) * 398, i = Math.floor((x + 200) / paso), j = Math.floor((z + 200) / paso);
      let h = NaN;
      for (let t = 0; t < 2; t++) { // the cell's two triangles, straight from the index the GPU draws
        const o = 6 * (j * m.n + i) + 3 * t, [a, b, c] = [I[o], I[o + 1], I[o + 2]];
        const ax = P[a * 3], az = P[a * 3 + 2], bx = P[b * 3], bz = P[b * 3 + 2], cx = P[c * 3], cz = P[c * 3 + 2];
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        const wa = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, wb = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, wc = 1 - wa - wb;
        if (wa >= -1e-9 && wb >= -1e-9 && wc >= -1e-9) { h = wa * P[a * 3 + 1] + wb * P[b * 3 + 1] + wc * P[c * 3 + 1]; break; }
      }
      assert.ok(Number.isFinite(h), `(${x}, ${z}) cae en un triángulo de su celda`);
      peor = Math.max(peor, Math.abs(alturaDibujada(m, x, z) - h));
    }
    assert.ok(peor < 1e-3, `nivel ${nivel}: desvío ${peor} m`);
  }
});

test("punto 3: en el nivel de las gafas (B) los pies y los ojos quedan sobre el suelo dibujado, no dentro de la cuesta", () => {
  const m = construirMalla(semilla, "B");
  const s = createSim(1, 0); setMesh(s, col.bvh, PISO_SIN_SUELO);
  const ts = crearSueloTerreno(s, col.bvh), dib = (x: number, z: number) => alturaDibujada(m, x, z);
  let n = 0, hundidoSin = 0, peorSin = 0, peor = 0;
  for (let q = 0; q < 6000; q++) {
    const x = (r() - 0.5) * 390, z = (r() - 0.5) * 390;
    if (Math.hypot(x, z) < 26) continue; // the plateau is flat for both meshes
    const pie = ts.malla(x, z, 200);
    if (pie < -100) continue; // too steep to stand on
    n++;
    const sobre = dib(x, z) - pie; // > 0: the drawn ground covers the feet
    if (sobre > 0.1) hundidoSin++;
    peorSin = Math.max(peorSin, sobre);
    peor = Math.max(peor, Math.abs(pie + asentadoEn(ts, dib, x, z, pie) - dib(x, z)));
  }
  assert.ok(n > 4000);
  assert.ok(hundidoSin / n > 0.02 && peorSin > 0.4, `la prueba ve el fallo: sin asentar, ${(100 * hundidoSin / n).toFixed(1)} % hundido, peor ${peorSin.toFixed(2)} m`);
  assert.ok(peor < 1e-3, `asentado, los pies quedan en el suelo dibujado (peor ${peor} m)`);
});
