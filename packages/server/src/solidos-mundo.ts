// solidos-mundo (SOL1): how many solid things a world FOLDER declares, read from its saved state (datos/<feature>.json + .jsonl) the way the
// server reads it on start (datos.ts leerFoto/repetirDiario), without starting anything. Used by `tools/aventura.ts` (the world check) so a world
// with more solids than the simulation honours (SOLIDS_MAX) is told BEFORE people walk through its walls. Never throws.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { contarSolidos, SOLIDS_MAX } from "../../sim/src/index.ts";
import { leerFoto, repetirDiario } from "./datos.ts";
import type { Plegado } from "./datos.ts";

export type SolidosDeMundo = { total: number; perdidos: number; tope: number };

/** The solids of every feature saved in `datos` (the world's datos/ folder). A missing folder or an unreadable file counts as nothing. */
export function solidosDeDatos(datos: string): SolidosDeMundo {
  let total = 0;
  if (existsSync(datos)) {
    const nombres = new Set<string>();
    for (const f of readdirSync(datos)) { const m = /^([^.]+)\.(json|jsonl)$/.exec(f); if (m) nombres.add(m[1]); }
    for (const nombre of nombres) {
      const m: Plegado = { version: 0, state: new Map(), store: new Map() };
      try { if (existsSync(join(datos, `${nombre}.json`))) leerFoto(readFileSync(join(datos, `${nombre}.json`), "utf8"), m); } catch { /* a broken snapshot: the server sets it aside too */ }
      try { if (existsSync(join(datos, `${nombre}.jsonl`))) repetirDiario(readFileSync(join(datos, `${nombre}.jsonl`), "utf8"), m); } catch { /* unreadable journal */ }
      total += contarSolidos([...m.state].map(([k, e]) => [k, e.value] as [string, Record<string, unknown>]));
    }
  }
  return { total, perdidos: Math.max(0, total - SOLIDS_MAX), tope: SOLIDS_MAX };
}
