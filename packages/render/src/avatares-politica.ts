// avatares-politica (J1): the decisions behind VRM avatars, pure (no three.js, no DOM) so tests can run them.
// Who wears a VRM (the nearest, a cap per device class), which file each player gets, which clip plays for a
// speed, and the smoothed facing/speed read from position deltas. avatares.ts applies them to the scene.

/** VRM avatars drawn at once, by device class (docs/BACKLOG.md J1, mmo-browser-study/LIMITES.md §3). */
export const CUPO_VRM = { escritorio: 60, visor: 25, movil: 12 } as const;
/** Farther than this from you, an avatar's animation stands still (cold phones), like H1's things. */
export const ANIMAR_HASTA_M = 40;
/** J14 (lote13): farther than this from you (m), a player stops wearing a VRM and is the capsule again: at that distance a
 * person is a few dozen pixels tall (1.7 m at 30 m is ~40 px on a phone), the face and the gait cannot be read, and the
 * skinned mesh costs a draw call, ~2.6 k triangles and a skeleton update per person. The capsule stays the anchor for names,
 * bounces and the camera, so name tags keep reading. A PC has the room: it keeps VRMs out to the animation range. */
export const VRM_HASTA_M = { escritorio: 45, visor: 30, movil: 30 } as const;
/** A VRM already worn stays until it is this much (m) beyond `VRM_HASTA_M` (no flicker at the edge of the band). */
export const VRM_HISTERESIS_M = 4;
/** Between this distance and ANIMAR_HASTA_M an avatar's animation steps every other frame (one half of the mixer and rig
 * work; the eye does not tell a walk cycle at 15 Hz from one at 30 Hz past 15 m). Nearer: every frame. */
export const ANIMAR_MITAD_DESDE_M = 15;
/** How often an avatar `distanciaM` away steps its animation: 1 = every frame, 2 = every other frame, 0 = not at all. */
export function cadenciaAnimacion(distanciaM: number, hastaM = ANIMAR_HASTA_M, mitadM = ANIMAR_MITAD_DESDE_M): 0 | 1 | 2 {
  return distanciaM > hastaM ? 0 : distanciaM > mitadM ? 2 : 1;
}
/** A VRM file with more triangles than this is refused (the player stays a capsule). */
export const TRIANGULOS_MAX = 10_000;
/** Speed thresholds (m/s, horizontal): below QUIETO idle, above CORRER run, walk in between. */
export const QUIETO_MS = 0.3, CORRER_MS = 5;
/** Above the ground by more than this (m): in the air. */
export const EN_EL_AIRE_M = 0.15;
/** The height of the ground under (x, z) for feet at `y` (metres), as the simulation finds it (sim groundHeight): the
 * plaza (0) or the highest top of a solid box (metres, [x0 y0 z0 x1 y1 z1] each) not more than 0.4 m over the feet,
 * under any part of the body's footprint (the square of half-side `CUERPO_RADIO_M` around (x, z)), like the simulation.
 * «In the air» is measured from THIS, not from y 0: on a stair or a roof you walk, you do not fly (16-10). */
export function sueloBajo(x: number, z: number, y: number, cajas: ArrayLike<number>): number {
  let g = 0;
  const r = CUERPO_RADIO_M;
  for (let o = 0; o + 5 < cajas.length; o += 6) {
    if (x + r <= cajas[o] || x - r >= cajas[o + 3] || z + r <= cajas[o + 2] || z - r >= cajas[o + 5]) continue;
    const top = cajas[o + 4];
    if (top > g && top <= y + 0.4 + 1e-6) g = top;
  }
  return g;
}
/** The simulation's BODY_RADIUS in metres (sim/src/index.ts): the half-side of the square a body stands on. */
export const CUERPO_RADIO_M = 0.35;
/** The ground a world with relieve gives the avatars: `suelo` = what the simulation walks on under (x, z) for feet at `y` (the collision mesh and
 * the solid boxes, metres), `malla` = the collision mesh alone. */
export type SueloTerreno = { suelo: (x: number, z: number, y: number) => number; malla: (x: number, z: number, y: number) => number; /** the walkable mesh exactly under the point (no footprint), -Infinity = none */ punto?: (x: number, z: number, y: number) => number };
/** What «in the air» is measured from: with relieve, the ground the simulation finds (hills included); without, the plaza and the boxes (`sueloBajo`). */
export function sueloDeVista(cajas: () => ArrayLike<number>, terreno: () => SueloTerreno | null): (x: number, z: number, y: number) => number {
  return (x, z, y) => { const t = terreno(); return t ? t.suelo(x, z, y) : sueloBajo(x, z, y, cajas()); };
}
/** How far (m) to lift or sink a standing avatar so it is DRAWN on the drawn terrain, not on the coarser collision mesh it walks on.
 * 0 when the ground under it is not the mesh (a solid box, a roof) or there is no drawn surface there. `dibujado(x, z)` = the drawn surface's height. */
