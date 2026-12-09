// camara-orbita (N1): the camera's arithmetic. Pure (no DOM, no three.js): testable in Node like power.ts.
// Angles in radians. yaw 0 = looking along -z (the camera behind the avatar, at +z); + turns left (three's rotation.y,
// Euler "YXZ"). pitch + = the camera above its pivot looking down. dist 0 = first person: the camera IS the pivot.
// Play mode: the pivot is your avatar's eye. Build mode: the pivot moves freely (an offset from your avatar's eye, so
// walking carries the view along). Two poses: `meta` (where input wants the camera) and `ahora` (what is drawn, which
// chases `meta` smoothly and stops exactly on it, so a still camera costs nothing: the power policy can rest).

export type Punto = { x: number; y: number; z: number };
export type ModoCamara = "juego" | "construir" | "foto"; // N13: "foto" = the photo mode's short free camera
/** Where the camera is (`x y z`), where it looks (unit `fx fy fz`), and whether it sits inside your own body. */
export type Pose = { x: number; y: number; z: number; fx: number; fy: number; fz: number; dentro: boolean };

const G = Math.PI / 180;
export const CAMARA = {
  fovCasa: 60,                                                  // the house's vertical field of view (°); a world may say its own (entorno.json `movimiento.fov`)
  ojo: 1.6,                                                     // eye height over the feet (m): the play pivot
  juego: { cerca: 1.5, lejos: 20, inclinacion: [-80 * G, 80 * G] },   // third person; closer = first person (0)
  construir: { cerca: 0.5, lejos: 80, inclinacion: [-60 * G, 89 * G] },
  // N13: photo mode — a free camera on a short leash: its pivot stays within `alcance` m of your avatar's eye (you
  // frame the shot around where you are, you do not fly across the world), close-ups down to 0.3 m, never first person
  foto: { cerca: 0.3, lejos: 14, inclinacion: [-85 * G, 89 * G], alcance: 12 },
  inicio: { yaw: 0, pitch: 18 * G, dist: 6 },                   // lower: feet and horizon in view (was 30°); closer, the avatar reads bigger (was 10.4)
  distConstruir: 8,                                             // entering build mode closer than this → this
  suelo: 0.25,                                                  // the camera never goes under this height
  rapidez: { giro: 22, mover: 11 },                             // smoothing (1/s): angles; distance and pivot
  rueda: 0.0015,                                                // zoom per wheel pixel: one notch (100 px) ≈ ×1.16
  cursorLejos: 200,                                             // zoom to cursor: farther ground points are not used
  // N1b: the pivot follows the height of your feet (jumps, stairs, a tower floor) a little behind them, so a jump
  // does not shake the view (Nesky, «50 game camera mistakes» #44); a jump of more than `saltoAltura` m (a fall, a
  // teleport) is followed at once.
  altura: { rapidez: 9, saltoAltura: 6 },
  // N1b: the camera does not go through solid things. A sphere of `radio` m is swept from the pivot back to the
  // camera; on a hit the camera comes in at once and goes back out at `vuelta` 1/s (Hyperfy's simpleCamLerp: sphere
  // 0.2 m, snap in, ease out ×6; Unreal's spring arm: «retract … and spring back»).
  choque: { radio: 0.2, vuelta: 6 },
  // camera of the world (entorno.json `camara`, P1): the near plane (m) of the three.js camera in third person and in first person
  // (inside your own body): in first person it is under the 0.35 m radius of the body, so a wall you stand against never opens (C-3).
  planoCerca: { tercera: 0.1, primera: 0.05 },
};

/** P1: what a world says about its camera (entorno.json `camara` + `aparicion.giro`). `max` = the cap of the third-person distance in
 * metres (0 = none); `giro` = the heading faced on arrival in degrees (the `pnj@1.giro` convention: a model with `ry = giro` faces
 * (sin giro, cos giro)), or null = no heading (the view keeps looking along -z as always). */
export type CamaraMundo = { inicio: "primera" | "tercera"; max: number; giro: number | null };
/** P1: the camera sphere against the world's mesh: how far (m) it travels from the pivot `o` along the unit `d` before touching it, at
 * most `max`; `l` and `u` are two unit vectors across `d` (the sphere's edge). Numbers in, one number out, so it allocates nothing.
 * The page builds it on the simulation's mesh (`barridoMalla` in sim/bvh.ts); this file stays free of the simulation. */
export type SondaMalla = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, r: number,
  lx: number, ly: number, lz: number, ux: number, uy: number, uz: number) => number;

