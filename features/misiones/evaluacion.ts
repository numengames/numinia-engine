// misiones — the end-of-quest evaluation (P13): pure functions, whole numbers only, no clock of their own and no randomness.
// A mision@1 may carry `evaluacion` (formato.ts). When the quest is completed the server works out a `Resultado` from what it
// kept in the progress — when the quest was accepted and when each block closed (the SERVER's clock, ms, so it survives a
// reconnection and a restart) plus the counters of the quest (maquina.ts `cuenta`, any counter by name; a missing one is 0) — and
// saves it there. The rows of the card (`filas`) and the one-line summary agents and screen readers get (`resumen`) come from it.
//   puntos = base − Σ (counter × weight) − (whole minutes over the reference time × weight per minute), kept between `minimo` and `base`.
import { corta, CONTADORES_CONOCIDOS, ETIQUETA_REPASO, ETIQUETA_TIEMPO, ETIQUETA_TODAS_PRIMERA } from "./formato.ts";
import type { Evaluacion, Mision } from "./formato.ts";

/** What is saved when a quest with `evaluacion` is completed. `ms` = time from accepting to finishing (absent when the accept time
 *  was not kept: a quest taken before the world had an `evaluacion`); `fases` = ms of each block, in order (empty when not known);
 *  `cont` = the counters the card shows (name → value); `puntos` = the score. */
export type Resultado = { ms?: number; fases: number[]; cont: Record<string, number>; puntos: number; repasar?: Repaso[] };
/** P17: a topic the student missed and how many wrong answers it took (`repasar` of a `Resultado`: absent = the quest asked no questions; empty = all right first time). */
export type Repaso = { tema: string; n: number };
export const REPASO_MAX = 3; // topics kept on the card, most missed first
export const MS_MAX = 360_000_000; // 100 hours: more than that is a quest left open, not a time worth keeping
export const TOPE_CONTADOR = 9999;
/** One row of the card: `valor` = seconds (tiempo, fase) or the count; `texto` = the value as the card writes it («14 min 05 s», «2»);
 *  `resta` = the points that row took (0 for a phase). */
export type Fila = { tipo: "tiempo" | "fase" | "contador" | "repaso"; clave: string; etiqueta: string; valor: number; texto: string; resta: number };

/** The blocks of a quest: consecutive steps with the same `grupo` are one, any other step is a block of its own (the same rule as maquina.ts finBloque). */
export function bloques(m: Mision): { desde: number; hasta: number }[] {
  const out: { desde: number; hasta: number }[] = [];
  for (let i = 0; i < m.pasos.length;) {
    const g = m.pasos[i].grupo;
    let j = i + 1;
    if (g) while (j < m.pasos.length && m.pasos[j].grupo === g) j++;
    out.push({ desde: i, hasta: j });
    i = j;
  }
  return out;
}

/** The block (index in `bloques`) that closes each named phase of the card: the block holding the step `hasta`. Empty when there are no `fases` (or a step is gone). */
export function bloquesDeFases(m: Mision, ev: Evaluacion): number[] {
  const bs = bloques(m), out: number[] = [];
  for (const f of ev.fases ?? []) {
    const i = m.pasos.findIndex((p) => p.id === f.hasta), k = bs.findIndex((b) => i >= b.desde && i < b.hasta);
    if (k < 0) return [];
    out.push(k);
  }
  return out;
}

const num = (o: Readonly<Record<string, number | undefined>>, k: string): number => (Object.hasOwn(o, k) && Number.isInteger(o[k]) ? Math.min(TOPE_CONTADOR, Math.max(0, o[k]!)) : 0);
const ms = (v: number): number => Math.min(MS_MAX, Math.max(0, Math.round(v)));

/** Points taken for the time: one `resta_por_minuto` for each whole minute past `referencia_min`. */
export function restaTiempo(ev: Evaluacion, tiempoMs: number): number {
  if (!ev.tiempo) return 0;
  const sobra = tiempoMs - ev.tiempo.referencia_min * 60_000;
  return sobra > 0 ? Math.floor(sobra / 60_000) * ev.tiempo.resta_por_minuto : 0;
}

/** The result for a completed quest (`fases` = ms of each named phase when the card has them — from accepting to the close of the first, then each from the close of the one before — otherwise of each block). `t0` = when it was accepted, `tb` = when each block closed (one per block, the last one is the finish);
 *  `ahora` = the finish when `tb` is not complete (older progress). `cuenta` = the quest's counters. */
export function calcular(m: Mision, ev: Evaluacion, cuenta: Readonly<Record<string, number | undefined>>, t0: number | undefined, tb: readonly number[], ahora: number, fallos?: Readonly<Record<string, number>>): Resultado {
  const cont: Record<string, number> = {};
  for (const k of ev.muestra) if (k !== "tiempo") cont[k] = num(cuenta, k);
  let total: number | undefined, fases: number[] = [];
  if (t0 !== undefined) {
    const completo = tb.length === bloques(m).length && tb.length > 0;
    total = ms((completo ? tb[tb.length - 1] : ahora) - t0);
    if (completo && ev.fases) {
      const cierres = bloquesDeFases(m, ev).map((k) => tb[k]);
      if (cierres.length === ev.fases.length) fases = cierres.map((t, k) => ms(t - (k ? cierres[k - 1] : t0)));
    } else if (completo) fases = tb.map((t, k) => ms(t - (k ? tb[k - 1] : t0)));
  }
  let resta = total === undefined ? 0 : restaTiempo(ev, total);
  for (const [k, peso] of Object.entries(ev.resta)) resta += num(cuenta, k) * peso;
  const preguntas = num(cuenta, "preguntas") > 0 || num(cuenta, "respuestas_erroneas") > 0;
  return { ...(total !== undefined ? { ms: total } : {}), fases, cont, puntos: Math.max(ev.minimo, Math.min(ev.base, ev.base - resta)), ...(preguntas ? { repasar: temasAFallar(m, fallos ?? {}) } : {}) };
}