export function asentadoEn(ts: SueloTerreno, dibujado: (x: number, z: number) => number, x: number, z: number, y: number): number {
  const m = ts.malla(x, z, y);
  if (m < SIN_SUELO_M || Math.abs(ts.suelo(x, z, y) - m) > 0.02) return 0; // no floor there (a slope too steep to stand on), or the floor is a box
  const d = dibujado(x, z) - m;
  return Number.isFinite(d) && Math.abs(d) < ASENTAR_MAX_M ? d : 0;
}
const ASENTAR_MAX_M = 4, SIN_SUELO_M = -100;
/** Crossfade between clips (s). */
export const FUNDIDO_S = 0.2;
/** Crossfade from any clip into the idle when the body has stopped (s): shorter, so the legs do not keep stepping on the spot. */
export const FUNDIDO_PARADA_S = 0.12;

export type Estado = "quieto" | "andar" | "correr" | "saltar";
export type Clip = "quieto" | "andar" | "brioso" | "trotar" | "correr" | "saltar";

export function cupoVRM(c: { mobile: boolean; xr: boolean }): number {
  return c.xr ? CUPO_VRM.visor : c.mobile ? CUPO_VRM.movil : CUPO_VRM.escritorio;
}
/** How far (m) a VRM is worn, by device class (same classes as `cupoVRM`). */
export function distanciaVRM(c: { mobile: boolean; xr: boolean }): number {
  return c.xr ? VRM_HASTA_M.visor : c.mobile ? VRM_HASTA_M.movil : VRM_HASTA_M.escritorio;
}

/** Which of the `n` house avatars a player who has not chosen one wears: the house default, the first of the catalogue
 * (2026-11-11: everyone arrives as the Nomad; tools/avatares-catalogo.ts puts it first). It was one per entity id
 * (id mod n) until then; `id` stays in the signature so every caller keeps asking per player. -1 = no catalogue. */
export function elegirAvatar(_id: number, n: number): number {
  return n > 0 ? 0 : -1;
}

export function estadoPor(velocidad: number, altura: number): Estado {
  if (altura > EN_EL_AIRE_M) return "saltar";
  if (velocidad < QUIETO_MS) return "quieto";
  return velocidad > CORRER_MS ? "correr" : "andar";
}

/**
 * The clip for a state, and how fast it plays. `natural` = each clip's ground speed in hips heights per second
 * (measured by tools/vrma/convertir.mjs), `cadera` = the avatar's hips height (m). Walking picks the walk or the
 * jog cycle, whichever stride is closer to the speed (a short avatar jogs where a tall one walks); a clip that is
 * missing falls back to the nearest one there is.
 */
export function clipPara(estado: Estado, velocidad: number, cadera: number, natural: Partial<Record<Clip, number>>, hay: (c: Clip) => boolean, duracion: Partial<Record<Clip, number>> = {}): { clip: Clip; ritmo: number } | null {
  const orden: Clip[] = estado === "quieto" ? ["quieto"] : estado === "saltar" ? ["saltar", "quieto"]
    : estado === "correr" ? ["correr", "trotar", "brioso", "andar", "quieto"] : elegirPaso(velocidad / Math.max(0.1, cadera), natural);
  const clip = orden.find(hay);
  if (!clip) return null;
  const n = natural[clip] ?? 0, h = Math.max(0.1, cadera);
  let ritmo = n > 0 && clip !== "quieto" && clip !== "saltar" ? velocidad / (n * h) : 1; // the feet stay still on the ground
  // N1b (16-10: «va como corriendo despacito»): the house jog and sprint loops take 2 long steps per loop, so
  // played at the speed that keeps the feet still they bound in slow motion (≈ 90 steps a minute at 4 m/s). Meet a
  // natural step rate half way (geometric mean): `CADENCIA` steps a second for hips of 0.9 m, faster for shorter legs
  // (∝ 1/√hips, like a pendulum); the feet slide a little, the gait stops floating.
  const d = duracion[clip] ?? 0;
  if (clip === "trotar" && d > 0) ritmo = velocidad / (TROTAR_PLANTADO * h); // 4-12: the stance foot does move at this speed, so no feet slide at any pace (see TROTAR_PLANTADO)
  else if (clip === "correr" && d > 0 && ritmo > 0) {
    const porCadencia = (CADENCIA[clip] * Math.sqrt(0.9 / h)) / (2 / d);
    ritmo = Math.sqrt((velocidad / (CORRER_PLANTADO * h)) * porCadencia); // the planted pace, not the catalogue's (which includes toe-off): see CORRER_PLANTADO
  }
  if (clip !== "quieto" && clip !== "saltar") ritmo = Math.min(2, Math.max(0.5, ritmo));
  return { clip, ritmo };
}
/** The ground speed of the jog loop, in hip heights a second, measured on the foot that is planted (tools/vrma/medir-paso.mjs: 2.5–2.8 m/s over hips 0.909 m, both feet).
 * The catalogue's `pasoPorCadera` (5.18) is a different thing: the converter measures the ball of the foot close to its lowest point, which includes toe-off, and
 * reads the jog at 4.7 m/s. Played at that pace the feet slid and the body drifted in slow motion; at this one they stay on the ground. */
