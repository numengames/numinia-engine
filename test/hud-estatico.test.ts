// Static HUD checks (pure text, no browser): two silent breakages that left the HUD wrong with every test green.
//  · a `// comment` written right after the opening backtick of a CSS template swallows the FIRST rule (the whole line is a comment in CSS),
//    which is how the avatar panel lost its `position: fixed; display: none` and drew its buttons under the page;
//  · a selector that starts with a stray token (`M #barra-arriba`) makes the browser drop the WHOLE rule it belongs to.
// The browser check that measures real overlaps is tools/hud-solapes.mjs (not in the gates: it needs a running plaza).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const carpeta = new URL("../apps/plaza/", import.meta.url);
const ficheros = (ext: string) => readdirSync(carpeta).filter((f) => f.endsWith(ext));
const leer = (f: string) => readFileSync(new URL(f, carpeta), "utf8");

test("no CSS template literal in apps/plaza starts with a `//` comment (it would swallow its first rule)", () => {
  const malos: string[] = [];
  for (const f of ficheros(".ts")) {
    const t = leer(f);
    for (const m of t.matchAll(/(?:const|let)\s+\w*(?:CSS|Css|css|ESTILO)\w*\s*=\s*`([^`]*)`/g)) if (/^\s*\/\//.test(m[1])) malos.push(f);
  }
  assert.deepEqual(malos, [], "put the note outside the template, or as /* … */ inside it");
});

test("every selector of the stylesheets in apps/plaza starts like a selector (no stray letter before it)", () => {
  const malos: string[] = [];
  for (const f of ficheros(".css")) {
    const css = leer(f).replace(/\/\*[\s\S]*?\*\//g, "");
    // the text before each `{`, after the previous `}` / `{` / `;`
    for (const m of css.matchAll(/(?:^|[};{])\s*([^{};@]+)\{/g)) {
      for (const parte of m[1].split(/,(?![^(]*\))/)) { // a comma inside :is( … ) is not a separator
        const sel = parte.trim();
        if (sel && !/^(?:[a-z][\w-]*(?:[.#:[\s>+~]|$)|[.#:[*&>+~%]|\d+%|from\b|to\b)/i.test(sel)) malos.push(`${f}: ${sel.slice(0, 50)}`);
        if (/^[A-Z]\s/.test(sel)) malos.push(`${f}: stray capital before the selector: ${sel.slice(0, 50)}`);
      }
    }
  }
  assert.deepEqual(malos, []);
});

test("the phone layout gives the dash its own touch button, clear of «Saltar» and «…», hidden with them", () => {
  const css = leer("movil.css"), ts = leer("movil.ts");
  assert.ok(css.includes("#impulso-toque"), "the dash button is styled");
  assert.ok(/width: 56px; height: 56px/.test(css.split("#impulso-toque")[1]), "a thumb target over 44 px");
  for (const estado of ["con-panel", "chat-abierto", "hablando", "pescando", "construyendo"]) {
    const linea = css.split("\n").find((l) => l.includes(`body.${estado} :is(`));
    assert.ok(linea?.includes("#impulso-toque"), `${estado} hides the dash with the other controls`);
  }
  assert.ok(ts.includes('a.id === "impulso"') && ts.includes("aria-label"), "it is the feature's own action, with its name for a screen reader");
});
