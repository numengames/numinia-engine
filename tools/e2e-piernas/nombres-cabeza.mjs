// e2e leg «nombres-cabeza» (J1b): the name over each person sits just over the head of the VRM THAT person wears (a small, a medium and a
// tall house model), not at one fixed height. Four tabs: A, B and C each choose a different house avatar (avatar.elegir), D watches and asks
// for every name (verNombres). For each of the three: the name plate's lower edge is 0 … 0.3 m over the head's top (`view.cabezaDe`, the
// measured head of that very model); and the three heads are not all at the same height (so a fixed height could not pass).
// Ignores BASE (own server and page, see below). Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const nuevo = () => { try { return readdirSync(CACHE).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])).map((d) => join(CACHE, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find((p) => existsSync(p)); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? nuevo() ?? "";
// Own server and page (E2E_SERVER_PORT / E2E_VITE_PORT, default 8951 / 5351) on a throwaway world where everybody appears in a 2 m circle: in the
// house plaza people appear tens of metres apart, out of the observer's view and draw distance, and a name plate is only drawn for who is drawn.
const REPO = new URL("../../", import.meta.url).pathname;
const SP = Number(process.env.E2E_SERVER_PORT ?? 8951), VP = Number(process.env.E2E_VITE_PORT ?? 5351);
const tmp = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "e2e-nombres-cabeza-"));
const entorno = join(tmp, "entorno"), datos = join(tmp, "datos");
mkdirSync(entorno); mkdirSync(datos);
writeFileSync(join(entorno, "entorno.json"), JSON.stringify({ schema: "numinia-engine/entorno@1", aparicion: { x: 21, z: 10, radio: 1 } }, null, 2));
const procs = [];
const arrancar = (args, env) => { const p = spawn("node", args, { cwd: REPO, env: { ...process.env, ...env }, stdio: "ignore", detached: true }); procs.push(p); };
const BASE = `http://127.0.0.1:${VP}/?webgl2&server=ws://127.0.0.1:${SP}`;
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
arrancar(["packages/server/src/main.ts"], { PORT: String(SP), MUNDO_DIR: entorno, DATOS_DIR: datos, SESIONES_DIR: join(tmp, "sesiones"), AVENTURA_DIR: "" });
arrancar(["node_modules/vite/bin/vite.js", "--config", "apps/plaza/vite.config.mjs", "--strictPort"], { PLAZA_PORT: String(VP) });
for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${VP}/`); const h = await fetch(`http://127.0.0.1:${SP}/health`).catch(() => null); if (r.ok && h?.ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const errors = [];
const abrir = async (nombre) => {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } }); // one context per person: tabs of one context are the same guest
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`${nombre}: ${e}`));
  await p.goto(BASE);
  await p.waitForFunction(() => globalThis.__numinia?.probe.done && globalThis.__numinia.session.entity >= 0, null, { timeout: 60000 });
  return p;
};
const out = { ok: false };
try {
  const [a, b, c] = [await abrir("a"), await abrir("b"), await abrir("c")];
  const d = await abrir("d");
  const yo = (p) => p.evaluate(() => globalThis.__numinia.session.entity);
  const ids = [await yo(a), await yo(b), await yo(c)];
  // each one picks a different house avatar (the catalogue has at least three)
  const elegidos = [];
  for (const [i, p] of [a, b, c].entries()) elegidos.push(await p.evaluate((m) => globalThis.__numinia.session.features.send("avatar", "elegir", { tipo: "casa", modelo: m, sha: "", ext: "" }), i));
  out.elegidos = elegidos;
  await d.evaluate(() => globalThis.__numinia.view.verNombres(true)); // names show only over who you look at; this leg asks for all of them
  // D draws the three VRMs (own + 3 others) and the three names
  await d.waitForFunction((w) => { const n = globalThis.__numinia, l = n.view.avatares().lista; return w.every((id) => l.find((x) => x.id === id)?.dibujado) && w.every((id) => n.view.nameTags().some((t) => t.target === id && t.drawn)); }, ids, { timeout: 90000 }).catch(() => {});
  await d.waitForTimeout(1200);
  const medidas = await d.evaluate((w) => {
    const v = globalThis.__numinia.view, l = v.avatares().lista, tags = v.nameTags();
    return w.map((id) => { const t = tags.find((x) => x.target === id), cab = v.cabezaDe(id); return { id, modelo: l.find((x) => x.id === id)?.modelo ?? null, dibujado: l.find((x) => x.id === id)?.dibujado ?? false, placaY: t?.y ?? null, cabeza: cab, hueco: t?.y != null && cab != null ? Math.round((t.y - cab) * 1000) / 1000 : null }; });
  }, ids);
  out.medidas = medidas;
  const modelos = new Set(medidas.map((m) => m.modelo));
  const alturas = medidas.map((m) => m.cabeza).filter((x) => x !== null);
  out.modelosDistintos = modelos.size;
  out.alturaCabezas = alturas.map((x) => Math.round(x * 100) / 100);
  const bien = medidas.every((m) => m.dibujado && m.hueco !== null && m.hueco >= 0 && m.hueco <= 0.3);
  const distintas = alturas.length === 3 && Math.max(...alturas) - Math.min(...alturas) > 0.05;
  out.errores = errors;
  out.ok = bien && modelos.size === 3 && distintas && errors.length === 0;
} catch (e) { out.error = String(e).split("\n")[0]; out.errores = errors; }
await browser.close();
for (const p of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* gone */ } }
rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);