export const TROTAR_PLANTADO = 2.92;
/** The ground speed of the sprint loop, in hip heights a second, measured on the planted feet (tools/vrma/medir-paso.mjs: 3.52 m/s over hips 0.909 m). The
 * catalogue's `pasoPorCadera` (7.77) includes toe-off, as the jog's did; meeting the step rate half way from THAT left the stance foot sliding ~46 cm a step
 * at 6 m/s, from this one ~10 cm. */
export const CORRER_PLANTADO = 3.87;
/** The step rate a person of hips 0.9 m is met half way at (geometric mean with the planted pace), jogging and sprinting. The sprint's figure is lower than
 * the steps a second you see: it comes out at ~2.8 steps a second and a ~2.1 m stride at 6 m/s (measured on the real avatar, docs/RUNLOG.md). With 3.15 the
 * run read as «fast little legs» (3.6 steps a second, a 1.7 m stride); 3 steps a second slid the planted foot ~16 cm a stance, this one under 10 cm. */
export const CADENCIA = { trotar: 2.75, correr: 1.8 } as const;
function elegirPaso(relativa: number, natural: Partial<Record<Clip, number>>): Clip[] {
  const a = natural.andar ?? 0.8, t = natural.trotar ?? 5.2, b = natural.brioso ?? 0;
  if (b > 0) return relativa < Math.sqrt(a * b) ? ["andar", "brioso", "trotar", "quieto"] : relativa < Math.sqrt(b * t) ? ["brioso", "andar", "trotar", "quieto"] : ["trotar", "brioso", "andar", "quieto"];
  return relativa < Math.sqrt(a * t) ? ["andar", "trotar", "quieto"] : ["trotar", "andar", "quieto"];
}

/**
 * Who wears a VRM: you (when `yo` is set) and the nearest others, `cupo` in total. Whoever already has one keeps it
 * unless someone else is `margen` metres closer (no flicker when two people stand at the same distance).
 * `hastaM`: the farthest a VRM is worn at all (the capsule beyond; `distanciaVRM`).
 */
export function elegirCercanos(yo: { x: number; z: number } | null, otros: { id: number; x: number; z: number }[], cupo: number, actuales: ReadonlySet<number>, margen = 3, hastaM = Infinity): Set<number> {
  const plazas = Math.max(0, cupo - (yo ? 1 : 0));
  // `hastaM` (J14): nobody beyond it wears a VRM (a VRM already worn keeps it VRM_HISTERESIS_M longer)
  const orden = otros.map((o) => ({ id: o.id, real: yo ? Math.hypot(o.x - yo.x, o.z - yo.z) : 0, ya: actuales.has(o.id) }))
    .filter((o) => o.real <= hastaM + (o.ya ? VRM_HISTERESIS_M : 0))
    .map((o) => ({ id: o.id, d: o.real - (o.ya ? margen : 0) }))
    .sort((a, b) => a.d - b.d || a.id - b.id);
  return new Set(orden.slice(0, plazas).map((o) => o.id));
}

/** Smoothed horizontal speed and facing from position deltas (per avatar).
 * `vx`/`vz` = the last real direction of travel (unit vector, kept while standing); `objetivo` = the speed the body really has
 * now (m/s, 0 once it stood still for `PARADA_S`); `quietoS` = time since the position last changed. */
export type Marcha = { x: number; z: number; vx: number; vz: number; velocidad: number; rumbo: number; listo: boolean; objetivo: number; quietoS: number;
  /** seconds left of the hold after a reversal: the speed does not fall (see GIRO_RETIENE_S) */ giroS: number };
export const nuevaMarcha = (): Marcha => ({ x: 0, z: 0, vx: 0, vz: 0, velocidad: 0, rumbo: 0, listo: false, objetivo: 0, quietoS: 0, giroS: 0 });
/** Turning towards the direction of travel; the speed rises with SUBE_S and falls with BAJA_S (a body that stops must not keep walking). */
const SUBE_S = 0.12, BAJA_S = 0.04;
/** While a key or the stick is held the speed falls this slowly: a reversal passes through a stopped tick (the speed really dips for ~0.1 s), and a gait that
 * followed the dip dropped to the stroll and back (two clip changes). Letting go is not affected: it falls with `BAJA_S` as before. */
