// impulso — client part: how the page asks for a dash and how it shows one. The page tells WHICH WAY (`impulsoDePagina.rumbo`,
// set by apps/plaza/main.ts from the stick or the camera); the server decides and answers to everyone within 40 m. The body
// is moved by the simulation; a VRM avatar plays the roll clip for the push (cuerpo.ts), a capsule gets a hop (`view.bounce`). Refusals arrive as an announced event (the aria-live region).
import { clientPart } from "../../packages/feature/src/index.ts";
import type { ClientApi } from "../../packages/feature/src/index.ts";
import { impulso } from "./feature.ts";
import { CLIP_IMPULSO, movimientoDeImpulso } from "./cuerpo.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

type Res = { ok: true } | { ok: false; why: string };
export type Rumbo = readonly [number, number];

/** One per page (tests make one per client). */
export function crearImpulsoCliente() {
  let api: ClientApi | null = null;
  const oyentes: ((quien: number, dx: number, dz: number, aire: boolean) => void)[] = [];
  const pagina = {
    /** Set by the page: the direction to dash now, in world axes (-127..127), or null when it knows none. */
    rumbo: null as null | (() => Rumbo | null),
    /** Ask for a dash that way (default: `rumbo()`). Refused, with the reason, when there is no direction or the page has not started. */
    impulsar(r: Rumbo | null = pagina.rumbo?.() ?? null): Res {
      if (!r || (r[0] === 0 && r[1] === 0)) return { ok: false, why: tx("No direction to dash: move first.", "Sin dirección para el impulso: muévete primero.") };
      const dx = Math.max(-127, Math.min(127, Math.round(r[0]))), dz = Math.max(-127, Math.min(127, Math.round(r[1])));
      return api?.send("impulso", { dx, dz }) ?? { ok: false as const, why: tx("the page has not started yet", "la página aún no ha arrancado") };
    },
    /** Someone near (or you) dashed. */
    alImpulsar(fn: (quien: number, dx: number, dz: number, aire: boolean) => void): void { oyentes.push(fn); },
  };
  const part = clientPart(impulso, (a) => {
    api = a;
    a.view.precargarMovimientos?.([CLIP_IMPULSO]); // the first dash does not wait for its file
    a.on("impulsa", (m) => {
      const quien = Number(m.quien);
      if (!a.view.movimiento?.(quien, movimientoDeImpulso())) a.view.bounce(quien, 300); // a VRM lunges; a capsule hops
      for (const fn of oyentes) { try { fn(quien, Number(m.dx), Number(m.dz), m.aire === true); } catch { /* a listener must not stop the rest */ } }
    });
    a.action({ id: "impulso", get label() { return tx("Dash", "Impulso"); }, get describe() { return tx("Dash 4.5 m the way you are heading (T)", "Lánzate 4,5 m hacia donde vas (T)"); }, run: () => pagina.impulsar() });
  });
  return { part, impulso: pagina };
}

const pagina = crearImpulsoCliente();
export const impulsoDePagina = pagina.impulso;
export default pagina.part;
