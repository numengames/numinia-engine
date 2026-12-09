// The person's «Pace» (controles.ritmo, packages/client/src/ritmo.ts): what the full stick does on a flat screen, as a
// push and a run flag the server already allows; and the house pace (sim SPEED / RUN_SPEED) that makes the world agile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxToFloat } from "../packages/core/src/index.ts";
import { SPEED, RUN_SPEED, STICK_MAX, createSim, spawnAvatar, step, setMovimiento, BTN_RUN } from "../packages/sim/src/index.ts";
import { ritmoMs, empujeRitmo, empujePalanca, velocidadPalanca, ritmoConTecla, PALANCA, RITMOS } from "../packages/client/src/ritmo.ts";
import { AJUSTES_MOTOR, ES_OPCIONES, ES_NOTAS } from "../packages/client/src/ajustes-motor.ts";
import { validarAjuste, NOMBRE_MAX, DESCRIBE_MAX, NOTA_MAX } from "../packages/feature/src/ajustes.ts";

/** Metres a second the real sim moves a body for 40 ticks (after 10 to get up to speed) of this push and flag in a world of this pace. */
function mide(e: { mx: number; mz: number; correr: boolean }, andar: number | null = null, correr: number | null = null): number {
  const s = createSim(1, 1), id = spawnAvatar(s, 0);
  setMovimiento(s, andar, correr);
  const inp = new Int32Array([id, Math.round(e.mx * STICK_MAX), Math.round(e.mz * STICK_MAX), e.correr ? BTN_RUN : 0]);
  for (let t = 0; t < 10; t++) step(s, inp); // sim 5: the body takes up to 0.3 s to reach its speed (ground acceleration): measure after that
  const x0 = s.tf.cols.x[id], z0 = s.tf.cols.z[id];
  for (let t = 0; t < 40; t++) step(s, inp);
  return Math.hypot(fxToFloat(s.tf.cols.x[id] - x0), fxToFloat(s.tf.cols.z[id] - z0)) / 2;
}