const BAJA_AGARRADO_S = 0.2;
/** The body faces where it goes: within TAU_GIRO of a change of direction (90 % in 2.3 × this, ~0.08 s; was 0.12 s: 0.3 s to face a turn), never faster than
 * GIRO_MAX_RAD_S (~1260°/s, so a half turn takes ~0.14 s and no frame swings it more than ~21°: quick, never a snap). */
export const TAU_GIRO = 0.035, GIRO_MAX_RAD_S = 22;
/** The position of the body changes in steps (the simulation runs at 20 Hz): a pause shorter than this is the gap between two steps, not a stop.
 * Yourself: your own body is drawn blended between two ticks, so it moves every frame until it really stops. While you hold a direction a pause can
 * still be the body turning round through zero speed (a tick or two without moving), so it waits `yoMandando` (as before); once you let go, a couple
 * of frames of stillness is a stop (`yo`: the legs no longer run on ~0.15 s after the body). Others (their positions arrive in network steps): a bit over a network update. */
export const PARADA_S = { yo: 0.04, yoMandando: 0.09, otros: 0.16 } as const;
/** A change of position below this (m) is rounding, not movement; above `SALTO_MS` (m/s) it is a teleport, not a run. */
const MOVIMIENTO_MIN_M = 1e-4, SALTO_MS = 40;
/** A direction reversal (A right after D) passes through a dip: the body stops for a tick and takes two to be back at speed (the simulation's own push). A gait that
 * followed the dip dropped to the stroll and back within 0.2 s (two clip changes); the speed is held for this long after a reversal from at least `GIRO_RETIENE_MS` (the
 * legs of a person turning round do not stop). It never holds a stop: once nothing moves any more the speed falls as usual. */
export const GIRO_RETIENE_S = 0.25, GIRO_RETIENE_MS = 1;

/**
 * Feed a new position after `dt` seconds. The speed is the distance of each step over the time since the last step (so a body
 * drawn in 20 Hz steps still reads 3 m/s at 60 fps), it falls fast once the steps stop (`esperaS`), and a turn round keeps
 * its speed (the direction is taken from the last step, not from a smoothed velocity that passes through zero). Facing turns
 * towards the direction of travel while moving.
 */
export function seguir(m: Marcha, x: number, z: number, dt: number, esperaS: number = PARADA_S.otros, agarrado = false): Marcha {
  if (!m.listo || dt <= 0 || dt > 1) { // first sample, or a long pause (tab hidden): no speed from a jump in time
    m.x = x; m.z = z; m.listo = true; if (dt > 1) { m.vx = 0; m.vz = 0; m.velocidad = 0; m.objetivo = 0; m.quietoS = 0; } return m;
  }
  const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz);
  m.x = x; m.z = z;
  m.quietoS += dt;
  if (d > MOVIMIENTO_MIN_M) {
    const v = d / Math.min(m.quietoS, 0.15); // distance of this step over the time since the last one (at most one slow network update)
    m.quietoS = 0;
    if (v > SALTO_MS) { m.objetivo = 0; m.velocidad = 0; } // a teleport: no burst of speed, no turn
    else {
      if (m.velocidad >= GIRO_RETIENE_MS && m.vx * dx + m.vz * dz < -0.5 * d) m.giroS = GIRO_RETIENE_S; // a reversal of at least 120°
      m.objetivo = v; m.vx = dx / d; m.vz = dz / d;
    }
  } else if (m.quietoS > esperaS) { m.objetivo = 0; m.giroS = 0; }
  m.giroS = Math.max(0, m.giroS - dt);
  if (m.giroS > 0 && m.objetivo > 0 && m.objetivo < m.velocidad) m.objetivo = m.velocidad; // held through the dip, not through a stop
  const tau = m.objetivo >= m.velocidad ? SUBE_S : agarrado && m.quietoS < 0.25 ? BAJA_AGARRADO_S : BAJA_S;
  m.velocidad += (m.objetivo - m.velocidad) * (1 - Math.exp(-dt / tau));
  if (m.velocidad < 0.005) m.velocidad = 0;
  if (m.objetivo > 0 && (m.vx !== 0 || m.vz !== 0)) m.rumbo = girarHacia(m.rumbo, Math.atan2(m.vx, m.vz), dt, TAU_GIRO, GIRO_MAX_RAD_S);
  return m;
}