/** P1: the camera yaw (radians) that looks where a model with `giro` degrees (three's rotation.y, front = +z) faces. */
export const yawDeGiro = (giro: number): number => { const a = (giro + 180) * G; return Math.atan2(Math.sin(a), Math.cos(a)); };

/** N1b: how far a sphere of radius `r` travels from `o` along the unit direction `d` before it touches one of the
 * boxes (metres, [x0 y0 z0 x1 y1 z1] each), at most `max`. Each box is grown by `r` (slab test): exact on the faces,
 * slightly early on edges, which only keeps the camera a little further from a corner. A box that already holds `o`
 * is ignored (you stand against it, or inside a thing you may cross): the camera never collapses into your head. */
export function barrido(o: Punto, d: Punto, max: number, r: number, cajas: ArrayLike<number>): number {
  let mejor = max;
  for (let i = 0; i + 5 < cajas.length; i += 6) {
    const a = [cajas[i] - r, cajas[i + 1] - r, cajas[i + 2] - r], b = [cajas[i + 3] + r, cajas[i + 4] + r, cajas[i + 5] + r];
    const p = [o.x, o.y, o.z], v = [d.x, d.y, d.z];
    if (p[0] > a[0] && p[0] < b[0] && p[1] > a[1] && p[1] < b[1] && p[2] > a[2] && p[2] < b[2]) continue; // inside
    let t0 = 0, t1 = mejor, fuera = false;
    for (let k = 0; k < 3 && !fuera; k++) {
      if (Math.abs(v[k]) < 1e-9) { if (p[k] < a[k] || p[k] > b[k]) fuera = true; continue; }
      let ta = (a[k] - p[k]) / v[k], tb = (b[k] - p[k]) / v[k];
      if (ta > tb) { const t = ta; ta = tb; tb = t; }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) fuera = true;
    }
    if (!fuera && t0 < mejor) mejor = t0;
  }
  return mejor;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** N1: a movement intention in the camera's frame (x right, z back: W = z -1) turned into the world frame for a
 * camera at `yaw`. Longer than 1 (two keys) is shortened first, so the int8 axes never clip the direction. */
export function haciaMundo(x: number, z: number, yaw: number): [number, number] {
  const l = Math.hypot(x, z);
  if (l > 1) { x /= l; z /= l; }
  if (!yaw) return [x, z];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + z * s, z * c - x * s];
}

/** Unit direction of the ray through a screen point (`nx ny` in -1..1, +y up) of a camera at `yaw pitch`. */
export function rayo(nx: number, ny: number, fovDeg: number, aspect: number, yaw: number, pitch: number): Punto {
  const t = Math.tan((fovDeg * G) / 2), a = nx * t * aspect, b = ny * t;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // forward (-sy cp, -sp, -cy cp) + right (cy, 0, -sy) * a + up (-sy sp, cp, -cy sp) * b
  const x = -sy * cp + cy * a - sy * sp * b, y = -sp + cp * b, z = -cy * cp - sy * a - cy * sp * b;
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}

