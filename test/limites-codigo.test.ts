// LIM1 (principle 3, «a limit nobody can check is a promise»): every limits.json row whose value IS a constant of the code
// is read from that constant and compared. A row proven this way is `config` (or `measured`, when a test also measures it),
// never `estimated`; and a `config` row that nothing here covers fails, so the word keeps meaning something.
// What this test does NOT do: measure anything. A number that needs a device, a run or a study stays `estimated`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { TICK_HZ, SOLIDS_MAX, BOUND, QUIETO_MAX, IMPULSO_MAX } from "../packages/sim/src/index.ts";
import { FX_ONE } from "../packages/core/src/index.ts";
import { SEGURO_CADA, ORDENES_TICK_MAX } from "../packages/instance/src/index.ts";
import { SNAPSHOT_EVERY, SAMPLE_MS, MAX_BODY } from "../packages/server/src/server.ts";
import { SNAPSHOT_EVERY as BENCH_SNAPSHOT_EVERY } from "../packages/server/src/bench.ts";
import { AFORO_MAX } from "../packages/server/src/aventura.ts";
import { CONEXIONES_POR_IP_DEFECTO } from "../packages/server/src/tope-ip.ts";
import { CLIP_QA_MAX_MB, CLIPS_QA_TOTAL_MB } from "../packages/server/src/clips-qa.ts";
import { VOZ_QA_MAX_MB, VOZ_QA_TOTAL_MB } from "../packages/server/src/voz-qa.ts";
import { XR_ESCALA_SUELO } from "../packages/render/src/regulador-xr.ts";
import { APP_JSON_MAX, APP_MAIN_MAX, APP_ACTIVOS_MAX, APP_ACTIVOS_MB, APP_PROPIEDADES_MAX, APP_EVENTOS_MAX, APPS_MAX } from "../packages/server/src/apps.ts";
import { GUIONES_MAX, GUION_CPU_MS, GUION_CARGA_MS, GUION_MEMORIA_MB } from "../packages/server/src/apps-ejecutar.ts";
import { VOZ_RADIO_M, VOZ_TOPE, VOZ_TRAMA_MAX } from "../packages/net/src/voz.ts";
import { IMAGEN_PX, TOPE_PARTICULAS, LUCES_FUEGO } from "../packages/render/src/calidad.ts";
import { createPower } from "../packages/render/src/power.ts";
import type { Caps } from "../packages/render/src/power.ts";
import { VELOCIDAD_MAX } from "../packages/render/src/vr-paso.ts";
import { CUPO_VRM, VRM_HASTA_M, ANIMAR_HASTA_M, TRIANGULOS_MAX } from "../packages/render/src/avatares-politica.ts";
import { ACTIVAS_MAX } from "../features/misiones/maquina.ts";
import { LIM as LIM_MISIONES } from "../features/misiones/formato.ts";
import { TEXTO_MAX as CHAT_TEXTO_MAX, NOMBRES_M, NOMBRES_MAX } from "../features/chat/feature.ts";
import { FUNDIDO_MS } from "../features/suelo/feature.ts";
import { ESPACIO_OBJETOS_MAX, ESPACIO_INVITADOS_MAX } from "../features/espacios/feature.ts";
import { CONTADORES_MAX } from "../features/contadores/feature.ts";
import { LIM as LIM_INVENTARIO, BOLSA_HUECOS } from "../features/inventario/reglas.ts";

type Row = { axis: string; scope: string; key: string; value: unknown; state: string; source?: string; test?: string };
const lim = JSON.parse(readFileSync("limits.json", "utf8")) as { limits: Row[] };
const row = (axis: string, scope: string, key: string): Row | undefined => lim.limits.find((e) => e.axis === axis && e.scope === scope && e.key === key);

// What the page decides for a device class, read through the real policy (pure: fake capabilities, no browser).
const ESCRITORIO: Caps = { coarsePointer: false, saveData: false, deviceMemoryGB: 8, dpr: 3 };
const MOVIL: Caps = { coarsePointer: true, saveData: false, deviceMemoryGB: 4, dpr: 3 };
const MOVIL_VIEJO: Caps = { coarsePointer: true, saveData: false, deviceMemoryGB: 2, dpr: 3 };
const politica = (c: Caps) => { const p = createPower(c); return { fps: p.targetFps(true), quieto: p.targetFps(false), ratio: p.pixelRatio() }; };