// ---- the air: a second jump, and landing (client only; the simulation is not asked) ----
/** An ordinary jump (sim JUMP_V) peaks about 1.5 m over where it started: a body still rising above this is in a second jump. */
export const ALTURA_SALTO_M = 1.62;
/** What the page keeps of one body's flight: where it last stood (`suelo`), its smoothed vertical speed, and whether it already flipped. */
export type Vuelo = { y: number; suelo: number; vy: number; quietoS: number; listo: boolean; volteretaDesde: number | null };
export const nuevoVuelo = (): Vuelo => ({ y: 0, suelo: 0, vy: 0, quietoS: 0, listo: false, volteretaDesde: null });
/**
 * Feed the body's height (m) after `dt` seconds, `enAire` = the policy's «in the air». True on the one frame a second jump is
 * recognised: still rising (the sign of the vertical speed cannot be fooled by the 20 Hz steps) and higher over where the flight
 * began than an ordinary jump goes. A fall from a roof never counts (it does not rise); a jump from a roof does not either (it is
 * measured from the roof). Rests on the ground: the next flight starts clean.
 */
export function seguirVuelo(v: Vuelo, y: number, dt: number, enAire: boolean): boolean {
  if (!v.listo || dt <= 0 || dt > 1) { v.y = y; v.suelo = y; v.listo = true; v.vy = 0; v.quietoS = 0; v.volteretaDesde = null; return false; }
  const dy = y - v.y; v.y = y; v.quietoS += dt;
  if (!enAire) { v.suelo = y; v.vy = 0; v.quietoS = 0; v.volteretaDesde = null; return false; }
  if (Math.abs(dy) > 1e-4) {
    const vy = dy / Math.min(v.quietoS, 0.15); v.quietoS = 0;
    v.vy += (vy - v.vy) * (1 - Math.exp(-Math.min(dt, 0.1) / 0.06));
  }
  if (v.volteretaDesde === null && v.vy > 1 && y - v.suelo > ALTURA_SALTO_M) { v.volteretaDesde = 0; return true; }
  return false;
}
/** Playback rate of the flip clip so it lasts about as long as the second jump is in the air (s). */
export const ritmoVoltereta = (duracionClip: number, aireS = 1.05): number => (duracionClip > 0 ? Math.min(2.5, Math.max(1, duracionClip / aireS)) : 1);
/** The squat when a body lands without running on (s), and the speed (m/s) above which it just runs on. */
export const ATERRIZAJE_S = 0.16, ATERRIZAJE_SIN_CARRERA_MS = 2.5;
/** Crossfade into the jump pose (s): quicker than a normal change, so the take-off reads at once. */
export const FUNDIDO_SALTO_S = 0.08;

/** Turn `actual` towards `objetivo` (radians, shortest way) with time constant `tau`, by at most `maxRad` radians a second when given. */
export function girarHacia(actual: number, objetivo: number, dt: number, tau: number, maxRad = Infinity): number {
  let d = objetivo - actual;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  let paso = d * (1 - Math.exp(-dt / tau));
  const tope = maxRad * Math.max(0, dt);
  if (paso > tope) paso = tope; else if (paso < -tope) paso = -tope;
  return actual + paso;
}

/**
 * U13: whoever's voice you are hearing right now (an entry in apps/plaza/voz.ts's `voces`, i.e. someone near has
 * their mic on and is making sound) gets their "aa" mouth shape driven by the volume being decoded for THIS
 * listener (not the speaker's own level — that is what decides whether playback audio exists at all here; two
 * listeners at different distances/network conditions can hear a different level of the same speaker). Below
 * `BOCA_SILENCIO_RMS` (same idea as voz.ts's sender-side SILENCIO) the mouth stays shut: brief noise floor from
 * the decoder does not twitch it open.
 */
export const BOCA_SILENCIO_RMS = 0.012;
const BOCA_GANANCIA = 6; // how fast RMS saturates the shape fully open (1.0)

/** A decoded voice frame's RMS turned into how open the mouth shape should be (0 closed .. 1 fully open). */
export function nivelBoca(rms: number): number {
  return rms <= BOCA_SILENCIO_RMS ? 0 : Math.min(1, (rms - BOCA_SILENCIO_RMS) * BOCA_GANANCIA);
}

/**
 * The mouth's level between voice frames. A speaker's frames stop arriving the moment they go quiet (the sender
 * never transmits silence, see net/voz.ts's own SILENCIO), so a listener has no explicit "stop talking" signal —
 * the level must fade on its own instead of sticking open at the last word's volume. Call once per tick (U13's
 * 100 ms interval in voz.ts) with `rms` = the newest decoded frame since the last call, or `null` when none
 * arrived; `factor` is how much of the previous level survives one tick (lower = closes faster).
 */
export function decaerBoca(anterior: number, rms: number | null, factor = 0.55): number {
  const decaido = anterior * factor;
  return rms === null ? decaido : Math.max(decaido, nivelBoca(rms));
}

