// minimapa-vr-logica (J13b): where each marker goes on the minimap of the VR panel, as pure arithmetic (tested in node: test/mini-vr.test.ts).
// It is the computer's minimap's own arithmetic (`proyectar`, `anguloFlecha`, `anguloBorde`, `puntoNorte` of packages/client/src/mapa.ts) over
// the same markers, with the same two settings: the zoom (metres from the centre to the rim) and whether the map turns with the camera
// (`interfaz.minimapaGira`: off = north up, on = what you face stays up). You are the arrow at the centre. A kind the computer pins to the rim when it is
// out of range (destination, objectives…) is pinned here too, as an arrow that points the way; the thing chosen in the list is always drawn, ringed,
// and always on top. Nothing here decides anything about the world, and nothing is sent. Whatever does not move gives the very same numbers
// (everything is rounded to whole px and degrees), so the panel, which only repaints when what it says changes, stays still.
import { proyectar, anguloFlecha, anguloBorde, puntoNorte, type Marcador, type Tipo, type Vista } from "../../packages/client/src/mapa.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { MiniVR, PuntoMiniVR } from "../../packages/render/src/menu-mini.ts";

/** The disc's side in px on the panel (the panel's content is 1040 px wide; the card sits beside it). */
export const LADO_MINI = 420;
/** The radius the computer's minimap starts at (apps/plaza/mapa.ts RADIOS[1]) when the page does not say. */
export const RADIO_MINI_M = 30;
/** At most this many markers are drawn: the kinds that matter most, then the nearest (the chosen one is always kept). */
export const PUNTOS_MINI_MAX = 120;
const K = 2.2; // marker size factor of menu-mini.ts: the edge pinning leaves room for the marker

const grados = (rad: number): number => Math.round((rad * 180) / Math.PI);

export type EntradaMini = {
  marcadores: readonly Marcador[];
  /** The registry's kind of a marker (`mapa.tipo`). */
  tipo: (id: string) => Pick<Tipo, "color" | "forma" | "tam" | "orden" | "alBorde">;
  /** Where you are (metres) and the camera's yaw (rad, 0 = facing north). */
  yo: { x: number; z: number; yaw: number };
  /** The computer's setting: the map turns with the camera. */
  gira: boolean;
  /** Metres from the centre to the rim. */
  radioM: number;
  /** The id of the row chosen in the list, if any. */
  elegido?: string | null;
  lado?: number;
};

/** The minimap as the panel draws it. */
export function miniVR(e: EntradaMini): MiniVR {
  const lado = e.lado ?? LADO_MINI, c = lado / 2, r = c - 2;
  const radioM = e.radioM > 0 ? e.radioM : RADIO_MINI_M;
  const v: Vista = { cx: e.yo.x, cz: e.yo.z, escala: (lado / 2 - 4) / radioM, giro: e.gira ? e.yo.yaw : 0, ancho: lado, alto: lado };
  const cand: { p: PuntoMiniVR; orden: number; d2: number }[] = [];
  for (const m of e.marcadores) {
    if (m.tipo === "tu") continue; // you are the arrow at the centre
    if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
    const t = e.tipo(m.tipo), elegido = m.id === e.elegido;
    const q = proyectar(v, m.x, m.z), ex = q.px - c, ey = q.py - c, d = Math.hypot(ex, ey), rb = r - t.tam * K - (elegido ? 22 : 2), fuera = d > rb;
    let px = q.px, py = q.py, ang = 0;
    if (fuera) {
      if (!t.alBorde && !elegido) continue; // out of range and not a «go this way» kind: not drawn
      px = c + (ex / d) * rb; py = c + (ey / d) * rb; ang = grados(anguloBorde(px, py, c, c));
    }
    cand.push({ p: { id: m.id, px: Math.round(px), py: Math.round(py), color: t.color, forma: t.forma, tam: t.tam, ang, fuera, elegido }, orden: t.orden, d2: (m.x - e.yo.x) ** 2 + (m.z - e.yo.z) ** 2 });
  }
  let usados = cand;
  if (cand.length > PUNTOS_MINI_MAX) usados = [...cand].sort((a, b) => Number(b.p.elegido) - Number(a.p.elegido) || b.orden - a.orden || a.d2 - b.d2 || a.p.id.localeCompare(b.p.id)).slice(0, PUNTOS_MINI_MAX);
  // drawing order: lower kinds first, the chosen one last; ties by id so the same markers always give the same list
  usados.sort((a, b) => Number(a.p.elegido) - Number(b.p.elegido) || a.orden - b.orden || a.p.id.localeCompare(b.p.id));
  const n = puntoNorte(v.giro, c, r - 16);
  return {
    lado, gira: e.gira, radioM,
    yo: { ang: grados(anguloFlecha(v.giro, e.yo.yaw)) },
    norte: { x: Math.round(n.x), y: Math.round(n.y), grados: grados(Math.atan2(n.x - c, c - n.y)) },
    puntos: usados.map((x) => x.p),
  };
}

/** What the map says under itself, in words (the computer's text twin says the same): how it is turned and how far it reaches. */
export const pieMini = (m: Pick<MiniVR, "gira" | "radioM">): string =>
  m.gira ? tx(`Turns with you: what you face is up. ${m.radioM} m around.`, `Gira contigo: lo que miras queda arriba. ${m.radioM} m alrededor.`)
    : tx(`North up. ${m.radioM} m around.`, `Norte arriba. ${m.radioM} m alrededor.`);
