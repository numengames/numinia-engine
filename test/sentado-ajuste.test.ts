// V7b seated mode: the ± height trim (pure maths), the setting that carries it, its place in the VR menu and what the page says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acotarAjusteSentado, AJUSTE_SENTADO_M, elevacionSentado, SENTADO_MAX_M, crearMedidorSentado, acercar } from "../packages/render/src/sentado-politica.ts";
import { AJUSTES_VR } from "../apps/plaza/xr-menu.ts";
import { fraseAjusteSentado, fraseModoSentado } from "../apps/plaza/sentado-voz.ts";

const cerca = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 1e-9, `${msg ?? ""} ${a} ≠ ${b}`);

test("elevacionSentado: the trim adds to the measured lift, either way, and zero trim changes nothing", () => {
  cerca(elevacionSentado(true, 0.4, 0), 0.4);
  cerca(elevacionSentado(true, 0.4, 0.05), 0.45);
  cerca(elevacionSentado(true, 0.4, -0.1), 0.3);
});

test("elevacionSentado: never below 0 (never sinks the view into the world), never above the cap plus the largest trim", () => {
  assert.equal(elevacionSentado(true, 0.1, -0.2), 0);
  assert.equal(elevacionSentado(true, 0, -0.05), 0);
  cerca(elevacionSentado(true, SENTADO_MAX_M, 0.2), SENTADO_MAX_M + AJUSTE_SENTADO_M.max);
  cerca(elevacionSentado(true, SENTADO_MAX_M, 5), SENTADO_MAX_M + AJUSTE_SENTADO_M.max, "a trim out of range is clamped first");
});

test("elevacionSentado: nothing is lifted until the measurement is ready, even with a trim; a bad measure lifts nothing", () => {
  assert.equal(elevacionSentado(false, 0.4, 0.2), 0);
  assert.equal(elevacionSentado(true, NaN, 0.1), 0);
});

test("acotarAjusteSentado: keeps the trim inside ±20 cm and a bad number is no trim", () => {
  assert.equal(acotarAjusteSentado(0.05), 0.05);
  assert.equal(acotarAjusteSentado(1), 0.2);
  assert.equal(acotarAjusteSentado(-1), -0.2);
  for (const v of [NaN, Infinity, -Infinity]) assert.equal(acotarAjusteSentado(v), 0, String(v));
});

test("a seated head at 1.2 m with a +10 cm trim: the target is 0.5 m and the view eases there, not jumps", () => {
  const m = crearMedidorSentado(5);
  for (let i = 0; i < 5; i++) m.anadir(1.2);
  const objetivo = elevacionSentado(m.listo(), m.objetivo(), 0.1);
  cerca(objetivo, 0.5);
  const primero = acercar(0, objetivo, 1 / 72);
  assert.ok(primero > 0 && primero < 0.01, `first frame moves a hair (${primero})`);
});

test("the setting: a number in cm, −20…20 in steps of 5, 0 by default, only where VR exists; listed in the VR menu between seated mode and height", async () => {
  const { AJUSTES_MOTOR } = await import("../packages/client/src/ajustes-motor.ts");
  const a = AJUSTES_MOTOR.find((x) => x.id === "alturaSentadoVR");
  assert.ok(a, "declared");
  assert.equal(AJUSTES_MOTOR.filter((x) => x.id === "alturaSentadoVR").length, 1);
  assert.equal(a.grupo, "controles");
  assert.equal(a.tipo, "numero");
  assert.deepEqual([a.min, a.max, a.paso, a.defecto, a.unidad], [-20, 20, 5, 0, "cm"]);
  assert.deepEqual(a.requiere, ["xrVr"]);
  const i = AJUSTES_VR.indexOf("controles.alturaSentadoVR");
  assert.ok(i > 0 && AJUSTES_VR[i - 1] === "controles.sentadoVR" && AJUSTES_VR[i + 1] === "controles.alturaVR", "in the wrist menu next to the switch");
});

test("the setting's range matches the pure clamp (what the menu offers is what the view accepts)", async () => {
  const { AJUSTES_MOTOR } = await import("../packages/client/src/ajustes-motor.ts");
  const a = AJUSTES_MOTOR.find((x) => x.id === "alturaSentadoVR") as { min: number; max: number };
  cerca(a.min / 100, AJUSTE_SENTADO_M.min);
  cerca(a.max / 100, AJUSTE_SENTADO_M.max);
});

test("spoken: both languages, the switch and the trim, with sign and unit", () => {
  assert.match(fraseModoSentado(true, "en"), /Seated mode on/);
  assert.match(fraseModoSentado(false, "en"), /Seated mode off/);
  assert.match(fraseModoSentado(true, "es"), /Modo sentado encendido/);
  assert.match(fraseModoSentado(false, "es"), /Modo sentado apagado/);
  assert.equal(fraseAjusteSentado(5, "en"), "Seated height: +5 centimetres.");
  assert.equal(fraseAjusteSentado(-10, "en"), "Seated height: -10 centimetres.");
  assert.equal(fraseAjusteSentado(0, "en"), "Seated height: as measured.");
  assert.equal(fraseAjusteSentado(15, "es"), "Altura sentado: +15 centímetros.");
  assert.equal(fraseAjusteSentado(0, "es"), "Altura sentado: como se mide.");
});