// ---- J7b: moves (the movement wheel) over the speed-driven clips ----
/** A move as the view plays it (same shape as the feature's MovimientoVista; render does not import packages/feature). */
export type Movimiento = { id: string; clips: readonly string[]; modo: "una" | "bucle" | "quedarse"; hastaS: number; viva: boolean;
  /** a posture that keeps the feet on the floor (sitting, crouching): the page lifts or lowers the body so they are (apoyoDePies) */
  apoya?: boolean;
  /** held by its owner (a seat): walking does not end it, only its owner does */
  sujeto?: boolean };
/** One avatar's move in progress. `desde` = when its first clip started (ms), null while its files are still loading. */
export type EnCurso = { mov: Movimiento; pedido: number; desde: number | null; serie: number };
/** A move whose files have not all arrived after this long is dropped (a slow network must not freeze someone later). */
export const ESPERA_CARGA_MS = 5000;
let series = 0;
export const empezarMovimiento = (mov: Movimiento, ahora: number): EnCurso => ({ mov, pedido: ahora, desde: null, serie: ++series });

/** What to play now for a move: `fin` (over: back to the speed-driven clip), `esperar` (files loading: keep what plays)
 * or a clip with `bucle` (loop it) and `tramo` (which of its clips: a new tramo restarts the action). Walking or jumping
 * (`estado` other than quieto) ends any move at once, on every screen, because every screen sees the same walk. */
export function pasoDeMovimiento(e: EnCurso, ahora: number, estado: Estado, duracion: (clip: string) => number | undefined, listo: (clip: string) => boolean):
  { fin: true } | { fin: false; esperar: true } | { fin: false; esperar: false; clip: string; bucle: boolean; tramo: number; mantener: boolean } {
  if (estado !== "quieto" && !e.mov.sujeto) return { fin: true };
  const clips = e.mov.clips;
  if (!clips.length) return { fin: true };
  if (e.desde === null) {
    if (clips.every(listo)) e.desde = ahora;
    else return ahora - e.pedido > ESPERA_CARGA_MS ? { fin: true } : { fin: false, esperar: true };
  }
  let t = (ahora - e.desde) / 1000;
  if (t > e.mov.hastaS) return { fin: true };
  for (let i = 0; i < clips.length - 1; i++) { // the lead-in clips play once each (sit down, then sit)
    const d = duracion(clips[i]) ?? 0;
    if (t < d) return { fin: false, esperar: false, clip: clips[i], bucle: false, tramo: i, mantener: false };
    t -= d;
  }
  const ultimo = clips.length - 1, d = duracion(clips[ultimo]) ?? 0;
  if (e.mov.modo === "bucle") return { fin: false, esperar: false, clip: clips[ultimo], bucle: true, tramo: ultimo, mantener: false };
  if (e.mov.modo === "quedarse") return { fin: false, esperar: false, clip: clips[ultimo], bucle: false, tramo: ultimo, mantener: true };
  return t < d ? { fin: false, esperar: false, clip: clips[ultimo], bucle: false, tramo: ultimo, mantener: false } : { fin: true };
}

/** Does a move keep the page drawing? Lively ones and the lead-ins do; a calm loop or a held pose draws at the idle rate. */
export function movimientoOcupa(e: EnCurso, ahora: number, duracion: (clip: string) => number | undefined): boolean {
  if (e.mov.viva || e.desde === null) return true;
  let entrada = 0;
  for (const c of e.mov.modo === "bucle" ? e.mov.clips.slice(0, -1) : e.mov.clips) entrada += duracion(c) ?? 0;
  return (ahora - e.desde) / 1000 < entrada + FUNDIDO_S;
}

// ---- feet on the floor during a posture (t_3f0e5846: «sentado, los pies se hunden unos 5 cm») ----
// The house clips come from one body (Quaternius): sitting drops the hips to 0.586 of their height, but an avatar with
// other leg proportions then ends with its feet 5 cm in the floor (a robot: 7 cm) or the same above it. While a calm
// posture plays, the page measures the lowest ankle over the avatar's own root and moves the root so that ankle sits
// as high as it does standing. Everything is relative to the avatar's own rest pose, so any VRM works.
/** The most the body is moved for this, either way (m): a bigger gap is a broken file, not a proportion. */
export const APOYO_MAX_M = 0.12;
/** How fast the body follows the target (1/s): the crossfade into the posture lasts 0.2 s, so the plant arrives with it. */
export const APOYO_RITMO = 12;
/** Metres to move the body (positive = up) so the lowest ankle (`pieMin`, over the avatar's root) sits where it does at rest (`pieReposo`). */
export const metaApoyo = (pieMin: number, pieReposo: number): number =>
  Number.isFinite(pieMin) && Number.isFinite(pieReposo) ? Math.max(-APOYO_MAX_M, Math.min(APOYO_MAX_M, pieReposo - pieMin)) : 0;
