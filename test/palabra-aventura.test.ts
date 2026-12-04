// The word a player sees is «adventure» / «aventura» (Pablo, 2026-12-04), never «quest» or «mission» / «misión».
// Ids, file names, keys and format names keep `mision(es)`; only the visible and spoken words changed. This test pins the
// labels of the sections and of the map layer, the spoken names and the announcements of the feature, and stops a
// «misión» / «quest» from coming back into the page's strings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { nombreDe } from "../packages/render/src/menu-secciones.ts";
import { t } from "../packages/feature/src/idioma.ts";
import "../packages/client/src/mapa-textos.ts";
import { misiones } from "../features/misiones/feature.ts";
import { sinComentarios } from "./idioma-barrido.test.ts";

const RAIZ = new URL("..", import.meta.url).pathname;
const leer = (f: string): string => readFileSync(join(RAIZ, f), "utf8");

test("the sections menu and the map layer say Adventures / Aventuras", () => {
  assert.equal(nombreDe("misiones", "en"), "Adventures");
  assert.equal(nombreDe("misiones", "es"), "Aventuras");
  assert.equal(t("mapa.capa.misiones", undefined, "en"), "Adventures");
  assert.equal(t("mapa.capa.misiones", undefined, "es"), "Aventuras");
});

test("the feature speaks and announces «aventura»: spoken names and announcements", () => {
  const habla = Object.values(misiones.intents ?? {}).map((i) => i.spoken);
  assert.ok(habla.includes("aceptar una aventura") && habla.includes("seguir una aventura"), habla.join(" | "));
  const avisos = Object.values(misiones.events ?? {}).map((e) => (typeof e.announce === "object" ? e.announce.text : "")).filter(Boolean);
  assert.ok(avisos.includes("Aventura nueva: {titulo}. {texto}") && avisos.includes("Aventura completada: {titulo}. {texto} {recompensa}"), avisos.join(" | "));
  for (const x of [...habla, ...avisos]) assert.doesNotMatch(String(x), /misión|quest/i, `${x}`);
});

// The page's code: after the comments are blanked, no string carries «misión» (with its accent: an id never has one) or «quest(s)».
const PROHIBIDA = /misión|\bquests?\b/i; // with the accent only: «mision» without it is an id
const CODIGO = ["apps/plaza", "packages/client/src"].flatMap((d) => readdirSync(join(RAIZ, d)).filter((f) => f.endsWith(".ts")).map((f) => `${d}/${f}`))
  // `aparato.ts` names a headset (the Quest browser): that one is a product, not a word of the game.
  .filter((f) => f !== "packages/client/src/aparato.ts" && f !== "apps/plaza/novedades-datos.ts"); // generated diary text, not a string of the page

test("no string of the page's code says «misión» or «quest»", () => {
  const dentro: string[] = [];
  for (const f of CODIGO) sinComentarios(leer(f)).split("\n").forEach((l, i) => { if (PROHIBIDA.test(l)) dentro.push(`${f}:${i + 1}: ${l.trim().slice(0, 120)}`); });
  assert.deepEqual(dentro, []);
});

test("the fixed texts of index.html (data-en / data-es and their aria variants) say «adventure», not «quest»", () => {
  // Drop the HTML comments by walking the text (a regex replace would leave a stray «<!--» behind a nested one).
  let html = "";
  for (let resto = leer("apps/plaza/index.html"); resto !== "";) {
    const a = resto.indexOf("<!--");
    if (a < 0) { html += resto; break; }
    html += resto.slice(0, a);
    const b = resto.indexOf("-->", a + 4);
    resto = b < 0 ? "" : resto.slice(b + 3);
  }
  const malos = [...html.matchAll(/\b(?:data-(?:en|es)[a-z-]*|aria-label)="([^"]*)"/g)].map((m) => m[1]).filter((s) => PROHIBIDA.test(s));
  assert.deepEqual(malos, []);
  assert.match(html, /data-en="Adventures \(J\)" data-es="Aventuras \(J\)"/);
});
