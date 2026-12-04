// The person's «Pace» (controles.ritmo, packages/client/src/ritmo.ts): what the full stick does on a flat screen, as a
// push and a run flag the server already allows; and the house pace (sim SPEED / RUN_SPEED) that makes the world agile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { SPEED, RUN_SPEED, STICK_MAX, createSim, spawnAvatar, step, setMovimiento, BTN_RUN } from "../packages/sim/src/index.ts";
import { ritmoMs, empujeRitmo, RITMOS } from "../packages/client/src/ritmo.ts";
import { AJUSTES_MOTOR, ES_OPCIONES } from "../packages/client/src/ajustes-motor.ts";

/** Metres a second the real sim moves a body for 40 ticks of this push and flag in a world of this pace. */
function mide(e: { mx: number; mz: number; correr: boolean }, andar: number | null = null, correr: number | null = null): number {
  const s = createSim(1, 1), id = spawnAvatar(s, 0);
  setMovimiento(s, andar, correr);
  const x0 = s.tf.cols.x[id], z0 = s.tf.cols.z[id];
  const inp = new Int32Array([id, Math.round(e.mx * STICK_MAX), Math.round(e.mz * STICK_MAX), e.correr ? BTN_RUN : 0]);
  for (let t = 0; t < 40; t++) step(s, inp);
  return Math.hypot(fxToFloat(s.tf.cols.x[id] - x0), fxToFloat(s.tf.cols.z[id] - z0)) / 2;
}

test("the house pace is agile: the full stick walks at 3 m/s and running doubles it", () => {
  assert.equal(fxToFloat(SPEED), 3);
  assert.equal(fxToFloat(RUN_SPEED), 6);
  assert.ok(Math.abs(mide({ mx: 0, mz: -1, correr: false }) - 3) < 0.02);
  assert.ok(Math.abs(mide({ mx: 0, mz: -1, correr: true }) - 6) < 0.02);
});

test("each pace, measured on the real sim, in the house world and in worlds with their own pace", () => {
  for (const [andar, correr] of [[3, 6], [1.5, 4], [1, 1.5], [5, 6]]) {
    const espera: Record<string, number> = { pasear: andar / 2, normal: andar, trotar: (andar + correr) / 2, correr };
    for (const r of RITMOS) {
      assert.equal(ritmoMs(r, andar, correr), espera[r]);
      const v = mide(empujeRitmo(0, -1, r, false, andar, correr), andar, correr);
      assert.ok(Math.abs(v - espera[r]) < 0.05, `${andar}/${correr} ${r}: ${v} m/s, expected ${espera[r]}`);
      const diag = mide(empujeRitmo(1, -1, r, false, andar, correr), andar, correr); // two keys: no faster on the diagonal
      assert.ok(Math.abs(diag - espera[r]) < 0.06, `${r} diagonal: ${diag}`);
    }
  }
});

test("«normal» is exactly the push it always was; running is the world's run at any pace; half a stick is half a pace", () => {
  assert.deepEqual(empujeRitmo(0, -0.6, "normal", false, 3, 6), { mx: 0, mz: -0.6, correr: false });
  for (const r of RITMOS) assert.ok(Math.abs(mide(empujeRitmo(0, -1, r, true, 3, 6)) - 6) < 0.02, `${r} + Shift`);
  assert.ok(Math.abs(mide(empujeRitmo(0, -0.5, "pasear", false, 3, 6)) - 0.75) < 0.03);
  assert.ok(Math.abs(mide(empujeRitmo(0, -0.5, "trotar", false, 3, 6)) - 2.25) < 0.03);
  assert.deepEqual(empujeRitmo(0, 0, "correr", true, 3, 6), { mx: 0, mz: 0, correr: false }, "no push, no flag");
});

test("no pace goes above the world's run, and the speed never drops as the stick goes further", () => {
  for (const r of RITMOS) {
    let antes = 0;
    for (let m = 0.02; m <= 1.0001; m += 0.02) {
      const v = mide(empujeRitmo(0, -Math.min(1, m), r, false, 2, 5), 2, 5);
      assert.ok(v <= 5.02 && v >= antes - 0.05, `${r} m=${m.toFixed(2)}: ${v} after ${antes}`);
      antes = v;
    }
  }
});

test("the setting is in the menu, defaults to normal, and names every option in both languages", () => {
  const a = AJUSTES_MOTOR.find((x) => x.grupo === "controles" && x.id === "ritmo") as { tipo: string; defecto: string; opciones: { valor: string }[] };
  assert.equal(a.tipo, "eleccion");
  assert.equal(a.defecto, "normal");
  assert.deepEqual(a.opciones.map((o) => o.valor), [...RITMOS]);
  for (const r of RITMOS) assert.ok(ES_OPCIONES["controles.ritmo"][r], `Spanish name of ${r}`);
});