/** P17: the topics to review: the wrong answers of each question step grouped by its `tema` (a step without one stands for its own `texto`), most missed
 *  first, ties in the order of the quest file, at most `REPASO_MAX`. A step the quest no longer has (the file changed) is ignored. */
export function temasAFallar(m: Mision, fallos: Readonly<Record<string, number>>): Repaso[] {
  const por: Repaso[] = [];
  for (const s of m.pasos) {
    const n = Object.hasOwn(fallos, s.id) ? fallos[s.id] : 0;
    if (!(n >= 1)) continue;
    const tema = corta(s.tema ?? s.texto, 40), t = por.find((x) => x.tema === tema);
    if (t) t.n += n; else por.push({ tema, n });
  }
  return por.map((x) => ({ tema: x.tema, n: Math.min(TOPE_CONTADOR, x.n) })).sort((a, b) => b.n - a.n).slice(0, REPASO_MAX); // sort is stable: ties keep the file order
}

const dos = (n: number): string => String(n).padStart(2, "0");
/** «45 s», «14 min 05 s», «1 h 02 min». */
export function duracion(tiempoMs: number): string {
  const s = Math.floor(tiempoMs / 1000), h = Math.floor(s / 3600), min = Math.floor((s % 3600) / 60);
  if (h) return `${h} h ${dos(min)} min`;
  return min ? `${min} min ${dos(s % 60)} s` : `${s} s`;
}

/** The rows of the card, in the order the author's `muestra` says. The time row is followed by the author's named phases (`fases`) or, without them,
 *  by one row per block when there is more than one. */
export function filas(m: Mision, ev: Evaluacion, r: Resultado): Fila[] {
  const out: Fila[] = [];
  for (const k of ev.muestra) {
    if (k === "tiempo") {
      if (r.ms === undefined) continue; // the accept time was not kept: there is no time to tell
      out.push({ tipo: "tiempo", clave: "tiempo", etiqueta: Object.hasOwn(ev.etiquetas, "tiempo") ? ev.etiquetas.tiempo : ETIQUETA_TIEMPO, valor: Math.floor(r.ms / 1000), texto: duracion(r.ms), resta: restaTiempo(ev, r.ms) });
      const bs = bloques(m);
      if (ev.fases) {
        if (r.fases.length === ev.fases.length) r.fases.forEach((t, i) => out.push({ tipo: "fase", clave: `fase-${i + 1}`, etiqueta: corta(ev.fases![i].nombre, 72), valor: Math.floor(t / 1000), texto: duracion(t), resta: 0 }));
      } else if (r.fases.length > 1 && r.fases.length === bs.length) r.fases.forEach((t, i) => {
        const p = m.pasos[bs[i].desde];
        out.push({ tipo: "fase", clave: `fase-${i + 1}`, etiqueta: corta(`Fase ${i + 1}: ${p.grupo || p.texto}`, 72), valor: Math.floor(t / 1000), texto: duracion(t), resta: 0 });
      });
      continue;
    }
    const v = Object.hasOwn(r.cont, k) ? r.cont[k] : 0;
    out.push({ tipo: "contador", clave: k, etiqueta: Object.hasOwn(ev.etiquetas, k) ? ev.etiquetas[k] : Object.hasOwn(CONTADORES_CONOCIDOS, k) ? CONTADORES_CONOCIDOS[k] : k, valor: v, texto: String(v), resta: v * (Object.hasOwn(ev.resta, k) ? ev.resta[k] : 0) });
  }
  if (r.repasar) { // P17: one line for what to review (or that nothing needs it); its words are the world's language (formato.ts puts them in `etiquetas`)
    const et = (k: string, def: string) => (Object.hasOwn(ev.etiquetas, k) ? ev.etiquetas[k] : def);
    if (r.repasar.length) out.push({ tipo: "repaso", clave: "repaso", etiqueta: et("repaso-titulo", ETIQUETA_REPASO), valor: r.repasar.reduce((t, x) => t + x.n, 0), texto: r.repasar.map((x) => `${x.tema} (${x.n})`).join(", "), resta: 0 });
    else out.push({ tipo: "repaso", clave: "repaso", etiqueta: et("repaso-ninguno", ETIQUETA_TODAS_PRIMERA), valor: 0, texto: "", resta: 0 });
  }
  return out;
}

/** One line for agents and screen readers (P17: up to 320 bytes, the topics to review come last and must fit): every row but the phases («Tiempo de la aventura: 14 min 05 s; Fotos no relevantes: 2»). */
export const resumen = (rs: readonly Fila[]): string => corta(rs.filter((f) => f.tipo !== "fase").map((f) => (f.texto ? `${f.etiqueta}: ${f.texto}` : f.etiqueta)).join("; "), 320);
