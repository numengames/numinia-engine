// The house frame (apps/plaza/marco-casa.ts + marco-casa.css): one fan and four corners per panel, an emblem per piece,
// idempotent, the header's close control painted once, the sizes of the contract, and the glass off-switches kept.
// The plaza has no DOM library in its tests, so the panel is a small fake that knows what vestirMarco touches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EMBLEMA, TAMANOS, adornosHtml, piezaDeId, vestirMarco, type Pieza } from "../apps/plaza/marco-casa.ts";
import { CSS_FUENTES, CSS_FUENTES_LIBRO } from "../apps/plaza/fuentes.ts";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

class Clases {
  s = new Set<string>();
  add(...c: string[]) { for (const x of c) this.s.add(x); }
  contains(c: string) { return this.s.has(c); }
}
class Falso {
  tagName: string; id = ""; classList = new Clases(); dataset: Record<string, string> = {}; children: Falso[] = []; attrs = new Map<string, string>();
  innerHTML = ""; title = ""; padre: Falso | null = null;
  constructor(tag: string, clases: string[] = [], id = "") { this.tagName = tag.toUpperCase(); this.classList.add(...clases); this.id = id; }
  append(...k: Falso[]) { for (const x of k) { x.padre = this; this.children.push(x); } }
  setAttribute(n: string, v: string) { this.attrs.set(n, v); }
  removeAttribute(n: string) { this.attrs.delete(n); }
  remove() { if (this.padre) this.padre.children = this.padre.children.filter((x) => x !== this); }
  insertAdjacentHTML(donde: "afterbegin" | "beforeend", html: string) {
    const clase = /class="([^"]+)"/.exec(html)?.[1].split(" ") ?? [], f = new Falso("span", clase);
    const em = /data-emblema="([^"]+)"/.exec(html)?.[1]; if (em) f.dataset.emblema = em;
    f.innerHTML = html; f.padre = this;
    if (donde === "afterbegin") this.children.unshift(f); else this.children.push(f);
  }
}
const panel = (cabecera = true) => {
  const p = new Falso("dialog", ["panel-j5"], "inventario"); const cab = new Falso("header");
  const x = new Falso("button", ["cerrar"]); cab.append(new Falso("h2"), x);
  if (cabecera) p.append(cab); p.append(new Falso("div", ["cuerpo"]));
  return { p, cab, x };
};
const vestir = (p: Falso, pieza: Pieza) => vestirMarco(p as unknown as HTMLElement, { pieza });
const adornos = (p: Falso) => p.children.filter((c) => c.classList.contains("mc-adornos"));

