// cercanos-lista (V4): the arithmetic of the «what is nearby» HTML list that screen readers and keyboards use. Pure (no DOM,
// no three.js): tested in Node. It reads the SAME markers the map draws (people this page receives, cards with a place, quest
// objectives, a world's points), so what a screen reader hears is what an agent reads from `state.card` and a sighted player
// sees on the minimap. Nothing here asks the server for anyone's position.
import { distancia, lado, AQUI_M, type Marcador, type Registro } from "./mapa.ts";
import { tx } from "./idioma.ts";

/** The list says at most this many things (V4: 30–50): a longer list is not read, it is endured. */
export const CERCANOS_MAX = 40;
/** Kinds drawn at or above this `orden` (people, agents, characters, quests, points of a world) are chosen before plain objects. */
export const ORDEN_IMPORTANTE = 70;

/** What can be done with a row, in the order its buttons appear. */
export type AccionFila = "saludar" | "destino";
export type Fila = {
  id: string;
  nombre: string;
  /** The kind's id and its spoken name («Persona», «Objeto»). */
  tipo: string;
  tipoNombre: string;
  /** Metres from you. */
  d: number;
  /** «a tu izquierda», «delante»…, or «aquí mismo» when closer than AQUI_M. */
  lado: string;
  /** The sentence a screen reader reads: «Ana (Persona), a 5 m, a tu izquierda». */
  texto: string;
  /** The entity of a person or an AI (marker id `p<entity>`); null for anything else. */
  quien: number | null;
  /** The marker's own detail (what the map shows when it is chosen: an AI's card says «Es una IA…»); empty when it has none. */
  detalle: string;
  acciones: AccionFila[];
};

/** The entity a marker stands for when it is another player (id `p<entity>`, kind persona / agente / agente-dormida). */
export function quienDeMarcador(m: { id: string; tipo: string }): number | null {
  if (m.tipo !== "persona" && m.tipo !== "agente" && m.tipo !== "agente-dormida") return null;
  const q = /^p(\d+)$/.exec(m.id);
  return q ? Number(q[1]) : null;
}

/** The rows for someone at `yo` facing `yaw` (the camera's, as the map uses it): listed kinds only, important kinds first,
 * then by distance, at most `max`; the rows themselves come back nearest first. */
export function filasCercanas(ms: readonly Marcador[], yo: { x: number; z: number }, yaw: number, reg: Pick<Registro, "tipo">, max = CERCANOS_MAX): Fila[] {
  const cand: { m: Marcador; d: number; dx: number; dz: number; imp: boolean }[] = [];
  for (const m of ms) {
    if (m.id === "tu" || m.id === "destino") continue; // you are not listed, and the destination is the real thing's twin
    const t = reg.tipo(m.tipo);
    if (!t.enLista) continue;
    const dx = m.x - yo.x, dz = m.z - yo.z;
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) continue;
    cand.push({ m, d: Math.hypot(dx, dz), dx, dz, imp: t.orden >= ORDEN_IMPORTANTE });
  }
  cand.sort((a, b) => Number(b.imp) - Number(a.imp) || a.d - b.d || a.m.id.localeCompare(b.m.id));
  const elegidos = cand.slice(0, Math.max(0, max)).sort((a, b) => a.d - b.d || a.m.id.localeCompare(b.m.id));
  return elegidos.map(({ m, d, dx, dz }) => {
    const l = d < AQUI_M ? tx("right here", "aquí mismo") : lado(dx, dz, yaw);
    const tipoNombre = reg.tipo(m.tipo).nombre;
    const quien = quienDeMarcador(m);
    return {
      id: m.id, nombre: m.nombre, tipo: m.tipo, tipoNombre, d, lado: l, quien, detalle: typeof m.detalle === "string" ? m.detalle : "",
      texto: `${m.nombre} (${tipoNombre}), ${d < AQUI_M ? l : `${distancia(d)}, ${l}`}`,
      acciones: quien !== null ? ["saludar", "destino"] : ["destino"],
    };
  });
}

/** What the list says, as one string: the same string = nothing is rewritten (phones stay cool). The destination's id is part
 * of it because the «Marcar destino» buttons say whether they are pressed. */
export function firmaFilas(f: readonly Fila[], destino: string | null = null): string {
  return `${destino ?? ""}\n${f.map((x) => `${x.id}|${x.texto}|${x.detalle}|${x.acciones.join(",")}`).join("\n")}`;
}
