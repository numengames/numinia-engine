// Types for tools/banco-comparar.mjs (the JS stays the source of truth; this file only lets TypeScript callers check against it).
// A bench report is parsed JSON from a file, so its shape is open on purpose.
export type Informe = Record<string, any>;
export const SCHEMA: string;
export function leerInforme(texto: string): Informe | null;
export function noComparables(base: Informe | null, nuevo: Informe | null): string[];
export function comparar(base: Informe, nuevo: Informe, opciones?: { umbral?: number; sigmas?: number }): { filas: { metrica: string; nombre: string; base: number; nuevo: number; ratio: number; detectable: number; estado: string }[]; empeora: boolean };
export function legible(base: Informe, nuevo: Informe, r: ReturnType<typeof comparar>, opciones?: { umbral?: number }): string;
