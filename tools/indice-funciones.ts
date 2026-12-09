// indice-funciones — writes docs/FUNCIONES.md: one line per game feature (features/<id>/feature.ts), so an AI landing in the repo
// finds every piece without grepping. Run: `npm run indice:funciones` (writes), `npm run indice:funciones -- --check` (exits 1 if stale).
// Reads the declarations themselves (the same objects `npm run describe -- --catalogo` prints), never a copy; output is sorted and has no date.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FUNCIONES } from "../features/funciones/feature.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FICHERO = "docs/FUNCIONES.md";
export const ORDEN = "npm run indice:funciones";

export type Fila = { carpeta: string; id: string; proposito: string; verbos: string[]; eventos: string[]; interruptor: string; doc: string };
type Decl = { id: string; describe: string; intents?: Record<string, { spoken: string }>; events?: Record<string, unknown> };

/** The opening of the declaration's one-line description: whole sentences until it says enough (≥ 50 chars), capped. */
export function primeraFrase(t: string, max = 160): string {
  const una = t.replace(/\s+/g, " ").trim();
  let f = "";
  for (const s of una.match(/.+?(?:\.(?=\s|$)|$)/g) ?? [una]) { f = f ? `${f} ${s.trim()}` : s.trim(); if (f.length >= 50) break; }
  return f.length <= max ? f : `${f.slice(0, max - 1).trimEnd()}…`;
}
const celda = (t: string) => t.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

/** The extender page of a piece: docs/extender/<id>.md, else the first page that names `features/<id>/` in its opening lines. */
export function docDe(raiz: string, carpeta: string): string {
  const dir = join(raiz, "docs/extender");
  if (!existsSync(dir)) return "";
  const paginas = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  if (paginas.includes(`${carpeta}.md`)) return `docs/extender/${carpeta}.md`;
  const marca = `features/${carpeta}/`;
  const p = paginas.find((f) => readFileSync(join(dir, f), "utf8").split("\n").slice(0, 12).join("\n").includes(marca));
  return p ? `docs/extender/${p}` : "";
}

/** Every features/<id>/ folder that has a feature.ts (cliente.ts, mundo.ts… are files and are skipped), one row per feature it exports. */
export async function filas(raiz = RAIZ): Promise<Fila[]> {
  const base = join(raiz, "features"), out: Fila[] = [];
  for (const carpeta of readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const fichero = join(base, carpeta, "feature.ts");
    if (!existsSync(fichero)) continue;
    const modulo = (await import(pathToFileURL(fichero).href)) as Record<string, unknown>;
    const decls = Object.values(modulo).filter((v): v is Decl => !!v && typeof v === "object" && typeof (v as Decl).id === "string" && typeof (v as Decl).describe === "string" && "issues" in v);
    for (const d of decls.sort((a, b) => a.id.localeCompare(b.id))) {
      const verbos = Object.entries(d.intents ?? {}).map(([n, i]) => `${n} («${i.spoken}»)`).sort();
      const interruptor = (FUNCIONES as readonly string[]).includes(d.id) ? "funciones.json" : d.intents && "encender" in d.intents ? "yes" : "no";
      out.push({ carpeta, id: d.id, proposito: primeraFrase(d.describe), verbos, eventos: Object.keys(d.events ?? {}).sort(), interruptor, doc: docDe(raiz, carpeta) });
    }
  }
  return out;
}

export async function generar(raiz = RAIZ): Promise<string> {
  const lineas = [
    "# Funciones de juego: una línea por pieza de `features/`",
    "",
    `Generado por \`tools/indice-funciones.ts\` — no se edita a mano: \`${ORDEN}\` lo reescribe y \`test/indice-funciones.test.ts\` falla si está viejo.`,
    "Lee las declaraciones (`features/<carpeta>/feature.ts`), las mismas que imprime `npm run describe -- --catalogo`.",
    "Interruptor: `yes` = la pieza tiene el verbo `encender` (panel Entorno); `funciones.json` = se enciende con `features/funciones`; `no` = siempre activa o sin interruptor. Receta: `docs/EXTENDER.md`.",
    "",
    "| carpeta | id | para qué | verbos (nombre hablado) | eventos | interruptor | doc |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const f of await filas(raiz)) {
    const lista = (xs: string[]) => (xs.length ? celda(xs.join(", ")) : "—");
    lineas.push(`| \`features/${f.carpeta}/\` | ${f.id} | ${celda(f.proposito)} | ${lista(f.verbos)} | ${lista(f.eventos)} | ${f.interruptor} | ${f.doc ? `\`${f.doc}\`` : "—"} |`);
  }
  return `${lineas.join("\n")}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const texto = await generar(), destino = join(RAIZ, FICHERO);
  if (process.argv.includes("--check")) {
    if (!existsSync(destino) || readFileSync(destino, "utf8") !== texto) { console.error(`${FICHERO} is stale: run \`${ORDEN}\``); process.exit(1); }
    console.log(`${FICHERO} is up to date`);
  } else { writeFileSync(destino, texto); console.log(`wrote ${FICHERO}`); }
}