type Cobertura = { axis: string; scope: string; key: string; file: string; name: string; read: () => unknown };
const any = (key: string, file: string, name: string, read: () => unknown): Cobertura => ({ axis: "any", scope: "all", key, file, name, read });
const nivel = (scope: string, key: string, file: string, name: string, read: () => unknown): Cobertura => ({ axis: "device", scope, key, file, name, read });
const SIM = "packages/sim/src/index.ts", INST = "packages/instance/src/index.ts", SERVER = "packages/server/src/server.ts";
const APPS = "packages/server/src/apps.ts", EJEC = "packages/server/src/apps-ejecutar.ts", VOZ = "packages/net/src/voz.ts";
const CALIDAD = "packages/render/src/calidad.ts", POWER = "packages/render/src/power.ts", AVAT = "packages/render/src/avatares-politica.ts";

const TABLA: Cobertura[] = [
  // simulation and server
  any("tick_rate", SIM, "TICK_HZ", () => TICK_HZ),
  any("snapshot_rate", SERVER, "SNAPSHOT_EVERY", () => TICK_HZ / SNAPSHOT_EVERY),
  any("feature_saved_loss_on_crash", SERVER, "SAMPLE_MS", () => SAMPLE_MS / 1000),
  any("safe_spot_interval", INST, "SEGURO_CADA", () => SEGURO_CADA / TICK_HZ),
  any("ordenes_tick_max", INST, "ORDENES_TICK_MAX", () => ORDENES_TICK_MAX),
  any("quieto_max_s", SIM, "QUIETO_MAX", () => QUIETO_MAX / TICK_HZ),
  any("impulso_max_ms", SIM, "IMPULSO_MAX", () => IMPULSO_MAX / FX_ONE),
  any("world_half_size", SIM, "BOUND", () => BOUND / FX_ONE),
  any("solidos_max", SIM, "SOLIDS_MAX", () => SOLIDS_MAX),
  any("world_people_cap", "packages/server/src/aventura.ts", "AFORO_MAX", () => AFORO_MAX),
  any("connections_per_ip", "packages/server/src/tope-ip.ts", "CONEXIONES_POR_IP_DEFECTO", () => CONEXIONES_POR_IP_DEFECTO),
  any("qa_clip_max_mb", "packages/server/src/clips-qa.ts", "CLIP_QA_MAX_MB", () => CLIP_QA_MAX_MB),
  any("qa_clips_total_mb", "packages/server/src/clips-qa.ts", "CLIPS_QA_TOTAL_MB", () => CLIPS_QA_TOTAL_MB),
  any("qa_voz_trozo_max_mb", "packages/server/src/voz-qa.ts", "VOZ_QA_MAX_MB", () => VOZ_QA_MAX_MB),
  any("qa_voz_total_mb", "packages/server/src/voz-qa.ts", "VOZ_QA_TOTAL_MB", () => VOZ_QA_TOTAL_MB),
  any("xr_viewport_scale_min", "packages/render/src/regulador-xr.ts", "XR_ESCALA_SUELO", () => XR_ESCALA_SUELO),
  any("feature_http_body_max", SERVER, "MAX_BODY", () => MAX_BODY),
  // adventure apps
  any("app_json_max_kb", APPS, "APP_JSON_MAX", () => APP_JSON_MAX / 1024),
  any("app_main_max_kb", APPS, "APP_MAIN_MAX", () => APP_MAIN_MAX / 1024),
  any("app_files_max", APPS, "APP_ACTIVOS_MAX", () => APP_ACTIVOS_MAX),
  any("app_assets_max_mb", APPS, "APP_ACTIVOS_MB", () => APP_ACTIVOS_MB),
  any("app_properties_max", APPS, "APP_PROPIEDADES_MAX", () => APP_PROPIEDADES_MAX),
  any("app_events_max", APPS, "APP_EVENTOS_MAX", () => APP_EVENTOS_MAX),
  any("apps_per_world_max", APPS, "APPS_MAX", () => APPS_MAX),
  any("app_script_cpu_ms", EJEC, "GUION_CPU_MS", () => GUION_CPU_MS),
  any("app_script_load_ms", EJEC, "GUION_CARGA_MS", () => GUION_CARGA_MS),
  any("app_script_heap_mb", EJEC, "GUION_MEMORIA_MB", () => GUION_MEMORIA_MB),
  any("app_scripts_max", EJEC, "GUIONES_MAX", () => GUIONES_MAX),
  // voice, chat, features
  any("voz_radio_m", VOZ, "VOZ_RADIO_M", () => VOZ_RADIO_M),
  any("voz_tope", VOZ, "VOZ_TOPE", () => VOZ_TOPE),
  any("chat_text_max", "features/chat/feature.ts", "TEXTO_MAX", () => CHAT_TEXTO_MAX),
  any("names_reach", "features/chat/feature.ts", "NOMBRES_M", () => NOMBRES_M),
  any("names_per_page_max", "features/chat/feature.ts", "NOMBRES_MAX", () => NOMBRES_MAX),
  any("space_objects_max", "features/espacios/feature.ts", "ESPACIO_OBJETOS_MAX", () => ESPACIO_OBJETOS_MAX),
  any("space_guests_max", "features/espacios/feature.ts", "ESPACIO_INVITADOS_MAX", () => ESPACIO_INVITADOS_MAX),
  any("counters_per_world_max", "features/contadores/feature.ts", "CONTADORES_MAX", () => CONTADORES_MAX),
  any("return_fade_ms", "features/suelo/feature.ts", "FUNDIDO_MS", () => FUNDIDO_MS),
  any("inventario_arma_portada", "features/inventario/reglas.ts", "armaPortada", () => LIM_INVENTARIO.armaPortada),
  any("inventario_reliquias_portadas", "features/inventario/reglas.ts", "reliquiasPortadas", () => LIM_INVENTARIO.reliquiasPortadas),
  any("inventario_bolsa_huecos", "features/inventario/reglas.ts", "BOLSA_HUECOS", () => BOLSA_HUECOS),
  any("inventario_reserva_max", "features/inventario/reglas.ts", "reserva", () => LIM_INVENTARIO.reserva),
  any("inventario_pila_max", "features/inventario/reglas.ts", "pila", () => LIM_INVENTARIO.pila),
  // quests
  any("quests_active_max", "features/misiones/maquina.ts", "ACTIVAS_MAX", () => ACTIVAS_MAX),
  any("quest_steps_max", "features/misiones/formato.ts", "pasos", () => LIM_MISIONES.pasos),
  any("dialogue_options_max", "features/misiones/formato.ts", "opciones", () => LIM_MISIONES.opciones),
  // avatars
  any("avatar_vrm_triangles_max", AVAT, "TRIANGULOS_MAX", () => TRIANGULOS_MAX),
  any("avatar_animate_within", AVAT, "ANIMAR_HASTA_M", () => ANIMAR_HASTA_M),
  any("vr_stick_speed_cap", "packages/render/src/vr-paso.ts", "VELOCIDAD_MAX", () => VELOCIDAD_MAX * 100),
  nivel("A", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.escritorio),
  nivel("B", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.visor),
  nivel("C", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.movil),
  nivel("D", "vrm_avatars_cap", AVAT, "CUPO_VRM", () => CUPO_VRM.movil),
  nivel("A", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.escritorio),
  nivel("B", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.visor),
  nivel("C", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.movil),
  nivel("D", "vrm_avatars_max_m", AVAT, "VRM_HASTA_M", () => VRM_HASTA_M.movil),
  // render: per device tier
  ...(["A", "B", "C", "D"] as const).flatMap((n) => [
    nivel(n, "image_px_max", CALIDAD, "IMAGEN_PX", () => IMAGEN_PX[n]),
    nivel(n, "particles_per_emitter", CALIDAD, "TOPE_PARTICULAS", () => TOPE_PARTICULAS[n].emisor),
    nivel(n, "particles_total", CALIDAD, "TOPE_PARTICULAS", () => TOPE_PARTICULAS[n].total),
    nivel(n, "fire_lights", CALIDAD, "LUCES_FUEGO", () => LUCES_FUEGO[n]),
  ]),
  // render: the frame policy for a desktop (A) and a phone (C, D). B (a headset in XR) has no constant: the headset owns its refresh rate and image size.
  nivel("A", "target_fps", POWER, "createPower", () => politica(ESCRITORIO).fps),
  nivel("A", "idle_fps", POWER, "createPower", () => politica(ESCRITORIO).quieto),
  nivel("A", "pixel_ratio_max", POWER, "createPower", () => politica(ESCRITORIO).ratio),
  nivel("C", "target_fps", POWER, "createPower", () => politica(MOVIL).fps),
  nivel("C", "idle_fps", POWER, "createPower", () => politica(MOVIL).quieto),
  nivel("C", "pixel_ratio_max", POWER, "createPower", () => politica(MOVIL).ratio),
  nivel("D", "target_fps", POWER, "createPower", () => politica(MOVIL_VIEJO).fps),
  nivel("D", "idle_fps", POWER, "createPower", () => politica(MOVIL_VIEJO).quieto),
  nivel("D", "pixel_ratio_max", POWER, "createPower", () => politica(MOVIL_VIEJO).ratio),
];

