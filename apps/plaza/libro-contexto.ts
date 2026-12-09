// What the book's sections read from the page. A section only gets `montar(cuerpo)`, so the page (main.ts) is reached the way
// the other late-bound modules reach it: `globalThis.__numinia`, read at each use (it is filled after the first frame, and in a
// test page it is simply absent: every reader here then answers «nothing yet»).
import type { Catalog, CardView, Action } from "../../packages/feature/src/index.ts";

type Vec = { x: number; z: number };
/** The part of the page session the book reads (packages/client ClientSession). */
export type SesionLibro = {
  entity: number;
  selfPosition(alpha: number): Vec | null;
  features: { cards(): CardView[]; catalog: Catalog | null; actions(): readonly Action[] };
};
/** The part of the map's object the book's «Mapa» uses (mapa-puerta.ts MapaPuerta). */
export type MapaLibro = {
  marcadores(): readonly { id: string; tipo: string; nombre: string; x: number; z: number; detalle?: string }[];
  contarTodos(): Record<string, number>;
  capas: { estado(): Readonly<Record<string, boolean>>; poner(id: string, si: boolean): void; ids(): string[] };
  puedeIr(): boolean;
  destino(): { id: string; nombre: string; x: number; z: number } | null;
  marcarDestino(id: string | { id: string; nombre: string; x: number; z: number }): boolean;
  quitarDestino(): void;
  irAndando(m: { id: string; nombre: string; x: number; z: number }): boolean;
  prestar(lienzo: HTMLElement, detalle: HTMLElement, lista?: HTMLElement): { soltar(): void; grupos(): { id: string; activa: boolean; total: number }[] };
};

const global = (): Record<string, unknown> => ((globalThis as unknown as { __numinia?: Record<string, unknown> }).__numinia ?? {});
export const sesionLibro = (): SesionLibro | null => (global().session as SesionLibro | undefined) ?? null;
/** `__numinia.funciones.actual()`: { pesca?: boolean, … } (a switch the world lacks is not a key). */
export const funcionesLibro = (): Record<string, boolean> => ((global().funciones as { actual?(): Record<string, boolean> } | undefined)?.actual?.() ?? {});
export const mapaLibro = (): MapaLibro | null => (global().mapa as MapaLibro | undefined) ?? null;
/** Where you stand now (null before the first snapshot). */
export function dondeEstoy(): Vec | null {
  const s = sesionLibro();
  if (!s || s.entity < 0) return null;
  try { return s.selfPosition(1); } catch { return null; }
}

/** The book as the page exposes it (`__numinia.libro`, main.ts): open it on a section, close it. */
type LibroPagina = { abrir?(seccion: string): void; cerrar?(): void };
const libroPagina = (): LibroPagina => (global().libro as LibroPagina | undefined) ?? {};
/** Whether the traveller's book is on screen showing this section (the DOM tells it: the book keeps its last section mounted while closed). */
export function libroEnSeccion(id: string): boolean {
  if (typeof document === "undefined") return false;
  const l = document.getElementById("libro");
  return !!l && !l.hidden && !!l.querySelector(`.lb-area.lb-seccion-${id}`);
}
/** Open the book on a section; false when this page has no book (a test page). */
export function abrirLibroEn(id: string): boolean { const l = libroPagina(); if (!l.abrir) return false; l.abrir(id); return true; }
/** Close the book (nothing to do when it is closed or absent). */
export function cerrarLibro(): void { libroPagina().cerrar?.(); }
