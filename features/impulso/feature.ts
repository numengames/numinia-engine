// impulso — declaration (v1, movement feel). A short dash: the person leans into the direction they are heading and the
// body is pushed there, 4.5 m in about half a second, once a second; on the ground, and once more while in the air (landing
// gives it back). The SERVER decides (R-1): the page only says WHICH WAY (a stick direction, never a position), the server
// checks the cooldown and the one air dash, and asks the instance for an order of the simulation (`empujar`, recorded, so a
// replay gives the same fingerprint). Without a direction there is no dash. Recipe: docs/extender/impulso.md.
import { defineFeature } from "../../packages/feature/src/index.ts";

/** Metres the dash covers (the push decays by 1/8 every tick, so the distance is 8 ticks of its first one). */
export const IMPULSO_M = 4.5;
/** Seconds before the same person may dash again. */
export const ENFRIAMIENTO_S = 1;
/** The push, metres per second at its start: distance = speed × 8 / 20 ticks. */
export const IMPULSO_MS = IMPULSO_M * 20 / 8;
/** Who sees someone dash (m). */
export const VER_M = 40;

const quien = { kind: "int", min: 0, max: 65535 } as const;
const eje = { kind: "int", min: -127, max: 127 } as const;

export const impulso = defineFeature({
  id: "impulso",
  version: 1,
  level: "base",
  describe: "Un impulso corto: te lanzas 4,5 m hacia donde vas (o hacia donde miras), una vez por segundo; en el suelo, y una vez más en el aire (al aterrizar se recupera). Lo decide el servidor: la página solo dice hacia dónde.",
  intents: {
    impulso: {
      describe: "Lanzarte hacia una dirección (dx, dz = el rumbo de la palanca en el mundo, -127..127; no hace falta que sea unitario). 4,5 m en ~0,5 s. Una vez por segundo; en el aire, una vez hasta aterrizar. Sin dirección no hay impulso.",
      spoken: "dar un impulso",
      fields: { dx: eje, dz: eje },
      rate: { perSecond: 4, burst: 4 },
    },
  },
  events: {
    impulsa: { describe: "Alguien a 40 m (o tú) se ha lanzado en un impulso; quien = su entidad, dx y dz = el rumbo normalizado (-127..127), aire = si fue en el aire.", fields: { quien, dx: eje, dz: eje, aire: { kind: "bool" } }, announce: "silent" },
    rechazado: { describe: "A ti solo: no hubo impulso, y por qué (aún se recarga, ya lo usaste en el aire, sin dirección, ahora no puedes).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
