// e2e leg «nombres-cabeza» (J1b): the name over each person sits just over the head of the VRM THAT person wears (a small, a medium and a
// tall house model), not at one fixed height. Four tabs: A, B and C each choose a different house avatar (avatar.elegir), D watches and asks
// for every name (verNombres). For each of the three: the name plate's lower edge is 0 … 0.3 m over the head's top (`view.cabezaDe`, the
// measured head of that very model); and the three heads are not all at the same height (so a fixed height could not pass).
// Gets BASE (?webgl2&server=…) from tools/auto.sh e2e. Prints JSON; exit 0 only when all is right.
import { createRequire } from "node:module";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
const PW = process.env.PW_CORE ?? new URL("../../node_modules/playwright-core", import.meta.url).pathname;
const CACHE = "/var/home/uruk/arkhitektonian-lab/.cache/ms-playwright";
const nuevo = () => { try { return readdirSync(CACHE).filter((d) => /^chromium_headless_shell-\d+$/.test(d)).sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1])).map((d) => join(CACHE, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find((p) => existsSync(p)); } catch { return undefined; } };
const CHROME = process.env.CHROME ?? nuevo() ?? "";
const BASE = process.env.BASE ?? "http://127.0.0.1:5173/?webgl2";
if (!existsSync(PW) || !existsSync(CHROME)) { console.error("playwright-core or chromium not found; set PW_CORE / CHROME"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 480, height: 300 } });
const errors = [];
const abrir = async (nombre) => {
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
console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);