/** One frame of following `meta` from `actual` (exponential, frame-rate independent); lands exactly when it is within half a millimetre. */
export function suavizarApoyo(actual: number, meta: number, dt: number): number {
  const d = meta - actual;
  if (Math.abs(d) < 0.0005) return meta;
  return actual + d * (1 - Math.exp(-APOYO_RITMO * Math.max(0, dt)));
}

// Walking polish (live QA, 4-12: «va por la luna, a saltitos», «los brazos más pegados», «mueve la cabeza como un niño saltando a la
// comba», «se entierra»). The house loops are a stroll (andar, ≈ 0.7 m/s) and a long-striding jog (trotar, hips rise and fall 24 cm per step);
// the walk is 1.6 m/s and the run 6 m/s, and what lies between (a start, a stop, half a stick) is a blend of the loops (marcha-mezcla.ts). Where the jog is
// still drawn (the top of a walk, the way to a run) its bounce is tamed; the arms are held in, the head is steadied and the soles are kept out of the
// ground, and the body leans a few degrees into a start, a stop and a turn. Everything is a constant here, nothing per avatar.
/** The clips that are a gait (the polish below applies to them only; a wave, a dance or a sit is left exactly as authored). */
export const esMarcha = (clip: string | undefined): boolean => clip === "andar" || clip === "brioso" || clip === "trotar" || clip === "correr";
/** Share of the jog's vertical bounce that is kept below `REBOTE_LENTO_MS` (0 = the hips glide, 1 = as authored). The step stays planted: the bounce is
 * squeezed towards the clip's lowest hips (where the foot is on the ground), never away from it. Full bounce again from `REBOTE_RAPIDO_MS` (a run). */
export const REBOTE_LENTO = 0.3, REBOTE_LENTO_MS = 3.5, REBOTE_RAPIDO_MS = 5.5;
export function reboteDe(clip: string | undefined, velocidad: number, reducido = false): number {
  let k = 1;
  if (clip === "trotar") {
    const t = Math.min(1, Math.max(0, (velocidad - REBOTE_LENTO_MS) / (REBOTE_RAPIDO_MS - REBOTE_LENTO_MS)));
    k = REBOTE_LENTO + (1 - REBOTE_LENTO) * t;
  } else if (clip === "andar" || clip === "brioso") k = REBOTE_ANDAR;
  else if (clip === "correr") k = REBOTE_CORRER;
  else return 1;
  return reducido ? k * 0.5 : k;
}
/** The same for the walk and the sprint loops (head bounce measured in the world: the walk 8.8 cm and the sprint 16 cm, asked ≤ 6 cm both): a walk keeps
 * this share of its hips bounce, a sprint this one. */
export const REBOTE_ANDAR = 0.35, REBOTE_CORRER = 0.2;
/** How far the upper arms are pulled in towards the body while walking (rad ≈ 15°; asked 8–15°). */
export const BRAZOS_PEGADOS_RAD = 0.26;
/** Head and neck: how much of the clip's own quick turning is replaced by its slow average (0 = as authored, 1 = frozen), and that average's time constant (s). */
export const CABEZA_QUIETA = 0.65, CABEZA_TAU_S = 0.25;
/** The body leans into a start and back into a stop (pitch) and into a turn (roll): at most this many radians (≈ 5° and ≈ 5°), reached at the sim's own
 * acceleration (`INCLINAR_ACEL`, m/s²) and at a turn of `LADEAR_GIRO_MS` (rad/s × m/s), smoothed with `INCLINAR_TAU_S`. Off with reduced motion. */
export const INCLINAR_MAX_RAD = 0.09, LADEAR_MAX_RAD = 0.09, INCLINAR_ACEL = 20, LADEAR_GIRO_MS = 12, INCLINAR_TAU_S = 0.15;
const acotar1 = (x: number): number => (x < -1 ? -1 : x > 1 ? 1 : x);
/** The pitch (rad, positive = forward) the body wants while its speed changes by `acel` m/s². */
export const inclinarMeta = (acel: number, reducido = false): number => (reducido || !Number.isFinite(acel) ? 0 : acotar1(acel / INCLINAR_ACEL) * INCLINAR_MAX_RAD);
/** The roll (rad, positive = to the body's left) the body wants while it turns left at `giro` rad/s (positive = left) at `velocidad` m/s: into the turn. */
export const ladearMeta = (giro: number, velocidad: number, reducido = false): number => (reducido || !Number.isFinite(giro) ? 0 : acotar1((giro * velocidad) / LADEAR_GIRO_MS) * LADEAR_MAX_RAD);
/** How fast the polish fades in and out when the gait starts or stops (1/s): no pop at the crossfade. */
export const MARCHA_RITMO = 8;
/** The most the soles are lifted to keep them out of the ground (m), how fast the lift grows when a sole sinks and how fast it relaxes (1/s). */
export const SUELA_MAX_M = 0.12, SUELA_SUBE = 120, SUELA_BAJA = 10;
/** While a gait plays, the lift relaxes this slowly (1/s): it rides on the deepest sink of the stride instead of following each step up and down
 * (that follow was itself a bounce of the whole body, ~10 cm at a run). */
