// U1R: what the page says while its socket is lost and being made again. One notice (the world's connection notice, `#mundo-lleno`, role=alert,
// so screen readers read it at once), «Reconnecting… (attempt n of N)» while it tries, and after the last attempt a «Retry» button (a real
// <button>: reachable with the keyboard and by agents). The policy and the sockets live in packages/client/src/reconexion.ts; this only shows them.
import { tx } from "../../packages/feature/src/idioma.ts";
import { INTENTOS_MAX } from "../../packages/client/src/reconexion.ts";
import type { EstadoConexion, TransporteReconectable } from "../../packages/client/src/reconexion.ts";

export type ReconexionUI = {
  /** True while a notice of ours is on screen (the silence watcher then keeps quiet: ours is the better message). */
  activa(): boolean;
  /** What the page exposes to tests and agents: `__numinia.conexion`. */
  estado(): { estado: EstadoConexion; intento: number; maximo: number };
};

export function montarReconexion(o: { transporte: TransporteReconectable; aviso: HTMLElement; alCortar: () => void }): ReconexionUI {
  const { transporte, aviso } = o;
  let activa = false;
  const mostrar = (estado: EstadoConexion, intento: number): void => {
    if (estado === "conectada") {
      if (!activa) return;
      activa = false; aviso.hidden = true; aviso.replaceChildren(); return;
    }
    if (!activa) o.alCortar(); // the first time: stop predicting and sending until the world answers again
    activa = true;
    aviso.replaceChildren();
    if (estado === "reconectando") {
      aviso.append(tx(`Connection lost. Reconnecting… (attempt ${Math.max(1, intento)} of ${INTENTOS_MAX})`, `Se perdió la conexión. Reconectando… (intento ${Math.max(1, intento)} de ${INTENTOS_MAX})`));
    } else {
      const p = document.createElement("span"); p.textContent = tx("Could not reconnect to the world.", "No se pudo volver a conectar con el mundo."); aviso.append(p, document.createElement("br"));
      const b = document.createElement("button"); b.type = "button"; b.id = "reconectar"; b.textContent = tx("Retry", "Reintentar");
      b.addEventListener("click", () => transporte.reintentar());
      aviso.append(b);
      queueMicrotask(() => b.focus({ preventScroll: true }));
    }
    aviso.hidden = false;
  };
  transporte.alCambiar(mostrar);
  // the network came back, or the tab was shown again: do not wait out the rest of the pause
  addEventListener("online", () => transporte.adelantar());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) transporte.adelantar(); });
  return { activa: () => activa, estado: () => ({ estado: transporte.estado, intento: transporte.intento, maximo: INTENTOS_MAX }) };
}
