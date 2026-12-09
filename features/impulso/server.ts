// impulso — server part. Checks the cooldown (ENFRIAMIENTO_S) and the one air dash, turns the direction into a push order of the
// simulation (`api.ordenar({ empujar })`: recorded with the inputs, replayable) and tells whoever is near. The instance answers
// no to a push on someone reading the world's norms; then nothing moves and the person is told.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { impulso, ENFRIAMIENTO_S, IMPULSO_MS, VER_M } from "./feature.ts";

const TICK_HZ = 20;
export const ENFRIAMIENTO_TICKS = ENFRIAMIENTO_S * TICK_HZ;
export const MOTIVOS = {
  recarga: "Aún no: el impulso se recarga.",
  aire: "Ya has usado el impulso en el aire: aterriza primero.",
  sin: "Sin dirección no hay impulso: mueve la palanca o una tecla de andar.",
  ahora: "Ahora no puedes darte un impulso.",
} as const;

export const crearImpulso = () => serverPart(impulso, (api: ServerApi) => {
  const listoEn = new Map<number, number>();   // tick from which the person may dash again
  const enElAire = new Set<number>();          // dashed in the air: spent until the feet touch the ground
  const no = (e: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: e }); };
  api.on("impulso", (e, m) => {
    const dx = Number(m.dx), dz = Number(m.dz), largo = Math.hypot(dx, dz);
    if (!(largo > 0)) { no(e, MOTIVOS.sin); return; }
    const t = api.tick();
    if (t < (listoEn.get(e) ?? 0)) { no(e, MOTIVOS.recarga); return; }
    const suelo = api.enSuelo(e);
    if (!suelo && enElAire.has(e)) { no(e, MOTIVOS.aire); return; }
    const ux = dx / largo, uz = dz / largo;
    if (!api.ordenar(e, { empujar: { vx: ux * IMPULSO_MS, vy: 0, vz: uz * IMPULSO_MS } })) { no(e, MOTIVOS.ahora); return; }
    listoEn.set(e, t + ENFRIAMIENTO_TICKS);
    if (!suelo) enElAire.add(e);
    api.emit("impulsa", { quien: e, dx: Math.round(ux * 127), dz: Math.round(uz * 127), aire: !suelo }, { near: e, radius: VER_M });
  });
  api.onTick(() => { for (const e of enElAire) if (api.enSuelo(e)) enElAire.delete(e); });
  api.onLeave((e) => { listoEn.delete(e); enElAire.delete(e); });
});

export default crearImpulso();
