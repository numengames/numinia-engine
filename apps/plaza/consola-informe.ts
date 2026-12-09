// What the page's console tells the session log (T1, QA gap 4): uncaught errors and, in full mode, warnings, with a stack.
// Two modes, one code path:
//   - default (every player): the first 5 errors, 160 characters each, no stack, no warnings. The payload is
//     `{ k: "error", mensaje, donde }`, byte for byte what the page always sent.
//   - full (`?qa=consola`, see `modoCompleto`): 50 entries of each kind, 600 characters, the stack (first 8 lines, 800
//     characters) and `console.warn` as `{ k: "aviso", ... }`. Every full-mode report carries `completo: true` so the server
//     keeps it under its own budget (packages/server/src/sesiones.ts), apart from the 10 errors a normal session may write.
// Messages are untrusted text: in full mode control characters are replaced and every text is cut before it is sent; every report
// is cut to fit ONE WebSocket frame (REPORT_MAX bytes; `limits.json` report_max), the stack first, then the message.
// Pure: no DOM, no window; the page hands it the report function and the two places the texts come from (main.ts).

/** One report frame, in bytes with the type byte (packages/net/src/index.ts REPORT_MAX; kept here so this file imports nothing). */
export const REPORT_MAX_BYTES = 1000;

export type OpcionesConsola = {
  /** how many entries of each kind are sent (the counter keeps counting past it) */
  tope?: number;
  /** characters kept of the message and of the place */
  largo?: number;
  conPila?: boolean;
  conAvisos?: boolean;
  /** stack lines kept / characters kept of the stack (only with conPila) */
  lineasPila?: number;
  largoPila?: number;
  /** the page's one report path (`session.report`); returns false when it could not send */
  report: (r: Record<string, unknown>) => unknown;
};

export const POR_DEFECTO = { tope: 5, largo: 160, conPila: false, conAvisos: false, lineasPila: 8, largoPila: 800 } as const;
export const COMPLETO = { tope: 50, largo: 600, conPila: true, conAvisos: true, lineasPila: 8, largoPila: 800 } as const;

/** Full mode on when `?qa=` is a list that has «consola» («?qa=consola», «?qa=1,consola»). Anything else: default mode. */
export function modoCompleto(search: string): boolean {
  const q = new URLSearchParams(search).get("qa");
  return q !== null && q.split(",").map((x) => x.trim().toLowerCase()).includes("consola");
}

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f]/g; // all control characters but the new line (a stack needs it)
const bytes = (r: Record<string, unknown>): number => new TextEncoder().encode(JSON.stringify(r)).length + 1;
const texto = (v: unknown, n: number): string => String(v ?? "").replace(CONTROL, " ").slice(0, n);

/** Stack text → its first `lineas` lines, `largo` characters, no control characters. "" when there is none. */
export function pilaCorta(pila: unknown, lineas: number, largo: number): string {
  if (typeof pila !== "string" || !pila) return "";
  return pila.replace(CONTROL, " ").split("\n").slice(0, lineas).map((l) => l.trim()).join("\n").slice(0, largo);
}

/** Cut the longest-first texts of `r` until it fits `max` bytes: the stack, then the message, then the place. Never throws. */
export function ajustar(r: Record<string, unknown>, max = REPORT_MAX_BYTES): Record<string, unknown> {
  const out = { ...r };
  for (const campo of ["pila", "mensaje", "donde"]) {
    let sobra = bytes(out) - max;
    while (sobra > 0 && typeof out[campo] === "string" && (out[campo] as string).length > (campo === "pila" ? 0 : 20)) {
      const s = out[campo] as string;
      const nuevo = s.slice(0, Math.max(campo === "pila" ? 0 : 20, s.length - sobra));
      if (nuevo === s) break;
      if (nuevo) out[campo] = nuevo; else delete out[campo];
      sobra = bytes(out) - max;
    }
  }
  return out;
}

export function crearCapturaConsola(o: OpcionesConsola) {
  const tope = o.tope ?? POR_DEFECTO.tope, largo = o.largo ?? POR_DEFECTO.largo;
  const conPila = o.conPila ?? POR_DEFECTO.conPila, conAvisos = o.conAvisos ?? POR_DEFECTO.conAvisos;
  const lineasPila = o.lineasPila ?? POR_DEFECTO.lineasPila, largoPila = o.largoPila ?? POR_DEFECTO.largoPila;
  const completo = conPila || conAvisos; // the server keeps these under their own budget
  const n = { errores: 0, avisos: 0, enviados: 0, cortados: 0 };

  function enviar(k: "error" | "aviso", mensaje: unknown, donde: string, pila: unknown): void {
    if (!completo) { // today's behaviour, exactly
      n.errores++;
      if (n.errores <= tope) { n.enviados++; o.report({ k, mensaje: String(mensaje).slice(0, largo), donde: donde.slice(0, largo) }); }
      return;
    }
    const cuenta = k === "error" ? ++n.errores : ++n.avisos;
    if (cuenta > tope) return;
    const p = conPila ? pilaCorta(pila, lineasPila, largoPila) : "";
    const bruto = { k, mensaje: texto(mensaje, largo), donde: texto(donde, largo), ...(p ? { pila: p } : {}), completo: true };
    const r = ajustar(bruto);
    if (r.mensaje !== bruto.mensaje || r.donde !== bruto.donde || r.pila !== bruto.pila) n.cortados++;
    n.enviados++; o.report(r);
  }

  return {
    /** An uncaught error or a rejected promise. `pila` is the error's `stack` when it has one (sent only in full mode). */
    error(mensaje: unknown, donde: string, pila?: unknown): void { enviar("error", mensaje, donde, pila); },
    /** A `console.warn` (full mode only: ignored otherwise, and not counted). */
    aviso(mensaje: unknown, donde = "consola", pila?: unknown): void { if (conAvisos) enviar("aviso", mensaje, donde, pila); },
    /** What was seen and what was sent (the pulse's `errores` is `errores`). */
    resumen: () => ({ ...n, completo }),
  };
}
