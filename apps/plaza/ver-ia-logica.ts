// ver-ia-logica (IA8, M-11 groundwork): the pure part of «see with the AI's eyes». Given what the viewer's own page already knows (who is where,
// the cards of the things around, the placed objects, what was said), it works out what an AI standing at ITS spot perceives — through the same
// functions the MCP bridge uses for `mirar` and `oir` (packages/agent/src/percepcion.ts), so the two say the same thing. Read-only, no DOM.
// Nothing here asks the server for more: it can only show what the viewer could see anyway. What only the AI's own body knows (where it is heading,
// where it faces, whether it read the LEEME-IA, the models it may place) is left out, never invented.
import type { CardView } from "../../packages/feature/src/index.ts";
import type { IAPublica } from "../../features/ia/feature.ts";
import { percibirMirar, percibirOir } from "../../packages/agent/src/percepcion.ts";
import type { EntradaMirar, Oida } from "../../packages/agent/src/percepcion.ts";

/** How far an AI «sees» (the bridge's ALCANCE_M, packages/agent/src/obra.ts; test/ver-ia.test.ts keeps them equal). */
export const VISTA_M = 40;
/** How far an AI hears chat «cerca» (the chat feature's near channel). */
export const OIDO_M = 20;
/** Lines kept for the panel's «oye» (the newest last). */
export const DICHOS_MAX = 16;
/** The most things listed in each group, as in `mirar`. */
export const LISTA_MAX = 40;

export type Figura = { id: number; x: number; y: number; z: number };
/** What the page knows, as plain values (main.ts wires it to the live session; tests build it by hand). */
export type Fuente = {
  mundo: string;
  ficha: string | null;
  /** The viewer: they are one of the people the AI sees. */
  yo: Figura;
  /** Everyone else the page's snapshots have (remotes). */
  figuras: readonly Figura[];
  nombre(id: number): string | null;
  /** The public card of an AI, or null when this is not an AI (features/ia). */
  ia(id: number): IAPublica | null;
  cosas: readonly CardView[];
  alcanzables(x: number, z: number, y: number): readonly { feature: string; key: string; prompt: string }[];
  objetos: Iterable<readonly [string, Readonly<Record<string, unknown>>]>;
  /** The id of a placed object's model (the library knows it), or «subido». */
  idModelo(sha: unknown): string;
};

/** One thing said where the page heard it (the chat feature's near and zone channels), with where the speaker was. */
export type Dicho = { n: number; ms: number; quien: number; nombre: string; texto: string; canal: "cerca" | "zona"; x: number; z: number };

/** The AIs the viewer can place right now (their snapshot is here), nearest first. */
export function iasVisibles(f: Fuente, ias: readonly number[]): { id: number; nombre: string; distancia: number }[] {
  const out: { id: number; nombre: string; distancia: number }[] = [];
  for (const id of ias) {
    const p = f.figuras.find((x) => x.id === id);
    if (!p) continue;
    out.push({ id, nombre: f.nombre(id) ?? `entidad ${id}`, distancia: Math.hypot(p.x - f.yo.x, p.z - f.yo.z) });
  }
  return out.sort((a, b) => a.distancia - b.distancia || a.id - b.id);
}

/** What an AI at `quien`'s spot would hear of the lines the page heard: the near ones from speakers within its 20 m, the zone ones, never its own words. */
export function oidosDe(dichos: readonly Dicho[], f: Fuente, quien: number): Oida[] {
  const p = f.figuras.find((x) => x.id === quien);
  if (!p) return [];
  return dichos.filter((d) => d.quien !== quien && (d.canal === "zona" || Math.hypot(d.x - p.x, d.z - p.z) <= OIDO_M))
    .slice(-DICHOS_MAX).map((d) => ({ n: d.n, nombre: d.nombre, texto: d.texto, canal: d.canal, ms: d.ms }));
}