export const SUELA_BAJA_MARCHA = 0.6;
/** Metres to lift the body so the lowest sole point (`suela`, over the avatar's own root; negative = below the ground) is not under the ground. */
export function levantarSuela(actual: number, suela: number, dt: number, baja = SUELA_BAJA): number {
  const meta = Number.isFinite(suela) ? Math.min(SUELA_MAX_M, Math.max(0, -suela)) : 0;
  const d = meta - actual;
  if (Math.abs(d) < 0.0005) return meta;
  return actual + d * (1 - Math.exp(-(d > 0 ? SUELA_SUBE : baja) * Math.max(0, dt)));
}
/** One frame of an exponential approach (1/s `ritmo`), frame-rate independent. */
export const acercarA = (actual: number, meta: number, dt: number, ritmo: number): number =>
  Math.abs(meta - actual) < 0.001 ? meta : actual + (meta - actual) * (1 - Math.exp(-ritmo * Math.max(0, dt)));

/** Per-foot slope clearance (m, 1/s): the most an ankle is brought up to stay out of a slope, how far above the root the surface under a sole is
 * looked for, and how fast the lift rises when a foot sinks and relaxes when it does not (avatares-vrm.ts `ajustarPies`). */
export const PIE_MAX_M = 0.4, PIE_ALCANCE_M = 0.45, PIE_SUBE = 100000, PIE_BAJA = 25, PIE_BAJA_PIE = 500;

/** A foot that the clip has planted is brought DOWN onto a tread that lies lower than the floor the clip was authored for (the trailing foot on a
 * stair going up, the leading foot going down): at most this far (m), only the part above the walking bounce (`PIE_HUECO_M`), and only while the
 * lowest point of its sole is within `PIE_PLANTADO_M` of the root's floor (the weight fades to 0 over the next `PIE_PLANTADO_M` · 2: a foot that is
 * in the air in the clip, a run's flight or a swing, is never pulled down). */
export const PIE_BAJAR_MAX_M = 0.5, PIE_HUECO_M = 0.02, PIE_PLANTADO_M = 0.02;
/**
 * How far an ankle moves (m, + up, − down) for one foot, from what is under it: `falta` = how far the deepest sole point is under the surface at
 * that point (≤ 0 = none), `hueco` = how far the lowest sole point is over the surface under it, `relBajo` = height of the foot's lowest sole point
 * over the avatar's root floor. Under the surface: up by `falta` (at most `max`), as before. Planted and floating over a lower surface: down.
 */
export function metaPie(falta: number, hueco: number, relBajo: number, max = PIE_MAX_M): number {
  if (falta > 0) return Math.min(max, falta);
  if (!(hueco > PIE_HUECO_M)) return 0;
  const w = 1 - Math.min(1, Math.max(0, (relBajo - PIE_PLANTADO_M) / (2 * PIE_PLANTADO_M)));
  return w > 0 ? -Math.min(PIE_BAJAR_MAX_M, hueco - PIE_HUECO_M) * w : 0;
}

/** The simulation lifts a body onto a step as soon as its footprint (0.35 m round) touches it, and lets it down only when the footprint has left it: on a
 * stair the body is up to a footprint's width early (going up) or late (going down). The drawn body stands where its CENTRE stands: it is brought down by
 * the part of the simulation's height that the surface under the centre does not have, at most `CAIDA_MAX_M` (a riser the simulation can climb). */
export const CAIDA_MAX_M = 0.15, CAIDA_SUBE = 60;
export function caidaDelCuerpo(y: number, bajoElCentro: number, max = CAIDA_MAX_M): number {
  return Number.isFinite(bajoElCentro) ? Math.min(max, Math.max(0, y - bajoElCentro)) : 0;
}
/** One frame of that drop (m): it grows at once (the body stays down where the simulation lifted it) and relaxes at `CAIDA_SUBE` (1/s) (the hips rise through the step). */
export const seguirCaida = (actual: number, meta: number, dt: number): number =>
  meta >= actual ? meta : Math.abs(meta - actual) < 0.0005 ? meta : actual + (meta - actual) * (1 - Math.exp(-CAIDA_SUBE * Math.max(0, dt)));
