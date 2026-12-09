// MOTOR_IDIOMA · the language a NEW world is born in. It lands in the world's own aventura/ficha.json (`idioma`), so the world's file
// says it from then on (file over app); a world that already exists keeps its own; a wrong code stops the start and says what to write.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { carpetaMundo, idiomaDeNacimiento, plantillaPorNombre, sembrar, sembrarIdioma } from "../packages/server/src/mundo-carpeta.ts";
import { idiomaDelMundo } from "../packages/server/src/idiomas.ts";

const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const BLANK = plantillaPorNombre("blank-world");
const ruta = (): string => { assert.ok(BLANK.ok); return BLANK.ok ? BLANK.ruta : ""; };

test("MOTOR_IDIOMA: unset or empty = the template's language; a language code is taken (lower case); anything else is an error that says what to write", () => {
  assert.deepEqual(idiomaDeNacimiento(undefined), { ok: true, idioma: null });
  assert.deepEqual(idiomaDeNacimiento("  "), { ok: true, idioma: null });
  assert.deepEqual(idiomaDeNacimiento("es"), { ok: true, idioma: "es" });
  assert.deepEqual(idiomaDeNacimiento("PT-BR"), { ok: true, idioma: "pt-br" });
  for (const mal of ["español", "e", "es_ES", "../x"]) {
    const r = idiomaDeNacimiento(mal); assert.equal(r.ok, false, mal);
    if (!r.ok) assert.match(r.error, /MOTOR_IDIOMA .*«es»/);
  }
});

test("a world born with MOTOR_IDIOMA=es says «es» in its ficha.json; every other field of the template's ficha stays", () => {
  const c = carpetaMundo(join(tmp("idioma-nuevo-"), "mundo")), log: string[] = [];
  const antes = json(join(ruta(), "aventura", "ficha.json"));
  assert.equal(sembrar(c, () => {}, undefined, ruta(), "blank-world"), true);
  assert.equal(sembrarIdioma(c, "es", (l) => log.push(l)), true);
  assert.deepEqual(json(join(c.aventura, "ficha.json")), { ...antes, idioma: "es" });
  assert.equal(idiomaDelMundo(c.aventura), "es");
  assert.match(log.join("\n"), /mundo nuevo en «es»/);
});

test("a template without a ficha.json gets no language, and the log says why (a ficha needs a name)", () => {
  const c = carpetaMundo(join(tmp("idioma-sin-ficha-"), "mundo")), log: string[] = [];
  sembrar(c); // the Taller onboarding
  writeFileSync(join(c.aventura, "ficha.json"), "{ roto");
  assert.equal(sembrarIdioma(c, "es", (l) => log.push(l)), false);
  assert.match(log.join("\n"), /no trae aventura\/ficha\.json válida/);
});

const puertaLibre = () => new Promise<number>((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); });
const limpio = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(MOTOR_|AVENTURA_DIR|DATOS_DIR|MUNDO_DIR|ACTIVOS_DIR|SESIONES_DIR|JWT_SECRET|ADMIN_CODE)/.test(k)));
async function arrancar(raiz: string, extra: Record<string, string>): Promise<string> {
  const PORT = await puertaLibre();
  const srv = spawn(process.execPath, ["packages/server/src/main.ts"], { env: { ...limpio(), PORT: String(PORT), HOST: "127.0.0.1", MOTOR_MUNDO: raiz, MOTOR_HABITANTES: "no", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; srv.stdout.on("data", (d) => { log += d; }); srv.stderr.on("data", (d) => { log += d; });
  const fin = new Promise((r) => srv.on("exit", r));
  for (let i = 0; i < 150 && !log.includes("[instancia]") && srv.exitCode === null; i++) await new Promise((r) => setTimeout(r, 100));
  if (srv.exitCode === null) { srv.kill("SIGTERM"); await fin; }
  return log;
}

test("the real server: MOTOR_IDIOMA=es writes the language only when the world is born; a world that exists keeps its own; a wrong code does not start", async () => {
  const raiz = join(tmp("idioma-srv-"), "mundo");
  const log1 = await arrancar(raiz, { MOTOR_PLANTILLA: "blank-world", MOTOR_IDIOMA: "es" });
  assert.match(log1, /mundo nuevo en «es» \(MOTOR_IDIOMA\)/, log1);
  assert.equal(json(join(raiz, "aventura", "ficha.json")).idioma, "es");
  const ficha = join(raiz, "aventura", "ficha.json");
  writeFileSync(ficha, JSON.stringify({ ...json(ficha), idioma: "en" }, null, 2) + "\n"); // the owner changes it in the world's file
  const log2 = await arrancar(raiz, { MOTOR_PLANTILLA: "blank-world", MOTOR_IDIOMA: "es" });
  assert.doesNotMatch(log2, /MOTOR_IDIOMA/, log2);
  assert.equal(json(ficha).idioma, "en", "a world that exists is never re-languaged");
  const log3 = await arrancar(join(tmp("idioma-mal-"), "mundo"), { MOTOR_IDIOMA: "castellano" });
  assert.match(log3, /no arranco: MOTOR_IDIOMA «castellano» no es un código de idioma/);
});