test("the house pace: the full stick walks at 2 m/s, a brisk real walk, and running is 6 m/s", () => {
  assert.ok(Math.abs(fxToFloat(SPEED) - 2) < 1e-4);
  assert.equal(fxToFloat(RUN_SPEED), 6);
  assert.ok(Math.abs(mide({ mx: 0, mz: -1, correr: false }) - 2) < 0.02);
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
  for (const r of RITMOS) assert.ok(Math.abs(mide(empujeRitmo(0, -1, r, true, 3, 6), 3, 6) - 6) < 0.02, `${r} + Shift`);
  assert.ok(Math.abs(mide(empujeRitmo(0, -0.5, "pasear", false, 3, 6), 3, 6) - 0.75) < 0.03);
  assert.ok(Math.abs(mide(empujeRitmo(0, -0.5, "trotar", false, 3, 6), 3, 6) - 2.25) < 0.03);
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

test("the touch stick is analog: a dead zone, in proportion to the walk, a smooth ramp to the run, never a step (measured on the real sim)", () => {
  const v = (d: number, r = "normal") => mide(empujePalanca(0, -d, r, 3, 6), 3, 6);
  assert.equal(empujePalanca(0, -PALANCA.muerta, "normal", 3, 6).mz, 0, "a resting thumb does not move you");
  assert.ok(v(0.5) > 1.6 && v(0.5) < 2.4, `half the stick ${v(0.5)}`);
  assert.ok(Math.abs(v(PALANCA.andar) - 3) < 0.05, `walking pace at ${PALANCA.andar}: ${v(PALANCA.andar)}`);
  assert.ok(Math.abs(v(1) - 6) < 0.05 && Math.abs(v(PALANCA.correr) - 6) < 0.05, "the edge runs");
  let antes = 0, mayorSalto = 0;
  for (let d = 0; d <= 1.0001; d += 0.01) { const x = velocidadPalanca(d, 3, 6); assert.ok(x >= antes - 1e-9, `never slows down as you push (${d})`); mayorSalto = Math.max(mayorSalto, x - antes); antes = x; }
  assert.ok(mayorSalto < 0.2, `no step: the biggest jump for 1 % of push is ${mayorSalto} m/s`);
  assert.ok(Math.abs(v(0.9) - velocidadPalanca(0.9, 3, 6)) < 0.05, "the sim moves what the curve asks, through the run flag too");
  // the person's pace still counts: a stroll pace walks slower in the middle, the edge is still the run; the pace «run» is flat
  assert.ok(Math.abs(v(PALANCA.andar, "pasear") - 1.5) < 0.05);
  assert.ok(Math.abs(v(1, "pasear") - 6) < 0.05);
  assert.ok(Math.abs(v(0.5, "correr") - velocidadPalanca(0.5, 6, 6)) < 0.05 && v(0.8, "correr") > 5.9);
  assert.deepEqual(empujePalanca(0, 0, "normal", 3, 6), { mx: 0, mz: 0, correr: false });
});

test("the touch stick at the house pace (sim 8): half a stick WALKS (no run flag, under the walk), the edge RUNS at 6 m/s, nothing jumps in between", () => {
  const casa = (d: number) => empujePalanca(0, -d, "normal", fxToFloat(SPEED), fxToFloat(RUN_SPEED));
  assert.equal(casa(0.5).correr, false);
  assert.ok(mide(casa(0.5)) > 0.5 && mide(casa(0.5)) < fxToFloat(SPEED), "half a stick: a slower walk than the full walk");
  assert.equal(casa(PALANCA.andar).correr, false);
  assert.ok(Math.abs(mide(casa(PALANCA.andar)) - 2) < 0.02, "the walk is the 70 % mark");
  assert.equal(casa(1).correr, true);
  assert.ok(Math.abs(mide(casa(1)) - 6) < 0.02, "the edge of the stick runs");
  let antes = 0;
  for (let d = 0; d <= 1.0001; d += 0.02) { const v = mide(casa(Math.min(1, d))); assert.ok(v >= antes - 0.05 && v - antes < 0.9, `no jump at ${d.toFixed(2)}: ${antes} → ${v}`); antes = v; }
});

test("the walking and running setting: the id and its four values stay (saved on the device), the default walks, «Always run» is named, and it is described in both languages", () => {
  const a = AJUSTES_MOTOR.find((x) => x.grupo === "controles" && x.id === "ritmo") as { nombre: { en: string; es: string }; describe: { en: string; es: string }; opciones: { valor: string; nombre: string }[]; defecto: string };
  assert.deepEqual(a.opciones.map((o) => o.valor), ["pasear", "normal", "trotar", "correr"]);
  assert.equal(a.defecto, "normal");
  assert.match(a.opciones.find((o) => o.valor === "correr")!.nombre, /Always run/);
  assert.match(ES_OPCIONES["controles.ritmo"].correr, /siempre/i);
  assert.ok(a.nombre.en && a.nombre.es && a.describe.en.includes("Shift") && a.describe.es.includes("Mayús"), "a spoken name and a description in both languages, Shift named");
  // the registry drops a setting that does not fit its limits (it vanished from the panel once): name, description, note, option names
  const plano = { ...a, nombre: a.nombre.en, describe: a.describe.en };
  assert.deepEqual(validarAjuste(plano, "ritmo"), []);
  assert.ok(a.nombre.es.length <= NOMBRE_MAX && a.describe.es.length <= DESCRIBE_MAX, "the Spanish text fits too");
  for (const o of a.opciones) assert.ok(o.nombre.length <= NOMBRE_MAX && ES_OPCIONES["controles.ritmo"][o.valor].length <= NOMBRE_MAX, `${o.valor} fits`);
  const nota = (a as { nota?: string }).nota ?? "";
  assert.ok(nota.length <= NOTA_MAX && ES_NOTAS["controles.ritmo"].length <= NOTA_MAX);
  for (const m of ["1", "2", "4", "6"]) assert.ok(nota.includes(m) && ES_NOTAS["controles.ritmo"].includes(m), `the house pace ${m} m/s is written down`);
});

test("the Run key: it runs at every pace but «Always run», where it walks instead (and the stick's edge still runs there)", () => {
  assert.deepEqual(ritmoConTecla("normal", true), { ritmo: "normal", corriendo: true });
  assert.deepEqual(ritmoConTecla("pasear", true), { ritmo: "pasear", corriendo: true });
  assert.deepEqual(ritmoConTecla("normal", false), { ritmo: "normal", corriendo: false });
  assert.deepEqual(ritmoConTecla("correr", false), { ritmo: "correr", corriendo: false });
  assert.deepEqual(ritmoConTecla("correr", true), { ritmo: "normal", corriendo: false });
  const casa = (ritmo: string, tecla: boolean) => { const t = ritmoConTecla(ritmo, tecla); return mide(empujeRitmo(0, -1, t.ritmo, t.corriendo, fxToFloat(SPEED), fxToFloat(RUN_SPEED))); };
  assert.ok(Math.abs(casa("normal", false) - 2) < 0.05 && Math.abs(casa("normal", true) - 6) < 0.05, "walk, Shift runs");
  assert.ok(Math.abs(casa("correr", false) - 6) < 0.05 && Math.abs(casa("correr", true) - 2) < 0.05, "always run, Shift walks");
});
