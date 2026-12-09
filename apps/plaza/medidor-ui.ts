// medidor-ui (MIS-200 t_ee19c84b): the live frame meter's face. One API (`__numinia.medidorVivo`) and one overlay, both cheap:
//  - the ring of the last frames is always filled (five numbers a frame, no allocation) so a check can read it at any time;
//  - the overlay (`?medidor`, or `encender(true)`) rewrites one <pre> once a second and asks the view for the draw-call census
//    (a scene walk, only while it is on); in a headset the VR panel gets one short line instead;
//  - switched off, nothing is drawn, walked or written to the DOM;
//  - it sits at the top-left corner, clear of the stick, the jump button and the chat at the bottom; on a narrow screen
//    (a phone) it keeps to its first line, so it never covers the controls it is measuring;
//  - while nothing moves the page draws at its rest rate on purpose (a cool phone): the line says so, so a low number
//    there is read as rest, not as a slow device.
import { crearMedidorVivo, lineaMedidor, lineaMedidorCorta, lineasCenso } from "../../packages/render/src/index.ts";
import type { MedidorVivo } from "../../packages/render/src/medidor-vivo.ts";

export const REFRESCO_MEDIDOR_MS = 1000;
/** Narrower than this (CSS px) the overlay shows only its first line: a phone in portrait. */
export const MEDIDOR_ESTRECHO_PX = 600;

/** The overlay's text: the meter line (with «at rest» when the page is drawing at its rest rate on purpose) and, on a
 * wide screen, the draw-call census under it. */
export function textoMedidor(linea: string, censo: readonly string[], o: { reposo: boolean; topeFps: number; estrecho: boolean }): string {
  const primera = o.reposo ? `en reposo (nada se mueve: tope ${Math.round(o.topeFps)} fps) · ${linea}` : linea;
  return o.estrecho ? primera : [primera, ...censo].join("\n");
}

export function montarMedidor(o: { activo: boolean; view: { censo(): unknown }; documento?: Document }) {
  const vivo: MedidorVivo = crearMedidorVivo();
  const doc = o.documento ?? (typeof document !== "undefined" ? document : undefined);
  let encendido = o.activo, pre: HTMLPreElement | null = null, ultimo = 0;
  const asegurar = (): void => {
    if (pre || !doc) return;
    pre = doc.createElement("pre");
    pre.id = "medidor";
    pre.style.cssText = "position:fixed;left:calc(8px + env(safe-area-inset-left));top:calc(8px + env(safe-area-inset-top));z-index:99;margin:0;padding:4px 6px;border-radius:6px;background:rgba(10,14,18,.6);color:#9fe8b0;font:10px/1.3 monospace;pointer-events:none;max-width:min(60vw, 560px);white-space:pre-wrap";
    doc.body.appendChild(pre);
  };
  const textoCenso = (): string[] => { const c = o.view.censo() as Parameters<typeof lineasCenso>[0] | null; return c ? lineasCenso(c) : ["censo: pidiendo…"]; };
  return {
    vivo,
    get activo(): boolean { return encendido; },
    encender(si: boolean): void { encendido = si; if (!si && pre) { pre.remove(); pre = null; } },
    /** A drawn frame (called by the page's loop). */
    cuadro: vivo.cuadro,
    /** The overlay, at most once a second; a no-op when off. `reposo`: the page is drawing at its rest rate on purpose
     * (nothing moves), `topeFps` the rate it aims at now. */
    pintar(ahora: number, estado: { reposo: boolean; topeFps: number } = { reposo: false, topeFps: 0 }): void {
      if (!encendido || ahora - ultimo < REFRESCO_MEDIDOR_MS) return;
      ultimo = ahora; asegurar();
      const estrecho = (doc?.defaultView?.innerWidth ?? Infinity) < MEDIDOR_ESTRECHO_PX;
      if (pre) pre.textContent = textoMedidor(lineaMedidor(vivo.resumen()), estrecho ? [] : textoCenso(), { ...estado, estrecho });
    },
    /** The line for the VR panel: empty while off. */
    lineaVR(): string[] { return encendido ? [lineaMedidorCorta(vivo.resumen())] : []; },
    /** For checks: the window's numbers and the census of the last asked frame. */
    resumen: () => vivo.resumen(),
    censo: () => o.view.censo(),
    reiniciar: () => vivo.reiniciar(),
  };
}
