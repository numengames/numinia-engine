// The darts' start guide in AR is shown ONCE per person (01-12-2026: «sólo la primera vez y ya está»): this browser
// remembers it was finished or skipped (localStorage `numinia.dardos.guia`). Storage may be missing or locked (a sandboxed
// frame: almacen-seguro.ts): then it is simply shown again, never an error.
const CLAVE = "numinia.dardos.guia";

/** true when this browser already saw (or skipped) the darts' start guide. */
export function guiaVista(): boolean {
  try { return globalThis.localStorage?.getItem(CLAVE) === "vista"; } catch { return false; }
}

/** Remember the guide was finished or skipped. */
export function marcarGuiaVista(): void {
  try { globalThis.localStorage?.setItem(CLAVE, "vista"); } catch { /* no storage: shown again next time */ }
}

/** Show it again next time (a «see the guide again» button, a test). */
export function olvidarGuiaVista(): void {
  try { globalThis.localStorage?.removeItem(CLAVE); } catch { /* nothing to forget */ }
}
