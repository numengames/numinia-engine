// The twin loading screen: the world's name under «Loading» and its cover behind the moon are written into index.html by the
// page server, so both are in the first paint (before any script). Escaping, safe URLs, fallbacks, and the real index.html.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Pagina, conGemela, portadaSegura } from "../packages/server/src/pagina.ts";

const H = "b".repeat(64), COVER = `/a/${H}.jpg`;
const casa = readFileSync(new URL("../apps/plaza/index.html", import.meta.url), "utf8");
const min = `<html><head><title>x</title></head><body><div id="carga"><div class="c-fondo"></div><p class="c-nombre"></p></div></body></html>`;

test("the engine's page has the twin elements and their exact style", () => {
  assert.match(casa, /<div class="c-fondo"><\/div>/);
  assert.match(casa, /<p class="c-nombre"><\/p>/);
  assert.match(casa, /#carga \.c-nombre \{ margin: 10px 0 0; font: 20px\/1\.2 Georgia, serif; letter-spacing: \.02em; color: #eef2f6;/);
  assert.match(casa, /#carga \.c-fondo \{ position: absolute; inset: 0; background-size: cover; background-position: center; filter: blur\(24px\) brightness\(\.45\); transform: scale\(1\.1\); z-index: 0; \}/);
  assert.match(casa, /#carga \.c-nombre:empty \{ display: none; \}/);
  assert.match(casa, /#carga\.eb \.c-fondo \{ display: none; \}/, "the mesh variant is not touched by the cover");
  assert.match(casa, /#carga \.c-caja \{ position: relative; z-index: 1; text-align: center; \}/, "the cover sits below the moon box");
});

test("name: written HTML-escaped into .c-nombre, in the first paint", () => {
  const r = conGemela(min, { nombre: `Plaza "de" <b>Ana</b> & co`, portada: null });
  assert.match(r, /<p class="c-nombre">Plaza &quot;de&quot; &lt;b&gt;Ana&lt;\/b&gt; &amp; co<\/p>/);
  assert.doesNotMatch(r, /<b>/);
  assert.doesNotMatch(r, /carga-gemela/, "no cover, no style");
});

test("cover: a preload plus one <style> before </head>, url quoted", () => {
  const r = conGemela(min, { nombre: null, portada: COVER });
  assert.ok(r.indexOf('id="carga-gemela"') < r.indexOf("</head>"));
  assert.match(r, new RegExp(`<link rel="preload" as="image" href="${COVER}" />`));
  assert.match(r, new RegExp(`#carga \\.c-fondo\\{background-image:url\\("${COVER}"\\)\\}`));
  assert.match(r, /<p class="c-nombre"><\/p>/, "no name: the line stays empty (hidden by CSS)");
});

test("cover: only a path of this server or an https URL with CSS-safe characters", () => {
  assert.equal(portadaSegura(COVER), COVER);
  assert.equal(portadaSegura("https://cdn.numinia.com/a/x.webp?v=2&w=1"), "https://cdn.numinia.com/a/x.webp?v=2&w=1");
  for (const malo of ["http://x.com/a.png", "//x.com/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", '/a/x.png");}body{display:none', "/a/x.png)", "/a/x y.png", "/a/x\\.png", "/a/x'.png", "/a/<x>.png", "https://x.com/a.png\n", "https://user@x.com/a.png", "", `/${"a".repeat(700)}`])
    assert.equal(portadaSegura(malo), null, malo);
  assert.equal(portadaSegura(undefined), null);
  const r = conGemela(min, { nombre: "n", portada: '/a/x.png");}</style><script>' });
  assert.doesNotMatch(r, /carga-gemela|<script>/i, "an unsafe cover leaves the plain colour");
});

test("nothing to say, or no loading screen / no </head>: the page as it is", () => {
  assert.equal(conGemela(min, { nombre: null, portada: null }), min);
  assert.equal(conGemela(min, { nombre: "  ", portada: null }), min);
  assert.equal(conGemela("<p>otra página</p>", { nombre: "N", portada: COVER }), "<p>otra página</p>");
  const sinCabeza = `<div id="carga"><p class="c-nombre"></p></div>`;
  assert.equal(conGemela(sinCabeza, { nombre: "N", portada: COVER }), `<div id="carga"><p class="c-nombre">N</p></div>`);
});

test("served: the real index.html carries the name and the cover in the bytes the server sends; a world with its own loading picture keeps it", () => {
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "gemela-"));
  writeFileSync(join(dir, "index.html"), casa);
  const pedir = (p: Pagina): { cuerpo: string; etag: string } => {
    let cuerpo = "", etag = "";
    const res = { writeHead: (_c: number, h: Record<string, string>) => { etag = h.etag; }, end: (b?: Buffer | string) => { cuerpo = b ? String(b) : ""; } };
    assert.ok(p.servir("GET", "/", { headers: { host: "127.0.0.1:1" } } as never, res as never));
    return { cuerpo, etag };
  };
  const p = new Pagina(dir, { titulo: "Mundo <1>", precomprimir: false });
  const sin = pedir(p);
  assert.match(sin.cuerpo, /<p class="c-nombre">Mundo &lt;1&gt;<\/p>/);
  assert.doesNotMatch(sin.cuerpo, /carga-gemela/);
  p.portada = () => COVER;
  const con = pedir(p);
  assert.match(con.cuerpo, new RegExp(`url\\("${COVER}"\\)`));
  assert.notEqual(con.etag, sin.etag, "a new cover changes the ETag");
  p.carga = () => ({ url: `/a/${"c".repeat(64)}.webp` });
  const propia = pedir(p);
  assert.doesNotMatch(propia.cuerpo, /carga-gemela/, "the world's own picture wins over the cover");
  assert.match(propia.cuerpo, /carga-mundo/);
  assert.match(propia.cuerpo, /<p class="c-nombre">Mundo &lt;1&gt;<\/p>/);
  // a bare page (no name, cover or picture) is not rewritten: it is streamed from disk as it is
  const bare = new Pagina(dir, { precomprimir: false });
  let enviado = "";
  const res = { writeHead: (_c: number, h: Record<string, string>) => { enviado = h["content-length"]; }, end: () => {}, on: () => res, once: () => res, emit: () => true, write: () => true };
  assert.ok(bare.servir("HEAD", "/", { headers: { host: "127.0.0.1:1" } } as never, res as never));
  assert.equal(enviado, String(Buffer.byteLength(casa)), "the file's own length");
});
