// The avatar chooser's list as pure data (avatar.ts draws it): one card per house avatar and per avatar this world brings, which
// one you wear now, and the keyboard step across a grid. No DOM here: test/avatar-tarjetas.test.ts reads it.
import { creditoDeCasa } from "./catalogo-avatares.ts";
import type { AvatarDelMundo } from "./catalogo-avatares.ts";
import { retratoDe } from "./tu-logica.ts";

/** What choosing a card sends (avatar.elegir): a house model by its index in the catalogue, or a file by its hash. */
export type Eleccion = { tipo: "casa"; modelo: number } | { tipo: "subido"; sha: string };
export type Tarjeta = {
  /** Stable key: «casa:<index>» or «subido:<sha256>»; the one `actual` returns when it is worn. */
  clave: string; seccion: "casa" | "mundo"; nombre: string; miniatura: string | null;
  /** Licence as shown («CC0», «CC BY 4.0»), the author/credit, and the deed to link (world avatars only). */
  licencia: string; credito: string; creditoUrl: string | null; elegir: Eleccion;
};
type ModeloCasa = { id?: string; nombre: string };

/** The cards: the house models first (the first `nCasa` of the catalogue; later entries are uploads pushed after them), then the world's. */
export function tarjetasDe(casas: readonly ModeloCasa[], nCasa: number, delMundo: readonly AvatarDelMundo[]): Tarjeta[] {
  const out: Tarjeta[] = [];
  for (let i = 0; i < Math.min(nCasa, casas.length); i++) {
    const m = casas[i], c = m.id ? creditoDeCasa(m.id) : null;
    out.push({ clave: `casa:${i}`, seccion: "casa", nombre: m.nombre, miniatura: retratoDe(m.id, "busto"), licencia: c?.licencia ?? "CC0", credito: c?.autor ?? "", creditoUrl: null, elegir: { tipo: "casa", modelo: i } });
  }
  for (const a of delMundo) {
    out.push({ clave: `subido:${a.sha256}`, seccion: "mundo", nombre: a.nombre, miniatura: a.miniatura, licencia: a.licencia === "CC0" ? "CC0" : "CC BY 4.0", credito: a.credito, creditoUrl: a.creditoUrl, elegir: { tipo: "subido", sha: a.sha256 } });
  }
  return out;
}

/** The key of the card you wear: your recorded choice (a house index wraps like the renderer's), or — when you chose none — the
 * per-entity default the renderer draws (`porDefecto(nCasa)`). A file that is on no card (your own upload) answers «subido:<sha>». */
export function actual(v: { tipo?: string; modelo?: number; sha?: string } | undefined, nCasa: number, porDefecto: (n: number) => number): string | null {
  if (v && v.tipo === "subido" && v.sha) return `subido:${v.sha}`;
  if (!nCasa) return null;
  if (v && v.tipo === "casa") return `casa:${(((Number(v.modelo) || 0) % nCasa) + nCasa) % nCasa}`;
  if (v) return null; // a body of the world (tipo «modelo»): no card
  return `casa:${porDefecto(nCasa)}`;
}

/** The authors of the house avatars, once each, for the section's credit line. */
export function autoresDeCasa(tarjetas: readonly Tarjeta[]): string[] {
  return [...new Set(tarjetas.filter((t) => t.seccion === "casa" && t.credito).map((t) => t.credito))];
}

/** Arrow keys over a grid of `n` cards laid out in `columnas`: the index to focus next (stays put at the edges), or null for another key. */
export function pasoEnRejilla(tecla: string, i: number, n: number, columnas: number): number | null {
  if (n <= 0) return null;
  const c = Math.max(1, columnas);
  const j = tecla === "ArrowRight" ? i + 1 : tecla === "ArrowLeft" ? i - 1 : tecla === "ArrowDown" ? i + c : tecla === "ArrowUp" ? i - c : tecla === "Home" ? 0 : tecla === "End" ? n - 1 : null;
  if (j === null) return null;
  return Math.min(n - 1, Math.max(0, j));
}
