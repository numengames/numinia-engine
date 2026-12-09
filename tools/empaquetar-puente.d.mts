// Types for tools/empaquetar-puente.mjs.
export const ENTRADA: string;
export const SALIDA: string;
export function importsDe(codigo: string): string[];
export function empaquetarPuente(opciones?: { salida?: string; entrada?: string }): Promise<{ codigo: string; bytes: number; gz: number; version: string }>;
