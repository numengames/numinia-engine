// tope-diario (IA5): the daily budget of an AI neighbour in a public world. An inhabitant whose file says
// `cerebro.topeDiario: N` may take at most N model turns per UTC day; 0 = it never calls a model. The turns are counted
// HERE, on disk, so a restart of the service does not give the day's budget back, and the count starts again at 00:00 UTC
// (the day comes from the clock handed in — the service's `ahora` — never read from anywhere else).
// When the budget is spent the inhabitant says so ONCE per day with a fixed, honest line and then stays quiet until the
// next day (mente.ts decides; this file only remembers). Nothing here talks to a model or to the world.
// File: <folder>/habitantes-turnos.json = {formato, dia (days since 1970-01-01 UTC, `today()`), habitantes: {<id>: {turnos, avisado}}}. Only the current day is
// kept; no names of people, no text of what was said. A file that cannot be read or written never stops an inhabitant:
// it falls back to memory and says so in the log (and the cap then lasts until the next restart).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { today } from "../../instance/src/identidad.ts";

export const TURNOS_FORMATO = "habitantes-turnos@1";
export const TURNOS_FICHERO = "habitantes-turnos.json";

/** What an inhabitant with a daily budget says, once, when it has spent it (Spanish and English in one line: it does not guess the language). ≤ 200 bytes. */
export const LINEA_TOPE = "He gastado mis turnos de hoy y vuelvo mañana. · I have used today's turns; back tomorrow.";
/** What it puts before its first words to each person (Spanish and English): it is an AI, always said up front. */
export const PRESENTACION = "Soy una IA · I'm an AI. ";

type Dia = { dia: number; habitantes: Record<string, { turnos: number; avisado: boolean }> };

/** Where the file lives: read and write a text, or nothing (memory only). Injected so tests need no disk. */
export type Almacen = { leer(): string | null; escribir(texto: string): void };

/** The file in a folder (created if missing, written whole to a temp file and renamed: a crash never leaves half a file). */
export function almacenEnDisco(carpeta: string): Almacen {
  const ruta = join(carpeta, TURNOS_FICHERO);
  return {
    leer() { try { return readFileSync(ruta, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; } },
    escribir(texto) { mkdirSync(carpeta, { recursive: true }); const tmp = `${ruta}.${process.pid}.tmp`; writeFileSync(tmp, texto, { mode: 0o640 }); renameSync(tmp, ruta); },
  };
}

export class TurnosDelDia {
  private estado: Dia = { dia: -1, habitantes: {} };
  private cargado = false;
  private avisadoDisco = false;
  private readonly almacen: Almacen | null; private readonly log: (l: string) => void;
  constructor(almacen: Almacen | null = null, log: (l: string) => void = () => {}) { this.almacen = almacen; this.log = log; }

  /** The state of `ahora`'s UTC day: what is on disk if it is the same day, else a fresh day. */
  private del(ahora: number): Dia {
    const dia = today(ahora);
    if (!this.cargado) {
      this.cargado = true;
      try {
        const t = this.almacen?.leer();
        const o = t ? JSON.parse(t) as { formato?: unknown; dia?: unknown; habitantes?: unknown } : null;
        if (o && o.formato === TURNOS_FORMATO && Number.isInteger(o.dia) && o.habitantes && typeof o.habitantes === "object") {
          const h: Dia["habitantes"] = {};
          for (const [id, v] of Object.entries(o.habitantes as Record<string, { turnos?: unknown; avisado?: unknown }>)) {
            if (v && Number.isInteger(v.turnos) && (v.turnos as number) >= 0) h[id] = { turnos: v.turnos as number, avisado: v.avisado === true };
          }
          this.estado = { dia: o.dia as number, habitantes: h };
        }
      } catch (e) { this.log(`turnos del día: no pude leer ${TURNOS_FICHERO} (${String((e as Error)?.message ?? e).slice(0, 80)}); cuento desde cero`); }
    }
    if (this.estado.dia !== dia) this.estado = { dia, habitantes: {} };
    return this.estado;
  }

  private guardar(): void {
    if (!this.almacen) return;
    try { this.almacen.escribir(`${JSON.stringify({ formato: TURNOS_FORMATO, dia: this.estado.dia, habitantes: this.estado.habitantes })}\n`); }
    catch (e) { if (!this.avisadoDisco) { this.avisadoDisco = true; this.log(`turnos del día: no pude escribir ${TURNOS_FICHERO} (${String((e as Error)?.message ?? e).slice(0, 80)}); el tope vale hasta el próximo reinicio`); } }
  }

  /** Model turns this inhabitant has taken today (UTC day of `ahora`). */
  usados(id: string, ahora: number): number { return this.del(ahora).habitantes[id]?.turnos ?? 0; }
  /** Has it already said its «spent» line today? */
  avisado(id: string, ahora: number): boolean { return this.del(ahora).habitantes[id]?.avisado === true; }
  /** One more model turn taken (saved at once). */
  contar(id: string, ahora: number): void {
    const d = this.del(ahora), v = d.habitantes[id] ?? (d.habitantes[id] = { turnos: 0, avisado: false });
    v.turnos++; this.guardar();
  }
  /** The «spent» line was said (saved at once). */
  marcarAvisado(id: string, ahora: number): void {
    const d = this.del(ahora), v = d.habitantes[id] ?? (d.habitantes[id] = { turnos: 0, avisado: false });
    v.avisado = true; this.guardar();
  }
}