test("limits-code: the table covers at least 20 rows and every key it names exists in limits.json", () => {
  assert.ok(TABLA.length >= 20, `only ${TABLA.length} rows covered`);
  const vistos = new Set<string>();
  for (const c of TABLA) {
    const id = `${c.axis}/${c.scope}/${c.key}`;
    assert.ok(row(c.axis, c.scope, c.key), `${id}: no such row in limits.json (renamed? update test/limites-codigo.test.ts)`);
    assert.ok(!vistos.has(id), `${id}: covered twice`);
    vistos.add(id);
  }
});

test("limits-code: every covered row has the value of the constant it names", () => {
  for (const c of TABLA) {
    const e = row(c.axis, c.scope, c.key)!;
    assert.deepEqual(e.value, c.read(), `limits.json ${c.axis}/${c.scope}/${c.key} = ${JSON.stringify(e.value)} but ${c.file} ${c.name} gives ${JSON.stringify(c.read())}: change the code and the row together`);
  }
});

test("limits-code: the constant named in the table is still in its file", () => {
  for (const c of TABLA) {
    assert.ok(existsSync(c.file), `${c.key}: ${c.file} does not exist`);
    assert.ok(readFileSync(c.file, "utf8").includes(c.name), `${c.key}: ${c.file} no longer mentions ${c.name}`);
  }
});

