// pulido-hud: one visual family for the HUD. What a test in Node can hold: the shared variables exist, the bottom stack never
// overlaps (bar grows up to two rows), the bar has no fixed height, the top bar's buttons are all icons, and every glyph a HUD
// control shows is in the house icon set (Phosphor), none drawn by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARCOS_PLAZA, cajaDe, rectDe, cssMarcos, sitioDe } from "../packages/client/src/densidad.ts";
import { icono, pathsIcono } from "../apps/plaza/iconos.ts";
import { iconoDe } from "../packages/render/src/menu-secciones.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const marco = (id: string) => MARCOS_PLAZA.find((m) => m.id === id)!;

test("the family's variables are declared once, in tema.css, for MAPAS and AVATAR to share", () => {
  const css = leer("apps/plaza/tema.css");
  for (const v of ["--hud-cristal", "--hud-control", "--hud-control-h", "--hud-filete", "--hud-velo", "--hud-blur", "--hud-ico"]) assert.match(css, new RegExp(`${v}:`), v);
});

test("bottom stack: bar < skills < contextual action (each pushed by the real height of the ones below), no overlap from 1280×720 up, 12 px or more from the edge", () => {
  for (const [W, H] of [[1280, 720], [1440, 900], [1600, 900], [1920, 1080], [2560, 1440]] as const) {
    // two rows of the bar: 2 × 48 + 8 gap + 2 × 8 padding + 2 border; the page measures it and stacks the rest over it (`tras`)
    const sitios = { "hud.acciones": sitioDe(122, true), "hud.habilidades": sitioDe(66, true) };
    const bar = rectDe({ ...cajaDe(marco("hud.acciones"), "normal")!, alto: 122 }, W, H);
    const hab = rectDe({ ...cajaDe(marco("hud.habilidades"), "normal")!, alto: 66 }, W, H, sitios), accion = rectDe(cajaDe(marco("hud.accion"), "normal")!, W, H, sitios);
    assert.ok(bar.y + bar.h <= H - 12, `${W}×${H}: the bar keeps its margin`);
    assert.ok(hab.y + hab.h <= bar.y - 8, `${W}×${H}: the skills are above the bar`);
    assert.ok(accion.y + accion.h <= hab.y - 4, `${W}×${H}: the contextual action is above the skills`);
    assert.equal(hab.x, bar.x, "same axis"); assert.equal(hab.w, bar.w, "same width");
  }
});

test("the action bar has a floor, not a fixed height (a second row used to be clipped at the bottom edge)", () => {
  const css = cssMarcos();
  const regla = css.split("\n").find((l) => l.includes("body #acciones{"))!;
  assert.ok(regla.includes("min-height:66px"), regla);
  assert.ok(!/[^-]height:/.test(regla), "no fixed height on #acciones");
});

test("the top bar says «Frases» with an icon like its neighbours; the name stays for screen readers", () => {
  const f = leer("apps/plaza/frases.ts");
  assert.match(f, /className: "solo-icono"/);
  assert.match(f, /icono\("chat-text"\)/);
  assert.match(f, /className: "solo-lector"/);
});

test("every glyph of a HUD control is a house icon: the bag is a backpack, the clock is Phosphor, nothing drawn by hand", () => {
  assert.equal(iconoDe("bolsa"), "backpack");
  for (const n of ["backpack", "clock", "chat-text", "microphone", "microphone-slash", "users", "camera", "bell", "list", "scroll", "lightning", "moon-stars"]) {
    assert.equal(pathsIcono(n).length, 1, `${n} is in iconos.ts`);
    assert.match(icono(n), /viewBox="0 0 256 256"/);
  }
  const html = leer("apps/plaza/index.html"), reloj = html.slice(html.indexOf('<p id="reloj"'), html.indexOf("</p>", html.indexOf('<p id="reloj"')));
  assert.ok(reloj.includes('viewBox="0 0 256 256"') && !reloj.includes("<circle"), "the clock is the house glyph, not a drawn circle");
});

test("every top offset of the HUD frames is a multiple of 4 and the side margin is 16 (as the minimap's)", () => {
  for (const id of ["hud.ahora", "hud.avisos", "hud.barra", "hud.reloj", "hud.minimapa", "hud.personaje", "hud.misiones"]) {
    const c = cajaDe(marco(id), "normal")!;
    assert.equal(c.dy % 4, 0, `${id}: dy ${c.dy}`);
    if (c.ancla !== "arriba-centro") assert.equal(c.dx, 16, `${id}: dx`);
  }
});

test("the drop-zone hint stays hidden until a drag makes it active (its own style arrives late)", () => {
  assert.match(leer("apps/plaza/tema.css"), /#soltar:not\(\.activo\)\s*\{\s*display:\s*none/);
});
