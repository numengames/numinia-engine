// QA Range · a TYPE of world (plantillas/qa-range), chosen by name with MOTOR_PLANTILLA. A ruler, not a game: a movement
// course, a parkour circuit, a colour wall, materials, contrast floors and distance posts, all written by
// tools/plantilla-qa-range.mjs (own work, CC0, deterministic). Its words are English with the Spanish sheet as a file.
// The movement pieces collide by their triangles (`colision: malla`): this test walks them with the real sim, so a
// change that walls them in again (their box counted as a solid) fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { carpetaMundo, esMundoNuevo, PLANTILLAS, plantillaPorNombre, sembrar } from "../packages/server/src/mundo-carpeta.ts";
import { leerFicha } from "../packages/server/src/aventura.ts";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { createSim, spawnAvatar, step, setMesh, setSolids, setBody, solidsFrom, BTN_JUMP, BTN_RUN } from "../packages/sim/src/index.ts";
import { fx, fxToFloat } from "../packages/core/src/index.ts";

const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const todos = (d: string) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(d.length + 1)).sort();
const QA = plantillaPorNombre("qa-range");
const ruta = (): string => { assert.ok(QA.ok, "plantillas/qa-range exists"); return QA.ok ? QA.ruta : ""; };
const SPANISH = /[áéíóúñ¿¡]/;
const biblioteca = new Set((JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")) as { modelos: { modelo: string }[] }).modelos.map((m) => m.modelo));
const objetos = (): [string, Record<string, unknown>][] => {
  const vivos = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(join(ruta(), "datos", "objetos.jsonl"), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(l) as { op: string; key: string; value?: Record<string, unknown> };
    if (e.op === "s" && e.value) vivos.set(e.key, e.value); else if (e.op === "d") vivos.delete(e.key);
  }
  return [...vivos];
};

test("MOTOR_PLANTILLA=qa-range resolves; the default is still the Taller", () => {
  assert.ok(QA.ok); if (QA.ok) assert.equal(QA.ruta, join(PLANTILLAS, "qa-range"));
  const d = plantillaPorNombre(undefined); assert.ok(d.ok); if (d.ok) assert.equal(d.nombre, "taller");
});

test("a new folder is born with the whole range: sheet, environment and the built pieces with their files", () => {
  const c = carpetaMundo(join(tmp("pv-qa-"), "mundo")), log: string[] = [];
  assert.equal(esMundoNuevo(c), true);
  assert.equal(sembrar(c, (l) => log.push(l), undefined, ruta(), "qa-range"), true);
  assert.deepEqual(todos(c.raiz), todos(ruta()).filter((x) => x !== "REUSE.toml"), "the folder is the template, file for file");
  assert.match(log.join("\n"), /nace de la plantilla «qa-range»/);
  assert.equal(readdirSync(c.activos).length, 6, "course, parkour, colour wall, materials, floors, posts");
});

test("the generator is the source: running it again writes the same bytes", () => {
  const antes = todos(ruta()).map((f) => [f, createHash("sha256").update(readFileSync(join(ruta(), f))).digest("hex")]);
  const r = spawnSync(process.execPath, ["tools/plantilla-qa-range.mjs"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(todos(ruta()).map((f) => [f, createHash("sha256").update(readFileSync(join(ruta(), f))).digest("hex")]), antes);
});

test("every file is named by its own sha256; every object points at a file that is there or at the house library", () => {
  const activos = join(ruta(), "datos", "activos"), hay = new Set<string>();
  for (const f of readdirSync(activos)) { assert.equal(createHash("sha256").update(readFileSync(join(activos, f))).digest("hex"), f.replace(/\.\w+$/, ""), f); hay.add(f.replace(/\.\w+$/, "")); }
  const vivos = objetos();
  assert.equal(vivos.length, 15);
  for (const [, o] of vivos) assert.ok(hay.has(String(o.modelo)) || biblioteca.has(String(o.modelo)), `${String(o.nombre)}: its model is in datos/activos or the library`);
  for (const [, o] of vivos) { assert.doesNotMatch(String(o.nombre), SPANISH); assert.ok(Buffer.byteLength(String(o.nombre)) <= 60, String(o.nombre)); assert.equal(o.fijado, true, `${String(o.nombre)} is pinned`); }
  assert.deepEqual(vivos.filter(([, o]) => o.colision === "malla").map(([, o]) => String(o.nombre).split(":")[0]), ["Movement course", "Parkour circuit"]);
});

test("the sheet: English name and words, semantic version, creator Numen Games, owner pending; the Spanish sheet is a file", () => {
  const f = leerFicha(join(ruta(), "aventura")); assert.deepEqual(f.problemas, []);
  assert.equal(f.ficha?.nombre, "QA Range");
  assert.match(String(f.ficha?.version), /^\d+\.\d+\.\d+$/);
  assert.equal(f.ficha?.creador, "Numen Games"); assert.equal(f.ficha?.dueno, "pending");
  for (const x of todos(ruta()).filter((x) => !x.startsWith("aventura/idiomas/") && !x.endsWith(".glb"))) assert.doesNotMatch(readFileSync(join(ruta(), x), "utf8"), SPANISH, `${x} is English`);
  assert.equal(JSON.parse(readFileSync(join(ruta(), "aventura", "idiomas", "es.ficha.json"), "utf8")).nombre, "Campo de pruebas");
  assert.match(readFileSync(join(ruta(), "aventura", "LICENSE.md"), "utf8"), /CC0 1\.0 Universal/);
  assert.match(readFileSync(join(ruta(), "REUSE.toml"), "utf8"), /CC0-1\.0/);
});

test("the CLI an author uses accepts the shipped template", () => {
  const cli = spawnSync(process.execPath, ["tools/aventura.ts", join(ruta(), "aventura")], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stdout + cli.stderr); assert.match(cli.stdout, /Todo en orden/);
});

test("with the real sim, every stair and ramp of the course is climbed and a 1 m ledge is reached with one jump", async () => {
  const vivos = objetos();
  const bvh = await construirMalla((h, ext) => { try { return new Uint8Array(readFileSync(join(ruta(), "datos", "activos", `${h}.${ext}`))); } catch { return null; } })(vivos);
  assert.ok(bvh, "the two malla pieces build the world mesh");
  const solidos = solidsFrom(vivos);
  assert.equal(solidos.length / 6, 2, "only the colour wall and the materials are boxes: a malla piece is not walled in by its box");
  const anda = (x: number, z: number, botones: (t: number) => number, mx = 0, mz = -127) => {
    const s = createSim(2, 1), e = spawnAvatar(s, 0); setMesh(s, bvh); setSolids(s, solidos);
    setBody(s, e, { x: fx(x), y: 0, z: fx(z), vy: 0, air: 0, buf: 0 });
    let max = 0;
    for (let t = 0; t < 300; t++) { step(s, new Int32Array([e, mx, mz, botones(t)])); max = Math.max(max, fxToFloat(s.tf.cols.y[e])); }
    return max;
  };
  [0.6, 1.08, 1.5, 2.1].forEach((top, i) => assert.ok(anda(-8 - i * 2.6 + 0.8, -1, () => 0) >= top - 0.02, `stairs ${i + 1} climbed to ${top} m`));
  [15, 25, 35, 45].forEach((g, i) => assert.ok(anda(-8 - (4 + i) * 2.6 + 0.8, -1, () => 0) >= 1.48, `ramp ${g} deg climbed`));
  // a 1 m ledge: one jump at a run gets you on top
  assert.ok(anda(-8 - 1 * 2.6 + 0.8, 6, (t) => BTN_RUN | (t === 2 ? BTN_JUMP : 0)) >= 0.98, "a 1 m ledge with one jump");
});

const puertaLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|JWT_SECRET|ADMIN_CODE)/.test(k)));

test("the real server with MOTOR_PLANTILLA=qa-range on a fresh folder starts the range, English, nothing refused", async () => {
  const raiz = join(tmp("pv-qa-srv-"), "mundo"), PORT = await puertaLibre();
  const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { env: { ...limpio(), PORT: String(PORT), HOST: "127.0.0.1", MOTOR_MUNDO: raiz, MOTOR_PLANTILLA: "qa-range", MOTOR_HABITANTES: "no" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
  try {
    for (let i = 0; i < 200 && !log.includes("[instancia]"); i++) await new Promise((r) => setTimeout(r, 100));
    assert.ok(log.includes("[instancia]"), log);
    for (const re of [/nace de la plantilla «qa-range»/, /\[ficha\] el mundo se llama «QA Range»/]) assert.match(log, re);
    assert.doesNotMatch(log, /sin ficha|no se usa|problema|desconocida|clave desconocida|falta el modelo|no existe/i, "no file of the template is refused by the engine");
    const st = await (await fetch(`http://127.0.0.1:${PORT}/status`)).json() as Record<string, unknown>;
    assert.equal(st.nombre, "QA Range");
    assert.ok(existsSync(join(raiz, "datos", "objetos.jsonl")));
  } finally { srv.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 300)); }
});