test("limits-code: a row the code proves is never `estimated`, and a `config` row always is proven here", () => {
  const cubiertas = new Set(TABLA.map((c) => `${c.axis}/${c.scope}/${c.key}`));
  for (const c of TABLA) {
    const e = row(c.axis, c.scope, c.key)!;
    assert.notEqual(e.state, "estimated", `${c.axis}/${c.scope}/${c.key}: its value is the constant ${c.name} (checked above), so its state is config (or measured when a test also measures it)`);
    if (e.state === "config") assert.ok(typeof e.source === "string" && e.source.split(" ")[0] === c.file, `${c.key}: a config row's source must start with ${c.file} (got ${e.source})`);
  }
  for (const e of lim.limits) if (e.state === "config") assert.ok(cubiertas.has(`${e.axis}/${e.scope}/${e.key}`), `${e.axis}/${e.scope}/${e.key} says config but no constant is compared with it in test/limites-codigo.test.ts`);
});

test("limits-code: one snapshot cadence for the server and for the bench that measures it", () => {
  assert.equal(BENCH_SNAPSHOT_EVERY, SNAPSHOT_EVERY);
});

test("limits-code: the file's own invariants (measured → a test on disk; config → a path on disk; the header names the three states)", () => {
  const raw = JSON.parse(readFileSync("limits.json", "utf8"));
  assert.equal(raw.schema, "numinia-engine/limits@1");
  assert.equal(typeof raw.version, "number");
  assert.match(raw.how_to_read, /`config`/);
  for (const e of lim.limits) {
    const id = `${e.axis}/${e.scope}/${e.key}`;
    if (e.state === "measured") assert.ok(typeof e.test === "string" && existsSync(e.test), `${id}: measured needs an existing \`test\` (got ${e.test})`);
    else if (e.state === "config") assert.ok(typeof e.source === "string" && existsSync(e.source.split(" ")[0]), `${id}: config needs a source starting with an existing path (got ${e.source})`);
    else assert.ok(e.state === "estimated" && typeof e.source === "string" && e.source.length > 0, `${id}: estimated needs a source`);
  }
});
