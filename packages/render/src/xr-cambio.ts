// Changing between the flat page, AR and VR (2026-12-01: the wrist menu is the one place to go between them). Pure logic, no
// three.js, tested in node (test/xr-cambio.test.ts). Only one immersive session may exist at a time, so changing is: end the
// current one, wait until it is over, then ask for the other — in the same press, because `requestSession` for an immersive
// mode needs a user activation (Chromium keeps a transient one for about 5 s after a press, and an XR `select` is a press; if a
// browser does not count it, or the person poked a button with a fingertip, the request is refused). When it is refused the
// change is left PENDING: the page shows a big flat button «Entrar en VR/AR» whose real click is the activation, and
// `reanudar()` takes it. Every path here is also a method (`view.xr.cambiar("vr" | "ar" | "plano")`): no gesture needed.
export type SesionXR = "vr" | "ar" | "plano";
export type ResCambio = { ok: true; a: SesionXR } | { ok: false; a: SesionXR; why: string; pendiente: boolean };

/** How long we wait for the old session to be really over before asking for the new one (ms). */
export const ESPERA_FIN_MS = 2000;

export function crearCambioXR(h: {
  /** What presents now. */
  actual(): SesionXR;
  /** End the session of `de`; resolves when it has ended. */
  salir(de: "vr" | "ar"): Promise<void>;
  /** Start `a`; true if it started (vr.ts / ar.ts `enter`). */
  entrar(a: "vr" | "ar"): Promise<boolean>;
  /** Why the last `entrar(a)` failed, in words for people. */
  fallo(a: "vr" | "ar"): string;
  /** Time source and sleep, for the tests. */
  ahora?: () => number;
  dormir?: (ms: number) => Promise<void>;
}) {
  const ahora = h.ahora ?? (() => performance.now());
  const dormir = h.dormir ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  let pendiente: "vr" | "ar" | null = null, cambiando = false, ultimo = "";
  const oyentes = new Set<(a: "vr" | "ar" | null) => void>();
  const fijar = (a: "vr" | "ar" | null): void => { if (a === pendiente) return; pendiente = a; for (const f of oyentes) try { f(a); } catch { /* a page's listener must not break the change */ } };

  async function cambiar(a: SesionXR): Promise<ResCambio> {
    if (cambiando) return { ok: false, a, why: "Ya se está cambiando de sesión.", pendiente: pendiente !== null };
    const desde = h.actual();
    if (desde === a) { fijar(null); return { ok: true, a }; }
    cambiando = true;
    try {
      if (desde !== "plano") {
        await h.salir(desde);
        const t0 = ahora();
        while (h.actual() !== "plano" && ahora() - t0 < ESPERA_FIN_MS) await dormir(30); // the end event may land a moment after the promise
      }
      if (a === "plano") { fijar(null); return { ok: true, a }; }
      const ok = await h.entrar(a);
      if (ok) { fijar(null); return { ok: true, a }; }
      ultimo = h.fallo(a);
      fijar(a); // the click of a flat button will be the activation the browser wanted
      return { ok: false, a, why: ultimo, pendiente: true };
    } finally { cambiando = false; }
  }

  return {
    cambiar,
    /** The change a browser refused and a click on the flat page can finish (null = none). */
    get pendiente(): "vr" | "ar" | null { return pendiente; },
    get cambiando(): boolean { return cambiando; },
    get ultimoFallo(): string { return ultimo; },
    /** Call from a real click: enters the pending mode. */
    reanudar(): Promise<ResCambio> { const a = pendiente; return a ? cambiar(a) : Promise.resolve({ ok: true, a: h.actual() }); },
    /** The person gave up. */
    descartar(): void { fijar(null); },
    /** The page hears when a change is left pending (or cleared). Returns how to stop listening. */
    alPendiente(fn: (a: "vr" | "ar" | null) => void): () => void { oyentes.add(fn); return () => oyentes.delete(fn); },
  };
}
export type CambioXR = ReturnType<typeof crearCambioXR>;