export function crearOrbita() {
  const meta = { yaw: CAMARA.inicio.yaw, pitch: CAMARA.inicio.pitch, dist: CAMARA.inicio.dist, ox: 0, oy: 0, oz: 0 };
  const ahora = { ...meta };
  let modo: ModoCamara = "juego";
  let distJuego = meta.dist;          // the play distance to come back to after building (or a photo)
  let terceraAntes = meta.dist;       // the third-person distance to come back to from first person (key V)
  const rango = () => CAMARA[modo];
  // N1b: the drawn height of your feet (null until `seguir` is called: then the feet's own height is used) and the
  // wanted one; the solid boxes (metres); the drawn distance limit a wall set (`lim`, Infinity = free), where the
  // last sweep hit (`tope`, Infinity = nothing) and the distance wanted on that frame (`quiere`)
  let alt: number | null = null, altMeta = 0;
  let cajas: ArrayLike<number> = [];
  let lim = Infinity, tope = Infinity, quiere = 0;
  // P1: what the world says (null = nothing: every number below is as it was) and the sphere's probe against the world's mesh
  let mundo: CamaraMundo | null = null, sonda: SondaMalla | null = null;
  /** The farthest the third-person camera may be in this world (m); Infinity without a cap. Never nearer than the near limit. */
  const lejosJuego = () => (mundo && mundo.max > 0 ? Math.max(mundo.max, CAMARA.juego.cerca) : Infinity);
  const ojoDe = (pies: Punto) => (alt ?? pies.y) + CAMARA.ojo;

  /** The drawn pivot (world) for the avatar's feet at `pies`; never under the ground. */
  function pivote(pies: Punto, p: typeof meta = ahora): Punto {
    return { x: pies.x + p.ox, y: Math.max(CAMARA.suelo, ojoDe(pies) + p.oy), z: pies.z + p.oz };
  }
  const limitarPivote = (pies: Punto) => {
    meta.oy = Math.max(meta.oy, CAMARA.suelo - ojoDe(pies));
    if (modo !== "foto") return;
    const l = Math.hypot(meta.ox, meta.oy, meta.oz), max = CAMARA.foto.alcance; // N13: the leash
    if (l > max) { const k = max / l; meta.ox *= k; meta.oy *= k; meta.oz *= k; }
  };

  const o = {
    get modo(): ModoCamara { return modo; },
    /** The poses, for checks and for the DOM side (read only). */
    meta: meta as Readonly<typeof meta>,
    ahora: ahora as Readonly<typeof ahora>,

    orbitar(dYaw: number, dPitch: number): void {
      const [a, b] = rango().inclinacion;
      meta.yaw += dYaw;
      meta.pitch = clamp(meta.pitch + dPitch, a, b);
    },

    /** Multiply the distance by `f` (< 1 closer). Play: at the near limit one more step in = first person (0), and
     * one step out of first person = the near limit. Build: never first person. Returns the ratio really applied. */
    acercar(f: number): number {
      const r = rango(), d0 = meta.dist, lejos = modo === "juego" ? Math.min(r.lejos, lejosJuego()) : r.lejos;
      let d: number;
      if (modo === "juego" && f < 1 && d0 <= r.cerca + 1e-6) d = 0;
      else if (modo === "juego" && d0 === 0) d = f > 1 ? r.cerca : 0;
      else d = clamp(d0 * f, r.cerca, lejos);
      meta.dist = d;
      if (d > 0) terceraAntes = d;
      return d0 > 0 ? d / d0 : 1;
    },

    /** Build mode: zoom keeping the world point `P` (under the cursor) still on screen — the whole camera scales
     * about `P`. Without `P` it zooms toward the pivot. At the near limit it keeps going: the pivot walks forward. */
    acercarHacia(f: number, P: Punto | null, pies: Punto): void {
      const d0 = meta.dist, s = o.acercar(f);
      if (modo === "juego") return;
      if (P && s !== 1) {
        const p = pivote(pies, meta);
        meta.ox = P.x + (p.x - P.x) * s - pies.x;
        meta.oy = P.y + (p.y - P.y) * s - ojoDe(pies);
        meta.oz = P.z + (p.z - P.z) * s - pies.z;
      } else if (f < 1 && s === 1) {
        const r = rayo(0, 0, 60, 1, meta.yaw, meta.pitch), paso = d0 * (1 - f);
        meta.ox += r.x * paso; meta.oy += r.y * paso; meta.oz += r.z * paso;
      }
      limitarPivote(pies);
    },

    /** Build mode: move the pivot along the screen (metres to the right and up of the camera). */
    panear(derecha: number, arriba: number, pies: Punto): void {
      if (modo === "juego") return;
      const cy = Math.cos(meta.yaw), sy = Math.sin(meta.yaw), cp = Math.cos(meta.pitch), sp = Math.sin(meta.pitch);
      meta.ox += cy * derecha - sy * sp * arriba;
      meta.oy += cp * arriba;
      meta.oz += -sy * derecha - cy * sp * arriba;
      limitarPivote(pies);
    },

    /** N13 photo mode: walk the pivot (metres) to the camera's right, forward along the ground and straight up. */
    desplazar(derecha: number, adelante: number, arriba: number, pies: Punto): void {
      if (modo !== "foto") return;
      const cy = Math.cos(meta.yaw), sy = Math.sin(meta.yaw);
      meta.ox += cy * derecha - sy * adelante;
      meta.oy += arriba;
      meta.oz += -sy * derecha - cy * adelante;
      limitarPivote(pies);
    },

    /** Build mode: look at a sphere (centre, radius) from the current direction. false in play mode. */
    encuadrar(c: Punto, radio: number, pies: Punto, fovDeg: number): boolean {
      if (modo !== "construir") return false;
      const r = rango();
      meta.ox = c.x - pies.x; meta.oy = c.y - ojoDe(pies); meta.oz = c.z - pies.z;
      meta.dist = clamp((Math.max(0.2, radio) / Math.sin((fovDeg * G) / 2)) * 1.2, r.cerca, r.lejos);
      limitarPivote(pies);
      return true;
    },

    cambiarModo(m: ModoCamara): void {
      if (m === modo) return;
      if (modo === "juego") distJuego = meta.dist;
      if (m === "construir") {
        modo = m;
        meta.dist = clamp(Math.max(meta.dist, CAMARA.distConstruir), CAMARA.construir.cerca, CAMARA.construir.lejos);
      } else if (m === "foto") { // N13: from where you look now (first person comes out to the near limit)
        modo = m;
        meta.dist = clamp(meta.dist, CAMARA.foto.cerca, CAMARA.foto.lejos);
      } else {
        modo = m;
        meta.dist = Math.min(distJuego, lejosJuego());
        meta.ox = meta.oy = meta.oz = 0; // back to following the avatar, smoothly
      }
      const [a, b] = rango().inclinacion;
      meta.pitch = clamp(meta.pitch, a, b);
    },

    /** Behind the avatar (yaw 0 until avatars face somewhere), at the starting height and distance. */
    reiniciar(yaw = 0): void {
      meta.yaw = ahora.yaw + Math.atan2(Math.sin(yaw - ahora.yaw), Math.cos(yaw - ahora.yaw)); // the short way round
      meta.pitch = mundo?.inicio === "primera" && modo === "juego" ? 0 : CAMARA.inicio.pitch; // P1: first person looks level
      if (modo === "juego") meta.dist = mundo?.inicio === "primera" ? 0 : Math.min(CAMARA.inicio.dist, lejosJuego());
      else { meta.dist = Math.max(CAMARA.inicio.dist, CAMARA.distConstruir); meta.ox = meta.oy = meta.oz = 0; }
    },

    /** Play mode: first person ↔ the last third-person distance. */
    alternarVista(): void {
      if (modo !== "juego") return;
      if (meta.dist > 0) { terceraAntes = meta.dist; meta.dist = 0; } else meta.dist = Math.min(Math.max(terceraAntes, CAMARA.juego.cerca), lejosJuego());
    },

    /** P1: the world's camera (null = none). Applies the cap of the third-person distance at once; the starting view and the heading
     * wait for `llegar`. */
    mundo(c: CamaraMundo | null): void {
      mundo = c;
      const cap = lejosJuego();
      if (modo === "juego" && meta.dist > cap) meta.dist = cap;
      if (distJuego > cap) distJuego = cap;
      if (terceraAntes > cap) terceraAntes = cap;
    },

    /** P1: a person arrives (the page got the server's welcome): the view they start with and the heading they face. In first person
     * the view is level; the drawn pose jumps to it (nobody sees the camera turn on arrival). Does nothing without `mundo`, or when the
     * world says «tercera» and no heading: that world looks as it always did. */
    llegar(): void {
      if (!mundo || modo !== "juego") return;
      const primera = mundo.inicio === "primera", gira = mundo.giro !== null;
      if (!primera && !gira) return;
      if (primera) { meta.dist = distJuego = 0; meta.pitch = 0; }
      if (mundo.giro !== null) meta.yaw = yawDeGiro(mundo.giro);
      ahora.yaw = meta.yaw; ahora.pitch = meta.pitch; ahora.dist = meta.dist;
    },

    /** P1: the sphere's probe against the world's mesh (null = boxes only, as before). */
    malla(f: SondaMalla | null): void { sonda = f; },

    /** True when the drawn pose has reached the wanted one (nothing to animate). */
    quieta(): boolean {
      return ahora.yaw === meta.yaw && ahora.pitch === meta.pitch && ahora.dist === meta.dist && ahora.ox === meta.ox && ahora.oy === meta.oy && ahora.oz === meta.oz &&
        (alt === null || alt === altMeta) && (lim === Infinity || lim === tope);
    },

    /** N1b: the height of your feet this frame (metres). The pivot follows it smoothly; a jump of more than
     * `CAMARA.altura.saltoAltura` (a fall, a teleport, the first frame) is taken at once. */
    seguir(y: number): void {
      if (!Number.isFinite(y)) return;
      altMeta = y;
      if (alt === null || Math.abs(y - alt) > CAMARA.altura.saltoAltura) alt = y;
    },

    /** N1b: the solid boxes the play camera must not go through (metres, [x0 y0 z0 x1 y1 z1] each). */
    paredes(b: ArrayLike<number>): void { cajas = b; },

    /** Move the drawn pose toward the wanted one; snaps when close. Returns true while it still moves. */
    paso(dt: number): boolean {
      const kg = 1 - Math.exp(-dt * CAMARA.rapidez.giro), km = 1 - Math.exp(-dt * CAMARA.rapidez.mover);
      const ir = (k: "yaw" | "pitch" | "dist" | "ox" | "oy" | "oz", f: number, eps: number) => {
        const d = meta[k] - ahora[k];
        ahora[k] = Math.abs(d) < eps ? meta[k] : ahora[k] + d * f;
      };
      ir("yaw", kg, 1e-4); ir("pitch", kg, 1e-4);
      ir("dist", km, 1e-3); ir("ox", km, 1e-3); ir("oy", km, 1e-3); ir("oz", km, 1e-3);
      if (alt !== null) { // N1b: height
        const d = altMeta - alt, ka = 1 - Math.exp(-dt * CAMARA.altura.rapidez);
        alt = Math.abs(d) < 1e-3 ? altMeta : alt + d * ka;
      }
      if (lim !== Infinity && lim !== tope) { // N1b: the wall is gone (or you turned): back out gently
        const obj = tope === Infinity ? quiere : tope, kv = 1 - Math.exp(-dt * CAMARA.choque.vuelta);
        if (obj - lim < 1e-3) lim = tope; else lim += (obj - lim) * kv;
      }
      if (Math.abs(ahora.yaw) > Math.PI) { // keep the numbers small; both move together, so nothing jumps
        const k = Math.round(ahora.yaw / (2 * Math.PI)) * 2 * Math.PI;
        ahora.yaw -= k; meta.yaw -= k;
      }
      return !o.quieta();
    },

    /** The drawn camera for the avatar's feet at `pies`. Looking up from low, the camera comes closer instead of
     * going under the ground; in play mode (N1b) it comes in front of a solid thing between it and you. */
    pose(pies: Punto, out: Pose): Pose {
      const p = pivote(pies);
      const cy = Math.cos(ahora.yaw), sy = Math.sin(ahora.yaw), cp = Math.cos(ahora.pitch), sp = Math.sin(ahora.pitch);
      let d = ahora.dist;
      if (sp < 0 && d > 0) d = Math.min(d, Math.max(0, (p.y - CAMARA.suelo) / -sp));
      if (modo === "juego" && d > 0) {
        d = Math.min(d, lejosJuego());
        let golpe = cajas.length >= 6 ? barrido(p, { x: sy * cp, y: sp, z: cy * cp }, d, CAMARA.choque.radio, cajas) : d;
        // P1: and the mesh (the houses): the same sphere, from the pivot back toward the camera
        if (sonda && golpe > 0) golpe = Math.min(golpe, sonda(p.x, p.y, p.z, sy * cp, sp, cy * cp, golpe, CAMARA.choque.radio, cy, 0, -sy, -sy * sp, cp, -cy * sp));
        quiere = d; tope = golpe < d ? golpe : Infinity;
        if (tope < lim) lim = tope; // in at once: never a frame inside the wall
        d = Math.min(d, lim);
      } else lim = tope = Infinity;
      out.x = p.x + sy * cp * d; out.y = p.y + sp * d; out.z = p.z + cy * cp * d;
      out.fx = -sy * cp; out.fy = -sp; out.fz = -cy * cp;
      // inside or right next to your own body (first person, or looking up from the feet): render hides it
      out.dentro = Math.hypot(out.x - pies.x, out.z - pies.z) < 0.5 && out.y - pies.y < 1.95;
      return out;
    },

    /** The world point under a screen point (`nx ny` in -1..1) on the ground (y 0), seen from the drawn camera; null
     * when the ray misses it or it is too far to be useful. Farther than `max` m is brought nearer along the ray. */
    puntoBajo(nx: number, ny: number, fovDeg: number, aspect: number, pies: Punto, max: number): Punto | null {
      const c = o.pose(pies, { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, dentro: false });
      const r = rayo(nx, ny, fovDeg, aspect, ahora.yaw, ahora.pitch);
      if (r.y > -1e-3) return null;
      let t = -c.y / r.y;
      if (t > CAMARA.cursorLejos) return null;
      t = Math.min(t, max);
      return { x: c.x + r.x * t, y: c.y + r.y * t, z: c.z + r.z * t };
    },

    pivote,
  };
  return o;
}

export type Orbita = ReturnType<typeof crearOrbita>;

/** Radial dead zone for a gamepad stick: inside the circle of radius `zona` nothing; outside, the length is rescaled so it
 * grows from 0 at the edge of the zone to 1 at the rim, and the direction is kept (per-axis zones bend diagonals). */
export function zonaMuertaRadial(x: number, y: number, zona: number): [number, number] {
  const z = Math.min(0.9, Math.max(0, Number.isFinite(zona) ? zona : 0));
  const m = Math.hypot(x, y);
  if (!(m > z) || m === 0) return [0, 0];
  const k = Math.min(1, (m - z) / (1 - z)) / m;
  return [x * k, y * k];
}
