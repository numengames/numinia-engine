// voz-cola (V3): the engine's own speech as a queue with priorities. Pure: no DOM, no speechSynthesis, no clock of its
// own — the page hands it a `Salida` (what really speaks and ducks) and `ahora()`, tests hand it fakes.
// Priorities are the cards' `importance`: 0 ambient (never spoken), 1 normal, 2 important, 3 safety.
//  - The next thing said is the highest priority waiting; equal priorities go in arrival order.
//  - A strictly higher priority CUTS what is being said (safety always cuts; an important line that was cut comes back
//    first in its turn, a normal one is dropped: it is stale by then).
//  - Safety is never dropped. Everything else waits at most `VIDA_MS[prioridad]`, then is dropped instead of being read late.
//  - At most `COLA_MAX` lines wait; a newcomer pushes out the oldest lowest-priority one. Safety is never pushed out by a lower
//    priority; only a flood of it beyond 2 × `COLA_MAX` loses its oldest.
//  - The same text again within `REPETIDO_MS` is said once (a notice and its twin from another door).
//  - While anything is being said the rest of the audio steps back (`Salida.duck`), and returns `COLA_DUCK_MS` after the last line.
//  - `cortar()` silences everything now (the person asked, or turned the setting off).
export type Prioridad = 0 | 1 | 2 | 3;
export type Salida = {
  /** Say `texto`; call `alTerminar` once it ends (normally or not). Must not throw. */
  hablar(texto: string, alTerminar: () => void): void;
  /** Stop what is being said now (its `alTerminar` may or may not still be called: the queue ignores it). */
  parar(): void;
  /** The rest of the audio steps back (true) or returns (false). */
  duck(activo: boolean): void;
};
export type Opciones = { salida: Salida; ahora: () => number; activa?: () => boolean };

export const COLA_MAX = 5;
export const REPETIDO_MS = 3000;
export const COLA_DUCK_MS = 400;
/** How long a line may wait for its turn before it is stale (ms); safety never goes stale. */
export const VIDA_MS: Readonly<Record<Prioridad, number>> = { 0: 0, 1: 8000, 2: 20000, 3: Infinity };
/** Longest line the voice reads (characters): a runaway text must not hold the queue. */
export const TEXTO_MAX = 240;

type Linea = { texto: string; prioridad: Prioridad; llegada: number; n: number };
export type EstadoVoz = { hablando: { texto: string; prioridad: Prioridad } | null; esperan: { texto: string; prioridad: Prioridad }[]; duck: boolean };

export function crearColaVoz(o: Opciones) {
  let cola: Linea[] = [], actual: (Linea & { gen: number }) | null = null, gen = 0, n = 0, duck = false;
  const vistos = new Map<string, number>(); // text → when it was last asked
  let colaTimer: { hasta: number } | null = null; // the ducking tail: ends at `hasta` (checked by `tic`)
  const activa = () => (o.activa ? o.activa() : true);
  const ponerDuck = (v: boolean) => { if (v !== duck) { duck = v; try { o.salida.duck(v); } catch { /* the page's audio never breaks the queue */ } } };

  function siguiente(): void {
    if (actual) return;
    const ahora = o.ahora();
    cola = cola.filter((l) => ahora - l.llegada <= VIDA_MS[l.prioridad]); // stale: dropped, never read late
    if (!cola.length || !activa()) { if (!cola.length && !actual && duck && !colaTimer) colaTimer = { hasta: ahora + COLA_DUCK_MS }; return; }
    cola.sort((a, b) => b.prioridad - a.prioridad || a.n - b.n);
    const l = cola.shift()!;
    colaTimer = null;
    ponerDuck(true);
    const mio = { ...l, gen: ++gen };
    actual = mio;
    try { o.salida.hablar(l.texto, () => { if (actual === mio) { actual = null; siguiente(); } }); }
    catch { if (actual === mio) { actual = null; siguiente(); } } // a voice that fails is a line lost, not a queue stuck
  }

  return {
    /** Ask for a line to be said. Returns what happened to it. */
    decir(texto: string, prioridad: Prioridad): "dicha" | "en-cola" | "ignorada" | "repetida" {
      const t = texto.replace(/\s+/g, " ").trim().slice(0, TEXTO_MAX);
      if (!t || prioridad < 1 || !activa()) return "ignorada";
      const ahora = o.ahora();
      for (const [k, v] of vistos) if (ahora - v > REPETIDO_MS) vistos.delete(k);
      if (vistos.has(t)) return "repetida";
      vistos.set(t, ahora);
      const l: Linea = { texto: t, prioridad, llegada: ahora, n: n++ };
      if (actual && prioridad > actual.prioridad) { // a higher priority cuts what is being said
        const cortada = actual; actual = null; gen++;
        try { o.salida.parar(); } catch { /* idem */ }
        if (cortada.prioridad >= 2) cola.push({ texto: cortada.texto, prioridad: cortada.prioridad, llegada: cortada.llegada, n: cortada.n }); // comes back first of its priority (same `n`)
      }
      cola.push(l);
      if (cola.length > COLA_MAX) { // full: out goes the oldest of the lowest priority (never safety)
        const orden = cola.filter((x) => x.prioridad < 3).sort((a, b) => a.prioridad - b.prioridad || a.n - b.n);
        const fuera = orden.find((x) => x !== l) ?? orden[0];
        if (fuera) cola = cola.filter((x) => x !== fuera);
      }
      if (cola.length > 2 * COLA_MAX) { // only safety is left to drop: a flood of it keeps the newest ones
        const vieja = [...cola].sort((a, b) => a.n - b.n)[0];
        cola = cola.filter((x) => x !== vieja);
      }
      const habiaActual = !!actual;
      siguiente();
      return !habiaActual && actual && (actual as Linea).n === l.n ? "dicha" : "en-cola";
    },
    /** Silence now: what is being said and everything waiting. */
    cortar(): void {
      cola = []; const habia = !!actual; actual = null; gen++;
      if (habia) try { o.salida.parar(); } catch { /* idem */ }
      colaTimer = null; ponerDuck(false);
    },
    /** Call now and then (every 100–250 ms): ends the ducking tail and drops what went stale while waiting. */
    tic(): void {
      const ahora = o.ahora();
      if (!activa() && (actual || cola.length)) { this.cortar(); return; } // the setting was turned off while it spoke
      if (!actual) {
        if (cola.length) siguiente();
        else if (duck) { if (!colaTimer) colaTimer = { hasta: ahora + COLA_DUCK_MS }; else if (ahora >= colaTimer.hasta) { colaTimer = null; ponerDuck(false); } }
      }
    },
    estado(): EstadoVoz {
      return { hablando: actual ? { texto: actual.texto, prioridad: actual.prioridad } : null, esperan: [...cola].sort((a, b) => b.prioridad - a.prioridad || a.n - b.n).map((l) => ({ texto: l.texto, prioridad: l.prioridad })), duck };
    },
  };
}

/** The importance of a card/announcement (0–3) as a priority; anything else is «normal». */
export const prioridadDe = (importancia: number | undefined): Prioridad => (importancia === 0 || importancia === 1 || importancia === 2 || importancia === 3 ? importancia : 1);