test("dressing a panel adds the class, the piece and ONE decoration block with four corners and a fan", () => {
  const { p } = panel();
  vestir(p, "bolsa");
  assert.ok(p.classList.contains("marco-casa"));
  assert.equal(p.dataset.pieza, "bolsa");
  assert.equal(adornos(p).length, 1);
  const h = adornos(p)[0].innerHTML;
  assert.equal((h.match(/class="mc-esquina /g) ?? []).length, 4);
  assert.equal((h.match(/class="mc-abanico"/g) ?? []).length, 1);
});

test("idempotent: dressing twice duplicates nothing (decoration, icon, close control)", () => {
  const { p, cab, x } = panel();
  vestir(p, "gente"); const antes = [adornos(p).length, cab.children.length, x.innerHTML];
  vestir(p, "gente");
  assert.deepEqual([adornos(p).length, cab.children.length, x.innerHTML], antes);
  assert.equal(cab.children.filter((c) => c.classList.contains("mc-icono")).length, 1);
});

test("every piece with an emblem draws its own strokes in the fan; the others a neutral one", () => {
  const vistos = new Set<string>();
  for (const pieza of ["libro", "bolsa", "ficha", "gente", "ajustes"] as const) {
    assert.ok(EMBLEMA[pieza], pieza);
    assert.ok(adornosHtml(pieza).includes(EMBLEMA[pieza]!), pieza);
    vistos.add(EMBLEMA[pieza]!);
  }
  assert.equal(vistos.size, 5, "five different emblems");
  assert.ok(adornosHtml("otro").includes("mc-emblema") && !adornosHtml("otro").includes(EMBLEMA.libro!));
});

test("dressing again with another piece swaps the emblem and still leaves one decoration block", () => {
  const { p } = panel();
  vestir(p, "bolsa"); vestir(p, "ficha");
  assert.equal(adornos(p).length, 1);
  assert.equal(adornos(p)[0].dataset.emblema, "ficha");
  assert.equal(p.dataset.pieza, "ficha");
});

test("the header gets its class, the piece icon and ONE close control painted as Esc + X (id ending in -cerrar too)", () => {
  const { p, cab, x } = panel();
  x.id = "ajustes-cerrar"; x.classList.s.clear(); x.setAttribute("data-en", "Close"); x.setAttribute("data-es", "Cerrar");
  vestir(p, "ajustes");
  assert.ok(cab.classList.contains("mc-cab"));
  assert.ok(x.classList.contains("cierre") && x.classList.contains("cerrar"));
  assert.ok(x.innerHTML.includes("cierre-tecla") && x.innerHTML.includes("Esc") && x.innerHTML.includes("<svg"), x.innerHTML);
  assert.ok(!x.attrs.has("data-en") && !x.attrs.has("data-es"), "the language system must not rewrite the label and wipe the icon");
  assert.equal(x.attrs.get("aria-label"), "Close");
});

test("a panel with no header keeps just the frame; nothing throws", () => {
  const { p } = panel(false);
  vestir(p, "otro");
  assert.equal(adornos(p).length, 1);
});

test("the panels of the contract map to their piece; any other id is «otro»", () => {
  assert.deepEqual(["libro", "inventario", "ficha", "gente", "ajustes"].map(piezaDeId), ["libro", "bolsa", "ficha", "gente", "ajustes"]);
  for (const id of ["mapa-grande", "avisos-centro", "frases", "teclas", "nada"]) assert.equal(piezaDeId(id), "otro");
});

test("marco-casa.css carries the contract's fixed sizes (the same numbers as TAMANOS)", () => {
  const css = leer("apps/plaza/marco-casa.css");
  assert.deepEqual(TAMANOS, { libro: { ancho: 1024, alto: 608 }, bolsa: { ancho: 416, alto: 560 }, ficha: { ancho: 448, alto: 592 }, gente: { ancho: 384, alto: 560 }, ajustes: { ancho: 704, alto: 560 } });
  for (const [pieza, t] of Object.entries(TAMANOS)) {
    assert.ok(css.includes(`.marco-casa[data-pieza="${pieza}"] { --mc-ancho: ${t.ancho}px; --mc-alto: ${t.alto}px; }`), pieza);
  }
  assert.ok(css.includes("min(var(--mc-ancho), calc(100vw - 20px))") && css.includes("min(var(--mc-alto), calc(100vh - 96px))"), "limited to the viewport");
});

test("the frame keeps the house rules: no colour outside the palette, no shadows, phones plain, high contrast without veil", () => {
  const css = leer("apps/plaza/marco-casa.css");
  assert.ok(!/box-shadow|text-shadow|drop-shadow/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")), "no shadows in the dark");
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")), "no hex colours: tokens and alphas only");
  assert.ok(/html\[data-aparato\^="movil"\] \.marco-casa > \.mc-adornos/.test(css), "phones: no ornaments");
  assert.ok(/html\.alto-contraste [^{]*::before \{ display: none; \}/.test(css), "high contrast: no veil");
  // the glass itself is tema.css's (proven AA, off at data-sin-cristal / high contrast / phone): the book joins that rule
  const tema = leer("apps/plaza/tema.css");
  assert.ok(tema.includes("#libro.marco-casa:not([hidden])"));
});

test("the book's faces are declared apart from the first-load ones (lazy: fetched only when the book's text is shown)", () => {
  for (const f of ["Alegreya-Variable", "Alegreya-Italic-Variable", "AlegreyaSC-Regular", "AlegreyaSC-Medium"]) {
    assert.ok(CSS_FUENTES_LIBRO.includes(`${f}.woff2`), f);
    assert.ok(!CSS_FUENTES.includes(f), `${f} must not be in the first-load faces`);
  }
  assert.ok(!/@font-face\s*{[^}]*Alegreya/.test(leer("apps/plaza/tema.css")), "tema.css must not declare them");
  assert.ok(leer("apps/plaza/public/fuentes/LICENSE-Alegreya.txt").includes("SIL Open Font License"));
});
