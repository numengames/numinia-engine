// Guard for docs/extender/*.md: every backticked repo path a page cites must exist, and a `path:symbol` citation must
// name something that is in that file, so a page cannot point at a file or function that was renamed or never was.
// Only tokens that start with a top-level folder of the repo and end in a file extension are checked
// (`features/frases/server.ts`, `docs/EXTENDER.md`); an optional `#anchor` after the path is ignored, and a token with a
// placeholder (`<`, `{`, `*`) is a pattern, not a path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = new URL("../", import.meta.url).pathname;
const CARPETAS = ["features", "packages", "apps", "test", "docs", "tools", "activos", "aventuras", "plantillas"];
const RUTA = new RegExp(`^(?:${CARPETAS.join("|")})/[A-Za-z0-9_./-]+\\.[a-z0-9]{1,5}$`);
const PAGINAS = readdirSync(join(RAIZ, "docs/extender")).filter((f) => f.endsWith(".md")).sort();

/** Every repo path a page cites between backticks; `simbolo` is the plain identifier after a colon (`features/frases/server.ts:tomar`), or "". */
export function citas(texto: string): { ruta: string; simbolo: string }[] {
  const out: { ruta: string; simbolo: string }[] = [];
  for (const m of texto.matchAll(/`([^`\n]+)`/g)) {
    const t = m[1].trim();
    if (/[<>{}*\s]/.test(t)) continue;
    const ruta = t.replace(/[:#].*$/, "");
    if (!RUTA.test(ruta)) continue;
    const s = /^[^:#]+:([A-Za-z_$][\w$]*)$/.exec(t);
    out.push({ ruta, simbolo: s ? s[1] : "" });
  }
  return out;
}

test("the extractor takes paths, splits symbols, drops patterns", () => {
  const r = citas("`features/frases/server.ts:tomar` `docs/EXTENDER.md#x` `datos/<sha>.vrm` `features/*/client.ts` `foo.ts` `npm run gates`");
  assert.deepEqual(r, [{ ruta: "features/frases/server.ts", simbolo: "tomar" }, { ruta: "docs/EXTENDER.md", simbolo: "" }]);
});

test("docs/extender: there are pages to check", () => {
  assert.ok(PAGINAS.length > 10);
});

for (const pagina of PAGINAS) {
  const texto = readFileSync(join(RAIZ, "docs/extender", pagina), "utf8");
  test(`docs/extender/${pagina}: every backticked repo path exists`, () => {
    const falta = [...new Set(citas(texto).map((c) => c.ruta))].filter((r) => !existsSync(join(RAIZ, r)));
    assert.deepEqual(falta, [], `docs/extender/${pagina} cites paths that do not exist (rename them in the page or restore the file): ${falta.join(", ")}`);
  });
  test(`docs/extender/${pagina}: every cited symbol is in its file`, () => {
    const falta = citas(texto)
      .filter((c) => c.simbolo && existsSync(join(RAIZ, c.ruta)) && !readFileSync(join(RAIZ, c.ruta), "utf8").includes(c.simbolo))
      .map((c) => `${c.ruta}:${c.simbolo}`);
    assert.deepEqual(falta, [], `docs/extender/${pagina} cites symbols that are not in the file: ${falta.join(", ")}`);
  });
}
