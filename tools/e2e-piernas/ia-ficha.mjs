// e2e-lenta
// e2e leg (P4b part 2, D11): an AI inhabitant's own card. Starts its own server (with an agents secret, so inhabitants are recognised), its
// own habitants service (Lía of the example world, the script — no model is ever called) and page on spare ports, then one tab joins and:
//  · `session.features.cards()` lists the AI (feature «ia») with its name «Lía · IA», role persona, that it is an AI, both languages;
//  · the map's list shows it as an AI (kind «agente») and its detail says the card's words (what it is, its model, what it can do);
//  · a person (this tab) has no card of that kind; no page errors.
// Env: SHOTS=<folder> saves a picture; E2E_SERVER_PORT / E2E_VITE_PORT (default 9690 / 9691); CHROME / PW_CORE as in the other legs.
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, cpSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveChrome } from "../e2e-chrome.mjs";

const REPO = new URL("../../", import.meta.url).pathname;
const PW = process.env.PW_CORE ?? join(REPO, "node_modules/playwright-core");
const CHROME = resolveChrome();
const SHOTS = process.env.SHOTS ?? "";
const SP = Number(process.env.E2E_SERVER_PORT ?? 9690), VP = Number(process.env.E2E_VITE_PORT ?? 9691);
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const { chromium } = createRequire(import.meta.url)(PW);

const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-ia-ficha-"));
const aventura = join(tmp, "aventura");
cpSync(join(REPO, "aventuras/ejemplo"), aventura, { recursive: true });
const SECRETO = "e2e-ia-ficha-agentes-secreto-0001";

const procs = [], logs = {};
const arrancar = (cmd, args, env, nombre) => {
  const p = spawn(cmd, args, { cwd: REPO, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  logs[nombre] = ""; p.stdout.on("data", (d) => { logs[nombre] += d; }); p.stderr.on("data", (d) => { logs[nombre] += d; });
  procs.push(p); return p;
};
const parar = () => { for (const p of procs) { try { p.kill("SIGTERM"); } catch { /* gone */ } } };
process.on("exit", parar);

arrancar("node", ["packages/server/src/main.ts"], { PORT: String(SP), MOTOR_SECRET: "e2e-ia-ficha-este-mundo-secreto-xxxx", MOTOR_AGENTES_SECRET: SECRETO, AVENTURA_DIR: aventura, DATOS_DIR: join(tmp, "datos"), SESIONES_DIR: join(tmp, "sesiones"), MOTOR_CONSTRUIR: "todos" }, "server");
arrancar("npx", ["vite", "--config", "apps/plaza/vite.config.mjs"], { PLAZA_PORT: String(VP) }, "vite");
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const s = await fetch(`http://127.0.0.1:${SP}/`).catch(() => null); if (r.ok && s) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
arrancar("node", ["packages/agent/src/main.ts"], { MOTOR_URL: `ws://127.0.0.1:${SP}`, AVENTURA_DIR: aventura, MOTOR_AGENTES_SECRET: SECRETO }, "habitantes");
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;

const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [], out = { checks: {}, errors };
const ok = (k, v, extra) => { out.checks[k] = !!v; if (extra !== undefined) out[k] = extra; };
let fallo = null;
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 40000 });
  // 1) the AI arrives and its card is among the page's cards
  const llegada = await p.waitForFunction(() => globalThis.__numinia.session.features.cards().some((c) => c.feature === "ia"), null, { timeout: 40000 }).then(() => true, () => false);
  ok("fichaEnCards", llegada);
  const ficha = await p.evaluate(() => { const c = globalThis.__numinia.session.features.cards().find((x) => x.feature === "ia"); const yo = String(globalThis.__numinia.session.entity); return c ? { key: c.key, role: c.role, name: c.name, es: c.description, en: c.en?.description ?? null, at: c.at ?? null, yo: globalThis.__numinia.session.features.cards().some((x) => x.feature === "ia" && x.key === yo) } : null; });
  out.ficha = ficha;
  ok("nombreYRol", ficha?.name === "Lía · IA" && ficha?.role === "persona");
  ok("diceQueEsIA", /^Es una IA, no una persona\./.test(ficha?.es ?? "") && /^This is an AI, not a person\./.test(ficha?.en ?? ""));
  ok("sinLugarPropio", ficha?.at === null);
  ok("unaPersonaNoTiene", ficha?.yo === false);
  // 2) the map lists it as an AI and says the card's words in its detail
  await p.evaluate(() => globalThis.__numinia.mapa.abrir());
  const marca = await p.waitForFunction(() => globalThis.__numinia.mapa.marcadores().some((m) => m.tipo === "agente" && m.nombre === "Lía · IA" && typeof m.detalle === "string" && m.detalle.startsWith("Es una IA")), null, { timeout: 15000 }).then(() => true, () => false);
  ok("marcadorConSusPalabras", marca, await p.evaluate(() => globalThis.__numinia.mapa.marcadores().filter((m) => m.tipo === "agente").map((m) => ({ nombre: m.nombre, detalle: m.detalle ?? null }))));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/ia-ficha-mapa.png` });
  ok("sinErroresDePagina", errors.length === 0, errors.slice(0, 3));
} catch (e) { fallo = String(e?.stack ?? e); }
finally { await browser.close().catch(() => {}); parar(); }
out.logHabitantes = logs.habitantes?.split("\n").slice(-4);
console.log(JSON.stringify(out, null, 1));
if (fallo) { console.error("FALLA:", fallo); console.error(logs.server?.split("\n").slice(-8).join("\n")); process.exit(1); }
const mal = Object.entries(out.checks).filter(([, v]) => !v).map(([k]) => k);
if (mal.length) { console.error("FALLAN:", mal.join(", ")); process.exit(1); }
console.log("ALL OK");