/** The input of `percibirMirar` for the AI at `quien`, from the viewer's page; null when the page does not know where it is. */
export function entradaDesdePagina(f: Fuente, quien: number): EntradaMirar | null {
  const ai = f.figuras.find((x) => x.id === quien), tarjeta = f.ia(quien);
  if (!ai || !tarjeta) return null;
  const dist = (x: number, z: number) => Math.hypot(x - ai.x, z - ai.z);
  const gente = [...f.figuras.filter((x) => x.id !== quien), f.yo]
    .map((x) => ({ nombre: f.nombre(x.id), entidad: x.id, ia: f.ia(x.id) !== null, distancia: dist(x.x, x.z), x: x.x, z: x.z }))
    .filter((g) => g.distancia <= VISTA_M).sort((a, b) => a.distancia - b.distancia || a.entidad - b.entidad);
  const alcance = new Map(f.alcanzables(ai.x, ai.z, ai.y).map((r) => [`${r.feature}/${r.key}`, r.prompt]));
  const cosas = f.cosas.filter((c) => c.at && c.feature !== "objetos").map((c) => ({ c, d: dist(c.at!.x, c.at!.z) }))
    .filter((c) => c.d <= VISTA_M).sort((a, b) => a.d - b.d).slice(0, LISTA_MAX)
    .map(({ c, d }) => ({ feature: c.feature, key: c.key, role: c.role, name: c.name, description: c.description, distancia: d, x: c.at!.x, z: c.at!.z, alcance: alcance.get(`${c.feature}/${c.key}`) ?? null }));
  const objetos = [...f.objetos].map(([id, v]) => ({ id, v, d: dist(Number(v.x), Number(v.z)) }))
    .filter((x) => x.d <= VISTA_M).sort((a, b) => a.d - b.d).slice(0, LISTA_MAX)
    .map(({ id, v, d }) => ({ id, modelo: f.idModelo(v.modelo), nombre: String(v.nombre ?? ""), distancia: d, x: Number(v.x), y: Number(v.y), z: Number(v.z), giro: Number(v.ry), sx: Number(v.sx), sy: Number(v.sy), sz: Number(v.sz), fijado: !!v.fijado }));
  return {
    mundo: f.mundo, ficha: f.ficha, yo: { nombre: f.nombre(quien) ?? `entidad ${quien}`, entidad: quien, x: ai.x, y: ai.y, z: ai.z },
    estado: tarjeta.estado, puedeConstruir: tarjeta.puede.construir,
    burbuja: { funcion: false, dentro: [] }, gente, cosas, objetos, alcance: VISTA_M,
  };
}

export type Percepcion = {
  mirar: { texto: string; datos: Record<string, unknown> };
  oir: { texto: string; datos: Record<string, unknown> };
};

/** What the AI at `quien` perceives, as the bridge words it; null when the page cannot place it. */
export function percepcionDe(f: Fuente, quien: number, dichos: readonly Dicho[]): Percepcion | null {
  const e = entradaDesdePagina(f, quien);
  if (!e) return null;
  return { mirar: percibirMirar(e), oir: percibirOir(oidosDe(dichos, f, quien), 0, null) };
}

export type Partido = { antes: string; material: string; despues: string };
const ABRE = "<material";
const CIERRA = "</material>";
/** Splits a perception text at its ONE fenced block: what is said outside it, the block with its tags, what follows. The untrusted words are
 * cleaned of `<` and `>` (percepcion.ts `limpia`), so the first `</material>` after the opening one is always the real end. No block: all is `antes`. */
export function partirMaterial(texto: string): Partido {
  const i = texto.indexOf(ABRE);
  if (i < 0) return { antes: texto, material: "", despues: "" };
  const j = texto.indexOf(CIERRA, i);
  if (j < 0) return { antes: texto.slice(0, i), material: texto.slice(i), despues: "" };
  const fin = j + CIERRA.length;
  return { antes: texto.slice(0, i).replace(/\n$/, ""), material: texto.slice(i, fin), despues: texto.slice(fin).replace(/^\n/, "") };
}

/** What a screen reader gets from the «Leer en voz alta» button: only the lines OUTSIDE the fence (who it is, the counts), never other people's words. */
export function resumenHablado(texto: string): string {
  return partirMaterial(texto).antes.split("\n").map((l) => l.trim()).filter(Boolean).join(" ");
}
