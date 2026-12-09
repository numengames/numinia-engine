// sim: the deterministic simulation. Same module runs in the browser and in Node.
// Contract: step(state, inputs) -> next state, identical bits on every machine.
// Interface is typed buffers in, typed buffers out (the shape a WASM module would have).
import { fx, fxMul, fxSqrt, fxDiv, fxClamp, fnv1a, rngNext, FX_ONE } from "../../core/src/index.ts";
import { defineSchema } from "../../schema/src/index.ts";
import { World } from "../../ecs/src/index.ts";
import type { Store } from "../../ecs/src/index.ts";
import { triCrossesBox, rayBvh, boxBvh, triNormal, triAabb } from "./bvh.ts";
import type { Bvh } from "./bvh.ts";
export { buildBvh, combinarMallas, rayBvh, barridoMalla, bvhFingerprint, quantizeTriangles, BVH_UNIT, BVH_LEAF, TRI_STRIDE, NODE_STRIDE } from "./bvh.ts";
export type { Bvh, Hit } from "./bvh.ts";

export const TICK_HZ = 20;
// The house pace, for worlds whose file does not set one (entorno.json `movimiento`). The full stick walks at 1.6 m/s, a real
// walk (sim 6; people walk at 1.5–2.2 m/s, and the house walk loop reads as a walk up to about this pace: a walk drawn faster is a
// jog), and running is 6 m/s (sim 4, unchanged; was 3 and 6 in sim 4/5, 1.5/4 in sim 3, 4/8 before). A slower walk is still there:
// part of the stick, the person's «Pace» setting (packages/client/src/ritmo.ts), and VR keeps a human 1.5 m/s
// (packages/render/src/vr-paso.ts), all asked for as a shorter push, so the server never sees a new speed.
export const SPEED = fx(2.0);                // walking, metres per second, at full stick (a brisk real walk: sim 8; the brisk-walk clip draws it with one foot always down)
export const STEP = fxDiv(SPEED, fx(TICK_HZ)); // metres per tick at full stick
export const RUN_SPEED = fx(6);              // running (Shift; touch/VR stick at its edge)
export const RUN_STEP = fxDiv(RUN_SPEED, fx(TICK_HZ)); // exactly RUN_SPEED/SPEED x STEP
export const BOUND = fx(2000);               // N1: half-size of the walkable world in metres (was 500; objects and quests already reached ±2000)
export const Y_BOUND = fx(500);              // D-045: heights an order may name (Transform's y range)
export const STICK_MAX = 127;                // input axes are int8

// ---- J2: height. The feel is Hyperfy2's (PlayerLocal: gravity 20 m/s², jump height 1.5 m, one more jump in the
// air), written here in fixed point. Vertical speed is kept in metres PER TICK so a tick is two integer additions.
export const GRAVITY = fx(20 / (TICK_HZ * TICK_HZ));          // 20 m/s² = 0.05 m per tick per tick
export const JUMP_HEIGHT = fx(1.5);
export const JUMP_V = fxSqrt(fxMul(2 * GRAVITY, JUMP_HEIGHT)); // v = √(2·g·h) ≈ 0.387 m/tick (7.75 m/s)
/** sim 5: the jump in the air is a share (75 %) of the ground jump's speed. Feel: a second jump at the top of the first reaches
 * about 2.3 m in all (1.5 + 0.84), enough to cross a gap or climb a ledge but not to leave the scene. */
export const AIR_JUMP_V = fxMul(JUMP_V, fx(0.75));
export const FALL_MAX = fx(50 / TICK_HZ);                    // terminal fall speed 50 m/s (matters once M6 has heights)
export const JUMP_BUFFER = 3;  // jump buffer: a press that cannot jump yet (still in the air with the air jump spent) waits up to 3 ticks (150 ms) for the ground and fires on landing

// ---- MOVEMENT FEEL (sim 5): every number that decides how the body feels lives in this block, each with the feel it
// is for. All are integers or Q16.16 (ticks and metres per tick), never read from the clock. A world's own pace
// (`setMovimiento`) changes the top speeds only; these rates stay the same, so a slower pace is reached sooner.
/** Ground acceleration, metres per tick per tick: 20 m/s². Feel: the body leans into a walk instead of teleporting to
 * speed: walking pace (1.6 m/s) in 0.08 s, running pace (6 m/s) in 0.30 s. */
export const GROUND_ACCEL = fx(20 / (TICK_HZ * TICK_HZ));
/** Ground braking, m/tick²: 40 m/s². Feel: a stop is quick but not instant: from a run in 0.15 s (0.3 m), from a walk in
 * 0.10 s. Also used to turn round (the stick against the way you go, or sideways to it), so turning is snappier than starting. */
export const GROUND_BRAKE = fx(40 / (TICK_HZ * TICK_HZ));
/** In the air both rates are this share. Feel: you can steer a jump but not stop dead in mid-air (50 %). */
export const AIR_CONTROL = fx(0.5);
/** The horizontal speed (metres per tick) a body may carry in each axis: the wire sends it in 32 bits, the schema keeps it
 * inside ±2 m/tick (40 m/s) so no dash or push can wrap it. */
export const VEL_MAX = fx(2);
/** Coyote time, ticks: after walking off an edge (not after jumping) the first jump still counts as a ground jump for this
 * long. Feel: 150 ms of mercy; the jump you owe the ledge is still yours, and the jump in the air is kept for later. */
export const COYOTE_TICKS = 3;
/** Variable jump height: gravity multiple while rising with the jump control let go. Feel: a tap is a hop of about 0.5 m,
 * holding it takes the full 1.5 m, and anything between is a height in between (cut at the moment you let go). */
export const JUMP_CUT_GRAVITY = 3;
/** Input buttons (one byte on the wire). JUMP = pressed since the previous input (the page latches taps); RUN = held;
 * BAJAR (H2 historia 4, bit 4 — the two between RUN and it stay free for now) only does something while VOLAR is on
 * (go down instead of gravity); on the ground it is simply ignored, like an unknown button always was. */
export const BTN_JUMP = 1, BTN_RUN = 2, BTN_BAJAR = 8;
/** sim 5 (additive): «the jump control is NOT held». A page that knows (key or button) sets it on every tick the control is up;
 * while the body rises, gravity is JUMP_CUT_GRAVITY times stronger, so a tap hops and holding jumps full height. An input
 * without the bit (bots, agents, VR, replays from before) never cuts a jump. */
export const BTN_JUMP_RELEASED = 16;
const BTN_KNOWN = BTN_JUMP | BTN_RUN | BTN_BAJAR | BTN_JUMP_RELEASED;
/** Inputs are quadruples [entity, mx, mz, buttons]. */
export const INPUT_STRIDE = 4;
/** H2: orders are sextuples [entity, tipo, a, b, c, d] (Int32; positions are Q16.16): the server makes an avatar do
 * something on purpose (D-045's "put somewhere" was the first one). They are applied inside `step`, before the
 * inputs, and a replay carries them tick by tick, so the fingerprint of a run with orders is reproducible; a run
 * with none steps exactly as before. `tipo` ORDER_PONER (1, D-045's quadruple: a,b,c = x,y,z, d unused) puts the
 * avatar there, still (vy 0, jump spent cleared). H2 historias 2-4 add four more, each a branch below that never
 * moves PONER: QUIETO (2, a = ticks to freeze, 0 unfreezes), EMPUJAR (3, a,b,c = vx,vy,vz m/s), SENTAR (4, a,b,c =
 * seat x,y,z; d = facing, event-only, the sim does not keep it) and VOLAR (5, a = 1 on / 0 off). */
export const ORDER_STRIDE = 6;
export const ORDER_PONER = 1;
export const ORDER_QUIETO = 2;
export const ORDER_EMPUJAR = 3;
export const ORDER_SENTAR = 4;
export const ORDER_VOLAR = 5;
/** How an avatar moves besides plain walking (Motion.modo): 0 on its feet, 1 frozen (ORDER_QUIETO), 2 seated
 * (ORDER_SENTAR) or 3 flying (ORDER_VOLAR). */
export const MODO_PIE = 0, MODO_QUIETO = 1, MODO_SENTADO = 2, MODO_VOLANDO = 3;
/** ORDER_QUIETO's `a`: at most this many ticks (30 s) — freezing longer is punishment, not play (moderation uses
 * its own verbs instead). */
export const QUIETO_MAX = 600;
/** ORDER_EMPUJAR's (vx, vy, vz) is clamped to this magnitude (m/s) before it is turned into impulse: a jump is
 * 7.75 m/s, so 20 is a cannon without leaving the per-tick bounds of `vy` or `BOUND`. */
export const IMPULSO_MAX = fx(20);
const NO_ORDERS = new Int32Array(0);
/** True when the avatar stands on its floor (vertical speed 0, feet at the ground under it). */
export function onFloor(s: SimState, e: number): boolean {
  const y = s.tf.cols.y[e];
  return s.mo.cols.vy[e] === 0 && y === (hasGeometry(s) ? groundHeight(s.tf.cols.x[e], s.tf.cols.z[e], s, y) : 0);
}

/** Height of the ground under the body standing at (x, z), Q16.16. A flat plaza, plus (U10) the tops of solid things
 * the body's footprint (the square BODY_RADIUS around (x, z), the same square that collides) stands over: the highest
 * top not more than STEP_UP over your feet `y`; plus (M6) the world mesh when `s` has one: a ray straight down from
 * STEP_UP over the feet (so a step up to STEP_UP counts as ground) to the bottom of the world — only when the hit
 * triangle is walkable (h6: a wall or a ceiling under your feet is not floor, even if the ray reaches it first) — and
 * one more from each corner of the footprint, which only counts a FLAT triangle (a stair tread, a landing; never a
 * slope, so a body on a hill stands on the hill under its centre). Ground under the whole footprint, not its centre
 * point, is what lets a body climb stairs whose treads are shallower than it is wide: its front stands on the next
 * step before it touches the one after. Without solids and without a mesh nothing is looked at (the reference
 * fingerprint never sees them). */
export function groundHeight(x: number, z: number, s?: SimState, y = 0): number {
  if (!s) return 0;
  let g = s.piso; // 0 (the flat plaza) unless a terrain mesh replaced it (N5: hills and a pond bed lie under y = 0)
  if (s.disco > 0 && fueraDelDisco(s.disco, x, z)) g = PISO_SIN_SUELO; // a disc world: past its edge the flat floor is gone (solids and the mesh still count)
  const lim = y + STEP_UP;
  const grid = solidGrid(s);
  if (grid) {
    const b = s.solids;
    const cx0 = cellOf(x - BODY_RADIUS), cx1 = cellOf(x + BODY_RADIUS), cz0 = cellOf(z - BODY_RADIUS), cz1 = cellOf(z + BODY_RADIUS);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = cellKey(cx, cz);
        for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
          const o = grid.boxes[p];
          if (x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
          const top = b[o + 4];
          if (top > g && top <= lim) g = top;
        }
      }
    }
  }
  const m = s.mesh;
  if (m) {
    const h = rayBvh(m, x, lim, z, 0, -FX_ONE, 0, lim + MESH_FLOOR);
    let plano = true; // the flat plaza and the boxes are level
    if (h && h.y > g) { const ny = triNormal(m, h.tri).ny; if (ny >= MAX_SLOPE_COS) { g = h.y; plano = ny >= FLAT_COS; } }
    const centro = g;
    // the footprint's corners, only when the centre stands on something level (a tread, a floor; never a hill or a
    // ramp, which keep the feet on the ground under the centre) and only for a step above it, so the ray stops there
    for (let k = 0; plano && k < 4; k++) {
      const c = rayBvh(m, k & 1 ? x + BODY_RADIUS : x - BODY_RADIUS, lim, k & 2 ? z + BODY_RADIUS : z - BODY_RADIUS, 0, -FX_ONE, 0, lim - centro - ESCALON_MIN);
      if (c && c.y > g && triNormal(m, c.tri).ny >= FLAT_COS) g = c.y;
    }
  }
  return g;
}
/** A triangle at least this level (cos 3° in Q16.16) is a tread or a floor: the footprint's corners stand on it. */
export const FLAT_COS = 65446;
/** A corner's floor counts only this far (12 cm) or more above the centre's: a stair step, never the unevenness of the
 * ground (a kink of the terrain next to a flat patch stays under it, so hills keep the feet on the ground under the
 * centre). Stairs with lower risers never needed it: a body only stalls when the step its front touches is more than
 * STEP_UP over its feet, two risers of 0.2 m or more. */
const ESCALON_MIN = fx(0.12);
/** The underside of the lowest thing over the head of a body at (x, y, z) that a rise of `subida` (Q16.16) could reach,
 * or null: the bottoms of the solid boxes over the footprint at or above the head, and the mesh straight up from the
 * middle of the body at the centre and each corner of the footprint (from the middle, so a head already touching a
 * ceiling still finds it). Only with geometry; never part of the fingerprint's flat-plaza path. */
function techo(s: SimState, x: number, y: number, z: number, subida: number): number | null {
  const cabeza = y + BODY_HEIGHT;
  let c: number | null = null;
  const grid = solidGrid(s);
  if (grid) {
    const b = s.solids;
    const cx0 = cellOf(x - BODY_RADIUS), cx1 = cellOf(x + BODY_RADIUS), cz0 = cellOf(z - BODY_RADIUS), cz1 = cellOf(z + BODY_RADIUS);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = cellKey(cx, cz);
        for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
          const o = grid.boxes[p];
          if (x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
          const bajo = b[o + 1];
          if (bajo >= cabeza && bajo < cabeza + subida && (c === null || bajo < c)) c = bajo;
        }
      }
    }
  }
  const m = s.mesh;
  if (m) {
    const medio = y + (BODY_HEIGHT >> 1), alcance = cabeza + subida - medio;
    for (let k = 0; k < 5; k++) {
      const px = k === 0 ? x : k & 1 ? x + BODY_RADIUS : x - BODY_RADIUS, pz = k === 0 ? z : k & 2 ? z + BODY_RADIUS : z - BODY_RADIUS;
      const h = rayBvh(m, px, medio, pz, 0, FX_ONE, 0, alcance);
      if (h && h.y >= cabeza - FX_STEP_TECHO && (c === null || h.y < c)) c = h.y < cabeza ? cabeza : h.y;
    }
  }
  return c;
}
/** A mesh ceiling found this little under the head (1/64 m, the mesh's own grain) still counts as the ceiling the head touches. */
const FX_STEP_TECHO = 1024;
/** Halvings that bring a blocked move up to the obstacle (2⁻⁶ of the move: under 5 mm at the fastest pace a world may set). */
const CONTACTO_PASOS = 6;
/** How far under the feet a world mesh is still ground (the `Transform` floor, 500 m). */
const MESH_FLOOR = fx(500);
/** M6 h6: a triangle whose up-facing normal is below this (Rapier's default character-controller slope limit, 50°)
 * is a wall or a ceiling, never a floor or a ramp to walk up. cos(50°) in Q16.16. */
export const MAX_SLOPE_COS = 42126;
/** Does the state have any geometry (solid boxes or a mesh) that the step must look at? */
const hasGeometry = (s: SimState): boolean => s.solids.length > 0 || s.mesh !== null || s.piso !== 0 || s.disco > 0; // a world with no flat floor (`piso`) or a disc floor (`disco`) always looks at its ground

// ---- U10: solid things (a boolean on a placed thing). World geometry, like the ground: NOT part of the state's
// fingerprint (both sides build it from the same shared state). Boxes are axis-aligned, Q16.16:
// [x0, y0, z0, x1, y1, z1] per box. An avatar is a column RADIUS wide and HEIGHT tall; it climbs ledges up to STEP_UP.
export const BODY_RADIUS = fx(0.35);
export const BODY_HEIGHT = fx(1.7);
export const STEP_UP = fx(0.4);
export const SOLIDS_MAX = 512;
/** N1b: walking off a ledge this low (a stair step going down) keeps you on the ground instead of falling (Rapier's
 * «snap-to-ground»): no «in the air» flicker on every step. A jump is never snapped. */
export const SNAP_DOWN = fx(0.45); // boxes the simulation looks at (the nearest are not chosen: the first 512)

// ---- N1 h1: a uniform grid over `solids`, consulted by cell instead of scanning the whole list on every avatar
// move. Cell = 32 m. Built once per `solids` array (cached by its identity: `setSolids` always hands a fresh array,
// the grid is derived data, never part of the state's fingerprint) with a CSR layout (two typed arrays, no
// Map/Set: AGENTS.md's determinism contract bans iterating them to decide anything, and this is a decision path).
// `cellOf` clamps to the grid's radius, comfortably past BOUND (±2000 m / 32 m ≈ ±62.5 cells), so a box anywhere
// in the world lands in a real cell instead of falling off the edge of the grid.
const GRID_CELL = fx(32);
const GRID_RADIUS = 64;
const GRID_DIM = GRID_RADIUS * 2 + 1;
const GRID_CELLS = GRID_DIM * GRID_DIM;
function cellOf(v: number): number {
  const c = Math.floor(v / GRID_CELL);
  return c < -GRID_RADIUS ? -GRID_RADIUS : c > GRID_RADIUS ? GRID_RADIUS : c;
}
function cellKey(cx: number, cz: number): number { return (cx + GRID_RADIUS) * GRID_DIM + (cz + GRID_RADIUS); }
type SolidGrid = { starts: Int32Array; boxes: Int32Array };
const gridCache = new WeakMap<Int32Array, SolidGrid>();
/** Builds the grid for `b` (one entry per box: [bx0,by0,bz0,bx1,by1,bz1]), a box in every cell its footprint
 * touches so a query never misses one that straddles a cell border. */
function buildGrid(b: Int32Array): SolidGrid {
  const n = (b.length / 6) | 0;
  const starts = new Int32Array(GRID_CELLS + 1);
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const cx0 = cellOf(b[o]), cx1 = cellOf(b[o + 3]), cz0 = cellOf(b[o + 2]), cz1 = cellOf(b[o + 5]);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) starts[cellKey(cx, cz) + 1]++;
  }
  for (let k = 0; k < GRID_CELLS; k++) starts[k + 1] += starts[k];
  const cursor = starts.slice(0, GRID_CELLS);
  const boxes = new Int32Array(starts[GRID_CELLS]);
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    const cx0 = cellOf(b[o]), cx1 = cellOf(b[o + 3]), cz0 = cellOf(b[o + 2]), cz1 = cellOf(b[o + 5]);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      boxes[cursor[k]++] = o;
    }
  }
  return { starts, boxes };
}
/** The grid for `s.solids`, built once and cached by the array's own identity, or null with no solids at all. */
function solidGrid(s: SimState): SolidGrid | null {
  const b = s.solids;
  if (b.length === 0) return null;
  let g = gridCache.get(b);
  if (!g) { g = buildGrid(b); gridCache.set(b, g); }
  return g;
}
/** Does a body standing at (x, y, z) overlap a box it cannot step onto? */
function blockedBoxes(s: SimState, x: number, y: number, z: number): boolean {
  const grid = solidGrid(s);
  if (!grid) return false;
  const b = s.solids;
  const cx0 = cellOf(x - BODY_RADIUS), cx1 = cellOf(x + BODY_RADIUS), cz0 = cellOf(z - BODY_RADIUS), cz1 = cellOf(z + BODY_RADIUS);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const k = cellKey(cx, cz);
      for (let p = grid.starts[k]; p < grid.starts[k + 1]; p++) {
        const o = grid.boxes[p];
        if (x + BODY_RADIUS <= b[o] || x - BODY_RADIUS >= b[o + 3] || z + BODY_RADIUS <= b[o + 2] || z - BODY_RADIUS >= b[o + 5]) continue;
        if (y + BODY_HEIGHT <= b[o + 1]) continue;      // the box is above your head
        if (b[o + 4] <= y + STEP_UP) continue;           // low enough to step onto (or you are on it)
        return true;
      }
    }
  }
  return false;
}
/** M6 h5-h6: does a body standing at (x, y, z) overlap a mesh triangle too steep to stand on (a wall or a ceiling)?
 * Walkable triangles (slope within MAX_SLOPE_COS) never block: groundHeight's ray already stands you on them. */
function blockedMesh(s: SimState, x: number, y: number, z: number): boolean {
  const m = s.mesh;
  if (!m) return false;
  const x0 = x - BODY_RADIUS, x1 = x + BODY_RADIUS, z0 = z - BODY_RADIUS, z1 = z + BODY_RADIUS;
  for (const tri of boxBvh(m, x0, y, z0, x1, y + BODY_HEIGHT, z1)) {
    if (triNormal(m, tri).ny >= MAX_SLOPE_COS) continue; // a floor or a walkable ramp, not a wall
    const t = triAabb(m, tri);
    if (y + BODY_HEIGHT <= t.y0) continue; // triangle above the head
    if (t.y1 <= y + STEP_UP) continue;      // low enough to step onto
    // QA Simposio 2026-11-11: the triangle itself must cross the part of the body that cannot step over it (from STEP_UP
    // to the head), not just its AABB: a long slanted triangle's AABB is mostly air and was an invisible wall.
    if (!triCrossesBox(m, tri, x0, y + STEP_UP, z0, x1, y + BODY_HEIGHT, z1)) continue;
    return true;
  }
  return false;
}
/** Does a body standing at (x, y, z) overlap anything (box or mesh triangle) it cannot stand on or step onto? */
function blocked(s: SimState, x: number, y: number, z: number): boolean {
  return blockedBoxes(s, x, y, z) || blockedMesh(s, x, y, z);
}
/** N16 (teletransporte): a free spot to put a body near (x, z), Q16.16, or null. `radios` (metres) are the rings tried
 * in order (0 = the point itself), eight headings each (45° apart) starting at heading `rumbo` (0-7, 0 = +z, 2 = +x) so
 * you land on the side you came from. A spot counts when it is inside the world (1 m from the edge), its floor (the
 * highest top up to STEP_UP over `y`) is at most `caida` metres under `y`, and a body standing there overlaps no solid.
 * Integers only, like the rest of the sim; never called inside `step`: the instance asks it when it moves someone on
 * purpose (the reference fingerprint never sees it). */
const D45 = 46341; // sin 45° in Q16.16
const RUMBOS: readonly (readonly [number, number])[] = [[0, FX_ONE], [D45, D45], [FX_ONE, 0], [D45, -D45], [0, -FX_ONE], [-D45, -D45], [-FX_ONE, 0], [-D45, D45]];
export function sitioLibre(s: SimState, x: number, y: number, z: number, radios: readonly number[], rumbo = 0, caida = 1): { x: number; y: number; z: number } | null {
  const lim = BOUND - FX_ONE, bajo = fx(caida);
  for (const r of radios) {
    const R = fx(r);
    for (let k = 0; k < (R > 0 ? 8 : 1); k++) {
      const [dx, dz] = RUMBOS[(((rumbo + k) % 8) + 8) % 8];
      const px = x + fxMul(R, dx), pz = z + fxMul(R, dz);
      if (px < -lim || px > lim || pz < -lim || pz > lim) continue;
      const g = groundHeight(px, pz, s, y);
      if (y - g > bajo || (hasGeometry(s) && blocked(s, px, g, pz))) continue;
      return { x: px, y: g, z: pz };
    }
  }
  return null;
}
/** Replace the solid boxes (both the server and the page call it when the shared state of things changes). */
export function setSolids(s: SimState, boxes: Int32Array): void { s.solids = boxes; }
/** Per-world pace (entorno.json `movimiento`): walking and running speed in m/s; `null` (or 0) = the house's SPEED / RUN_SPEED.
 * Both sides (the server's sim and the page's prediction) must be given the same values. A state never given any steps as before. */
export function setMovimiento(s: SimState, andar: number | null, correr: number | null): void {
  s.paso = andar && andar > 0 ? fxDiv(fx(andar), fx(TICK_HZ)) : STEP;
  s.pasoCorrer = correr && correr > 0 ? fxDiv(fx(correr), fx(TICK_HZ)) : RUN_STEP;
}
/** M6: set (or clear) the world's collision mesh, a tree built with `buildBvh` from the same quantized triangles on
 * both sides. Not part of the state fingerprint. */
export function setMesh(s: SimState, mesh: Bvh | null, piso = 0): void { s.mesh = mesh; s.piso = piso; }
/** N5: `piso` for a world whose mesh IS the whole ground (the seeded terrain): there is no flat floor at y = 0 under it, so where the
 * mesh has no ground (outside its border) a body keeps falling until D-045's void sends it back. Y_BOUND, the lowest `Transform` y. */
export const PISO_SIN_SUELO = -Y_BOUND;
/** A world with no ground (entorno `suelo: "ninguno"`, sky above and below): the shared state «entorno:zona» says so and there is no flat floor at y = 0
 * either, so whoever walks off the geometry falls instead of standing on thin air. Pure; the instance and the page both ask it (`allState()` entries)
 * and hand `PISO_SIN_SUELO` to `setMesh`, as they do for the terrain. A world that never says it keeps `piso` 0 and the same fingerprint. */
export const CLAVE_ENTORNO = "entorno:zona";
export function sinSueloDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): boolean {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) return !!v && v.suelo === "ninguno";
  return false;
}
/** Does the shared state ask for hills at all: «naturaleza:mundo» or «espacio-base:mundo» on? Either one does, whatever order the entries come in
 * (the espacio base can be on while nature is off, which is the Alchemist Towers plateau): the page loads the terrain code only when this is true.
 * It used to stop at the FIRST of the two keys, so a world with nature off and the base on predicted a flat floor and corrected every snapshot uphill. */
export function pideTerrenoElEstado(objetos: Iterable<[string, Record<string, unknown>]>): boolean {
  for (const [k, v] of objetos) if ((k === "naturaleza:mundo" || k === "espacio-base:mundo") && !!v && v.activa !== false) return true;
  return false;
}
/** Where the void starts (m) in a world with no ground that gives no `sueloMinimo` (D-045): 100 m under y = 0. Its own `sueloMinimo` wins. */
export const SUELO_MINIMO_SIN_SUELO = -100;
/** A world whose flat floor is a DISC (entorno `suelo.forma: "disco"` + `suelo.radio`, metres): centred on the origin, the flat floor at y = 0
 * exists only within `radio`; past it nobody is held up (a fall, then D-045's void and the return to the spawn point, instance). `disco` in
 * `SimState` is the radius in Q16.16 (0 = no disc: the flat floor is endless, as always; the reference fingerprint never sees it). Integers
 * only: the squares are taken on x, z, R shifted 4 bits (1/4096 m), so they stay exact in a float64 (2000 m → 8.2e6, squared 6.7e13). */
export function setDisco(s: SimState, radioM: number): void { s.disco = radioM > 0 ? fx(radioM) : 0; }
function fueraDelDisco(r: number, x: number, z: number): boolean {
  const a = x >> 4, b = z >> 4, c = r >> 4;
  return a * a + b * b > c * c;
}
/** The disc's radius (m) the shared state «entorno:zona» asks for (`sueloForma: "disco"`, `sueloRadio`), 0 = none. Pure: the instance and the page both ask it. */
export function discoDelEstado(objetos: Iterable<[string, Record<string, unknown>]>): number {
  for (const [k, v] of objetos) if (k === CLAVE_ENTORNO) return !!v && v.sueloForma === "disco" && Number(v.sueloRadio) > 0 ? Number(v.sueloRadio) : 0;
  return 0;
}
/** The void under a disc world that gives no `sueloMinimo` (m): 50 m down, a few seconds of fall. Its own `sueloMinimo` wins. */
export const SUELO_MINIMO_DISCO = -50;
/** Does this value count as a solid box? (`solido: true`, not `colision: "malla"` — its own triangles collide, so its box
 * would only be an invisible wall around stairs, ramps and ledges — and a world box with some width and depth.) The one rule `solidsFrom` and the counters share. */
const esSolido = (v: Record<string, unknown>): boolean => v.solido === true && v.colision !== "malla" && Number(v.bx1) > Number(v.bx0) && Number(v.bz1) > Number(v.bz0);
/** How many solid things the shared state holds, however many the simulation honours (`solidsFrom` keeps at most SOLIDS_MAX). Pure; counts, never decides. */
export function contarSolidos(values: Iterable<[string, Record<string, unknown>]>): number {
  let n = 0;
  for (const [, v] of values) if (esSolido(v)) n++;
  return n;
}
/** How many solid things are beyond the SOLIDS_MAX the simulation honours (0 = all of them count): they are still drawn and saved, but people walk through them. */
export function solidosFueraDeTope(values: Iterable<[string, Record<string, unknown>]>): number {
  return Math.max(0, contarSolidos(values) - SOLIDS_MAX);
}
/** The boxes of every value with `solido: true` and its world box (bx0…bz1, metres), at most SOLIDS_MAX, in key order. */
export function solidsFrom(values: Iterable<[string, Record<string, unknown>]>): Int32Array {
  const list = [...values].filter(([, v]) => esSolido(v))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, SOLIDS_MAX);
  const out = new Int32Array(list.length * 6);
  list.forEach(([, v], i) => { ["bx0", "by0", "bz0", "bx1", "by1", "bz1"].forEach((k, j) => { out[i * 6 + j] = fx(Number(v[k])); }); });
  return out;
}

export const Transform = defineSchema("Transform", 3, { // v2 (J2): gains y · v3 (N1): x and z ±2000 (BOUND)
  x: { kind: "fixed", min: -2000, max: 2000, step: 1 / 64 },
  y: { kind: "fixed", min: -500, max: 500, step: 1 / 64 },
  z: { kind: "fixed", min: -2000, max: 2000, step: 1 / 64 },
});
export const Avatar = defineSchema("Avatar", 1, {
  owner: { kind: "int", min: 0, max: 65535 },
});
/** J2: what decides the next vertical step besides the position. H2 (historias 2-4) adds `modo` (MODO_*), `cnt`
 * (ORDER_QUIETO's countdown, ticks left) and `ix`/`iz` (ORDER_EMPUJAR's impulse, metres per tick): all four are 0
 * with no order ever given, so an avatar that never receives one steps exactly as before. */
export const Motion = defineSchema("Motion", 3, {
  vy: { kind: "fixed", min: -50, max: 50, step: 1 / 65536 }, // metres per tick (up is +)
  air: { kind: "int", min: 0, max: 1 },                      // 1 = the jump in the air is spent (back to 0 on landing)
  buf: { kind: "int", min: 0, max: JUMP_BUFFER },            // ticks a jump press may still wait for the ground
  modo: { kind: "int", min: 0, max: 3 },                     // MODO_PIE/QUIETO/SENTADO/VOLANDO
  cnt: { kind: "int", min: 0, max: QUIETO_MAX },             // MODO_QUIETO: ticks left, decided by inputs applied
  ix: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },   // EMPUJAR's horizontal impulse, m/tick
  iz: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },
  vx: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },   // sim 5: the body's own horizontal velocity, m/tick (acceleration and braking)
  vz: { kind: "fixed", min: -2, max: 2, step: 1 / 65536 },
  cy: { kind: "int", min: 0, max: COYOTE_TICKS },            // sim 5: coyote ticks left (refilled on the ground)
});

export type SimState = { world: World; tf: Store; av: Store; mo: Store; tick: number; rng: Uint32Array; solids: Int32Array; mesh: Bvh | null; piso: number;
  /** Metres per tick at full stick, walking and running: the house's STEP / RUN_STEP unless the world says otherwise (`setMovimiento`). World configuration like `solids`: not part of the fingerprint. */
  paso: number; pasoCorrer: number; disco: number };

export function createSim(capacity: number, seed: number): SimState {
  const world = new World(capacity);
  const tf = world.register(Transform);
  const av = world.register(Avatar);
  const mo = world.register(Motion);
  return { world, tf, av, mo, tick: 0, rng: new Uint32Array([seed >>> 0]), solids: new Int32Array(0), mesh: null, piso: 0, paso: STEP, pasoCorrer: RUN_STEP, disco: 0 };
}

/** Where new avatars appear (metres): the square of half-side `radio` centred at (x, z). A vertical world (a tower)
 * declares it in its environment file (`aparicion` in entorno@1); none = the house square below. */
export type SpawnArea = { x: number; z: number; radio: number };
/** The house spawn area: a square of half-side 40 m around the origin (the same draws as before, so the reference
 * fingerprint stands). */
export const SPAWN_RADIO_M = 40;

/** Spawn an avatar at a seeded random spot of the spawn area, standing on the ground; the position comes from the
 * sim's own RNG (two draws, whatever the area, so a world with an area replays exactly like one without). */
export function spawnAvatar(s: SimState, owner: number, area?: SpawnArea | null): number {
  const id = s.world.spawn();
  s.world.add(s.av, id, { owner });
  const span = fx(2 * (area?.radio ?? SPAWN_RADIO_M)); // spawn inside a square 2 × radio wide (80 m by default)
  const cx = area ? fx(area.x) : 0, cz = area ? fx(area.z) : 0;
  s.tf.has[id] = 1;
  s.tf.cols.x[id] = fxClamp((((rngNext(s.rng) % span) - span / 2) | 0) + cx, -BOUND, BOUND);
  s.tf.cols.z[id] = fxClamp((((rngNext(s.rng) % span) - span / 2) | 0) + cz, -BOUND, BOUND);
  s.tf.cols.y[id] = groundHeight(s.tf.cols.x[id], s.tf.cols.z[id]);
  s.world.add(s.mo, id);
  return id;
}

/** J2: everything that decides where an avatar goes next. The server sends it whole to the avatar's owner,
 * so the client's prediction restarts from exactly the server's state. H2's `modo`/`cnt`/`ix`/`iz` (historias 2-4)
 * are NOT here (except `vuela`, below): they ride the wire only once the net package carries them; until then they live in `Motion` only and `getMotionExtra` below reads them for tests/instance. */
export type Body = { x: number; y: number; z: number; vy: number; air: number; buf: number; vuela?: number;
  /** sim 5: horizontal velocity, m/tick (Q16.16). Optional so a state written before it reads as standing still. */ vx?: number; vz?: number;
  /** sim 5: coyote ticks left. */ cy?: number;
  /** sim 7: the push still alive (m/tick, Q16.16), carried by the snapshot only while it is not 0: without it the owner's prediction could not follow a dash. */ ix?: number; iz?: number };
/** `vuela` (H2 historia 4): 1 while the avatar's mode is MODO_VOLANDO. It rides the wire (SNAPSHOT flags bit 3) so the owner's
 * prediction flies when the server says so (no gravity, no rubber band); the other modes (frozen, seated) are not carried. */
export function getBody(s: SimState, e: number): Body {
  return { x: s.tf.cols.x[e], y: s.tf.cols.y[e], z: s.tf.cols.z[e], vy: s.mo.cols.vy[e], air: s.mo.cols.air[e], buf: s.mo.cols.buf[e], vuela: s.mo.cols.modo[e] === MODO_VOLANDO ? 1 : 0, vx: s.mo.cols.vx[e], vz: s.mo.cols.vz[e], cy: s.mo.cols.cy[e], ix: s.mo.cols.ix[e], iz: s.mo.cols.iz[e] };
}
export function setBody(s: SimState, e: number, b: Body): void {
  s.tf.cols.x[e] = b.x; s.tf.cols.y[e] = b.y; s.tf.cols.z[e] = b.z;
  s.mo.cols.vy[e] = b.vy; s.mo.cols.air[e] = b.air; s.mo.cols.buf[e] = b.buf;
  s.mo.cols.vx[e] = b.vx ?? 0; s.mo.cols.vz[e] = b.vz ?? 0; s.mo.cols.cy[e] = b.cy ?? 0; s.mo.cols.ix[e] = b.ix ?? 0; s.mo.cols.iz[e] = b.iz ?? 0;
  if (b.vuela !== undefined) { // only flying is carried: it never touches a frozen or seated mode
    const MODO = s.mo.cols.modo;
    if (b.vuela) MODO[e] = MODO_VOLANDO; else if (MODO[e] === MODO_VOLANDO) MODO[e] = MODO_PIE;
  }
}
export const sameBody = (a: Body, b: Body): boolean =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.vy === b.vy && a.air === b.air && a.buf === b.buf && (a.vuela ?? 0) === (b.vuela ?? 0)
  && (a.vx ?? 0) === (b.vx ?? 0) && (a.vz ?? 0) === (b.vz ?? 0) && (a.cy ?? 0) === (b.cy ?? 0) && (a.ix ?? 0) === (b.ix ?? 0) && (a.iz ?? 0) === (b.iz ?? 0);
/** sim 5: the own movement counters (coyote time, dash, jump chain: later steps of this branch add them) packed in 16 bits for the
 * wire, and back. Nothing to carry yet. */
export function packMov(s: SimState, e: number): number { return s.mo.cols.cy[e] & 3; }
export function unpackMov(w: number): Partial<Body> { return { cy: w & 3 }; }
/** H2 historias 2-4: the extra motion state an order can set, read for tests and the instance (not yet on the
 * wire; `modo` is one of MODO_*). */
export type MotionExtra = { modo: number; cnt: number; ix: number; iz: number };
export function getMotionExtra(s: SimState, e: number): MotionExtra {
  return { modo: s.mo.cols.modo[e], cnt: s.mo.cols.cnt[e], ix: s.mo.cols.ix[e], iz: s.mo.cols.iz[e] };
}

/** sim 7: one tick of the push's decay: the magnitude drops by an eighth, rounded UP, so it reaches exactly 0 from either sign
 * (`v - (v >> 3)` rounds the eighth down, which left up to 7 units of a positive push alive for ever). */
const decaer = (v: number): number => (v > 0 ? v - ((v + 7) >> 3) : v - (v >> 3));

/**
 * Inputs: Int32Array of quadruples [entity, mx, mz, buttons], mx/mz in [-127, 127], buttons BTN_*.
 * The caller orders them by entity; the sim re-sorts defensively so order never matters.
 * An avatar advances ONLY when one of its inputs is applied (gravity included): one input = one step of its owner's
 * clock, so the owner's prediction stays exact even on ticks where the server got no input from it (J2).
 */
export function step(s: SimState, inputs: Int32Array, orders: Int32Array = NO_ORDERS): void {
  const n = (inputs.length / INPUT_STRIDE) | 0;
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => inputs[a * INPUT_STRIDE] - inputs[b * INPUT_STRIDE]);
  const X = s.tf.cols.x, Y = s.tf.cols.y, Z = s.tf.cols.z, VY = s.mo.cols.vy, AIR = s.mo.cols.air, BUF = s.mo.cols.buf;
  const MODO = s.mo.cols.modo, CNT = s.mo.cols.cnt, IX = s.mo.cols.ix, IZ = s.mo.cols.iz, VX = s.mo.cols.vx, VZ = s.mo.cols.vz, CY = s.mo.cols.cy;
  // D-045/H2: orders first (ascending entity, like inputs): the avatar is put there, still, frozen, pushed, seated
  // or flying, on whatever the order says.
  const no = (orders.length / ORDER_STRIDE) | 0;
  const oo = Array.from({ length: no }, (_, i) => i).sort((a, b) => orders[a * ORDER_STRIDE] - orders[b * ORDER_STRIDE]);
  for (const i of oo) {
    const o = i * ORDER_STRIDE, e = orders[o], tipo = orders[o + 1];
    if (!s.world.alive[e] || !s.tf.has[e]) continue;
    if (tipo === ORDER_PONER) {
      X[e] = fxClamp(orders[o + 2], -BOUND, BOUND); Y[e] = fxClamp(orders[o + 3], -Y_BOUND, Y_BOUND); Z[e] = fxClamp(orders[o + 4], -BOUND, BOUND);
      VY[e] = 0; AIR[e] = 0; BUF[e] = 0; MODO[e] = MODO_PIE; CNT[e] = 0; VX[e] = 0; VZ[e] = 0; CY[e] = 0;
    } else if (tipo === ORDER_QUIETO) {
      const a = orders[o + 2];
      if (a > 0) { MODO[e] = MODO_QUIETO; CNT[e] = a > QUIETO_MAX ? QUIETO_MAX : a; }
      else if (MODO[e] === MODO_QUIETO) { MODO[e] = MODO_PIE; CNT[e] = 0; }
    } else if (tipo === ORDER_EMPUJAR) {
      let vx = orders[o + 2], vy = orders[o + 3], vz = orders[o + 4];
      const mag = fxSqrt(fxMul(vx, vx) + fxMul(vy, vy) + fxMul(vz, vz));
      if (mag > IMPULSO_MAX) { vx = fxDiv(fxMul(vx, IMPULSO_MAX), mag); vy = fxDiv(fxMul(vy, IMPULSO_MAX), mag); vz = fxDiv(fxMul(vz, IMPULSO_MAX), mag); }
      IX[e] += fxDiv(vx, fx(TICK_HZ)); IZ[e] += fxDiv(vz, fx(TICK_HZ)); VY[e] += fxDiv(vy, fx(TICK_HZ));
      if (MODO[e] === MODO_SENTADO) { MODO[e] = MODO_PIE; } // a push gets you off a seat
    } else if (tipo === ORDER_SENTAR) {
      X[e] = fxClamp(orders[o + 2], -BOUND, BOUND); Y[e] = fxClamp(orders[o + 3], -Y_BOUND, Y_BOUND); Z[e] = fxClamp(orders[o + 4], -BOUND, BOUND);
      VY[e] = 0; AIR[e] = 0; BUF[e] = 0; MODO[e] = MODO_SENTADO; CNT[e] = 0; IX[e] = 0; IZ[e] = 0; VX[e] = 0; VZ[e] = 0; CY[e] = 0;
    } else if (tipo === ORDER_VOLAR) {
      if (orders[o + 2] !== 0) MODO[e] = MODO_VOLANDO;
      else if (MODO[e] === MODO_VOLANDO) MODO[e] = MODO_PIE;
    }
  }
  for (const i of order) {
    const o = i * INPUT_STRIDE, e = inputs[o];
    if (!s.world.alive[e] || !s.tf.has[e]) continue;
    const buttons = inputs[o + 3] & BTN_KNOWN;
    const modo = MODO[e];
    // H2 historia 4: seated — the stick or a jump stands you up (a normal step, right away); push already stood
    // you up when it landed (above). Otherwise you stay put: no gravity, no movement, nothing to slide on.
    if (modo === MODO_SENTADO) {
      const mxRaw = fxClamp(inputs[o + 1], -STICK_MAX, STICK_MAX), mzRaw = fxClamp(inputs[o + 2], -STICK_MAX, STICK_MAX);
      if (mxRaw === 0 && mzRaw === 0 && !(buttons & BTN_JUMP)) continue; // stays seated this tick
      MODO[e] = MODO_PIE;
    }
    // horizontal: the stick, walking or running (H2 historia 2: frozen ignores it, still on the floor or falling)
    let mx = fxDiv(fxClamp(inputs[o + 1], -STICK_MAX, STICK_MAX) * FX_ONE, STICK_MAX * FX_ONE);
    let mz = fxDiv(fxClamp(inputs[o + 2], -STICK_MAX, STICK_MAX) * FX_ONE, STICK_MAX * FX_ONE);
    if (MODO[e] === MODO_QUIETO) { mx = 0; mz = 0; }
    const len = fxSqrt(fxMul(mx, mx) + fxMul(mz, mz));
    if (len > FX_ONE) { mx = fxDiv(mx, len); mz = fxDiv(mz, len); } // no faster diagonals
    const st = buttons & BTN_RUN ? s.pasoCorrer : s.paso;
    // N1b: standing on something before this step (only with geometry — solids or a mesh: the flat plaza never needs
    // it, so the reference fingerprint stands)
    const geo = hasGeometry(s);
    const ground0 = geo ? groundHeight(X[e], Z[e], s, Y[e]) : 0;
    const grounded = VY[e] === 0 && Y[e] === ground0;
    const onGround = geo && grounded;
    // sim 5: the stick sets the speed the body WANTS (tx, tz, m/tick); the body's own velocity goes toward it by at most
    // `rate` per tick: GROUND_ACCEL when it speeds up the way it already goes (or starts from rest), GROUND_BRAKE when it
    // slows down, stops or turns (more than ~27°, sim 9); AIR_CONTROL of either in the air (flying and a frozen body are not «in the air»).
    // It reaches the wanted speed exactly (never a tiny leftover), and a stick at rest ends in exactly 0.
    let vx = VX[e], vz = VZ[e];
    const tx = fxMul(mx, st), tz = fxMul(mz, st);
    const congelado = MODO[e] === MODO_QUIETO; // H2 historia 2: a frozen body does not move; its velocity is kept, so a one-tick freeze (the fight's slowing rungs) only skips a tick
    if (!congelado) {
      const dvx = tx - vx, dvz = tz - vz, dist = fxSqrt(fxMul(dvx, dvx) + fxMul(dvz, dvz));
      const vv = fxMul(vx, vx) + fxMul(vz, vz), tt = fxMul(tx, tx) + fxMul(tz, tz), dot = fxMul(vx, tx) + fxMul(vz, tz);
      // sim 9: the gentle rate is for a body speeding up roughly the way it already goes (within ~27°: cos² ≥ 0.8); a bigger turn is a turn, at the braking rate (a quarter turn at a run: 0.25 s, was 0.45 s)
      let rate = vv === 0 || (dot > 0 && tt >= vv && fxMul(dot, dot) * 5 >= fxMul(vv, tt) * 4) ? GROUND_ACCEL : GROUND_BRAKE;
      if (!grounded && MODO[e] !== MODO_VOLANDO) rate = fxMul(rate, AIR_CONTROL);
      if (dist <= rate) { vx = tx; vz = tz; }
      else { vx += fxDiv(fxMul(dvx, rate), dist); vz += fxDiv(fxMul(dvz, rate), dist); }
    }
    // H2 historia 3: EMPUJAR's impulse adds to the body's move and decays by 1/8 every tick it is applied
    // (an exact integer step that ends in exactly 0: ~0.4 s to all but stop, about 4 s to nothing); it slides along the same walls the body does.
    const nx = fxClamp(X[e] + (congelado ? 0 : vx) + IX[e], -BOUND, BOUND), nz = fxClamp(Z[e] + (congelado ? 0 : vz) + IZ[e], -BOUND, BOUND);
    if (!geo || !blocked(s, nx, Y[e], nz)) { X[e] = nx; Z[e] = nz; }
    else if (nx !== X[e] && !blocked(s, nx, Y[e], Z[e])) X[e] = nx;   // U10/M6 h6: slide along a wall or a too-steep triangle
    else if (nz !== Z[e] && !blocked(s, X[e], Y[e], nz)) Z[e] = nz;
    else { // straight into it: go as far as it lets you (no gap left in front of a wall; the front reaches the next step)
      const x0 = X[e], z0 = Z[e], dx = nx - x0, dz = nz - z0;
      let libre = 0, tope = FX_ONE;
      for (let k = 0; k < CONTACTO_PASOS; k++) {
        const mitad = (libre + tope) >> 1;
        if (blocked(s, x0 + fxMul(dx, mitad), Y[e], z0 + fxMul(dz, mitad))) tope = mitad; else libre = mitad;
      }
      X[e] = x0 + fxMul(dx, libre); Z[e] = z0 + fxMul(dz, libre);
    }
    if (!congelado && X[e] !== nx) vx = 0; // a wall (or a too-steep triangle) takes the speed it stopped
    if (!congelado && Z[e] !== nz) vz = 0;
    VX[e] = vx; VZ[e] = vz;
    IX[e] = decaer(IX[e]); IZ[e] = decaer(IZ[e]);
    // vertical: H2 historia 4 — flying has no gravity; SALTAR climbs, BAJAR (additive button) descends, both at
    // walk/run speed, Hyperfy-style; a ceiling stops the climb and the floor the descent. Otherwise J2 as before: jump
    // from the ground, or the one jump in the air, then gravity, then a ceiling stops the rise and the ground the fall
    // (frozen: gravity still runs, so someone caught in the air falls).
    if (MODO[e] === MODO_VOLANDO) {
      const vst = buttons & BTN_RUN ? s.pasoCorrer : s.paso;
      let y = Y[e];
      if (buttons & BTN_JUMP) y += vst;
      if (buttons & BTN_BAJAR) y -= vst;
      if (geo && y > Y[e]) { const c = techo(s, X[e], Y[e], Z[e], y - Y[e]); if (c !== null && y + BODY_HEIGHT > c) y = c - BODY_HEIGHT; }
      if (geo && y < Y[e]) { const g = groundHeight(X[e], Z[e], s, Y[e]); if (y < g) y = g > Y[e] ? Y[e] : g; }
      Y[e] = fxClamp(y, -Y_BOUND, Y_BOUND); VY[e] = 0; AIR[e] = 0; BUF[e] = 0;
      continue;
    }
    const ground = geo ? groundHeight(X[e], Z[e], s, Y[e]) : 0;
    let y = Y[e], vy = VY[e], air = AIR[e];
    let buf = MODO[e] === MODO_QUIETO ? BUF[e] : (buttons & BTN_JUMP ? JUMP_BUFFER + 1 : BUF[e]);
    if (onGround && ground < y && y - ground <= SNAP_DOWN) y = ground; // N1b: down a step, still on the ground
    // sim 5: standing refills the coyote ticks; they run down only while falling off an edge (a jump empties them)
    let cy = CY[e];
    if (y <= ground) cy = COYOTE_TICKS;
    if (buf > 0) {
      buf--;
      if (y <= ground) { vy = JUMP_V; buf = 0; cy = 0; }
      else if (cy > 0 && air === 0) { vy = JUMP_V; buf = 0; cy = 0; }   // coyote: a ground jump a moment after the edge (the air jump stays)
      else if (air === 0) { vy = AIR_JUMP_V; air = 1; buf = 0; }
    }
    if (y > ground && cy > 0) cy--;
    const grav = vy > 0 && buttons & BTN_JUMP_RELEASED ? GRAVITY * JUMP_CUT_GRAVITY : GRAVITY; // sim 5: let go of jump while rising: cut the rise
    let vy1 = vy - grav < -FALL_MAX ? -FALL_MAX : vy - grav;
    const antes = y;
    y += (vy + vy1) >> 1; // the exact parabola for constant gravity: mean of the speeds before and after
    if (geo && y > antes) { // rising: the head stops at a ceiling and the fall starts there (never through it, onto its top)
      const c = techo(s, X[e], antes, Z[e], y - antes);
      if (c !== null && y + BODY_HEIGHT > c) { y = c - BODY_HEIGHT < antes ? antes : c - BODY_HEIGHT; if (vy1 > 0) vy1 = 0; }
    }
    vy = vy1;
    if (y <= ground) { y = ground; vy = 0; air = 0; }
    Y[e] = y; VY[e] = vy; AIR[e] = air; BUF[e] = buf; CY[e] = y <= ground ? COYOTE_TICKS : cy;
    // H2 historia 2: the countdown is spent by applied INPUTS, not server ticks, so a client that predicts from
    // the same inputs decounts identically.
    if (MODO[e] === MODO_QUIETO) { CNT[e]--; if (CNT[e] <= 0) { CNT[e] = 0; MODO[e] = MODO_PIE; } }
  }
  s.tick++;
}

/** Canonical bytes of the whole state: tick, rng, every column of every live entity and, only for entities with
 * some H2 or sim 5 state (`modo`, an impulse or a horizontal velocity: all 0 for a body standing still with no order ever
 * given), a tail `[id, modo, cnt, ix, iz, vx, vz, cy]` per such entity: a world of avatars that never moved gives the same
 * bytes as a plain record, and a run is bit-for-bit repeatable either way. */
export function snapshot(s: SimState): Uint8Array {
  const ids = s.world.query();
  const PER = 9, PER_EXTRA = 8;
  const MODO = s.mo.cols.modo, CNT = s.mo.cols.cnt, IX = s.mo.cols.ix, IZ = s.mo.cols.iz, VX = s.mo.cols.vx, VZ = s.mo.cols.vz, CY = s.mo.cols.cy;
  const extra = ids.filter((id) => MODO[id] !== 0 || IX[id] !== 0 || IZ[id] !== 0 || VX[id] !== 0 || VZ[id] !== 0 || CY[id] !== 0);
  const buf = new Int32Array(2 + ids.length * PER + extra.length * PER_EXTRA);
  buf[0] = s.tick; buf[1] = s.rng[0] | 0;
  let o = 2;
  for (const id of ids) {
    buf[o++] = id;
    buf[o++] = s.world.generation[id];
    buf[o++] = s.av.has[id] ? s.av.cols.owner[id] : -1;
    buf[o++] = s.tf.cols.x[id];
    buf[o++] = s.tf.cols.z[id];
    buf[o++] = s.tf.cols.y[id];   // J2
    buf[o++] = s.mo.cols.vy[id];  // J2
    buf[o++] = s.mo.cols.air[id]; // J2
    buf[o++] = s.mo.cols.buf[id]; // J2
  }
  for (const id of extra) {
    buf[o++] = id; buf[o++] = MODO[id]; buf[o++] = CNT[id]; buf[o++] = IX[id]; buf[o++] = IZ[id]; buf[o++] = VX[id]; buf[o++] = VZ[id]; buf[o++] = CY[id];
  }
  return new Uint8Array(buf.buffer);
}

/** The state fingerprint for this tick. A desync names the tick where it started. */
export const stateHash = (s: SimState): number => fnv1a(snapshot(s));

// ---- Replay: initial seed + per-tick inputs reproduces the run exactly ----
export type Recording = { seed: number; capacity: number; spawns: number[]; ticks: Int32Array[];
  /** D-045: the orders of each tick (same index as `ticks`; none or empty = no order that tick). */
  orders?: (Int32Array | undefined)[] };

export function replay(r: Recording): number[] {
  const s = createSim(r.capacity, r.seed);
  for (const owner of r.spawns) spawnAvatar(s, owner);
  const hashes: number[] = [];
  r.ticks.forEach((inputs, t) => { step(s, inputs, r.orders?.[t] ?? NO_ORDERS); hashes.push(stateHash(s)); });
  return hashes;
}

// ---- Reference run: the same recording replayed in the browser and in Node must give the same
// fingerprint (the hash of all 10,000 per-tick hashes). Little-endian byte order is assumed; every
// target platform (x86-64, ARM64 phones and headsets) is little-endian.
export const REFERENCE = { seed: 1234, ticks: 10000, n: 20 };

export function referenceRecording(seed: number, ticks: number, n: number): Recording {
  const r = new Uint32Array([(seed ^ 0xabcdef) >>> 0]);
  const rec: Recording = { seed, capacity: n + 1, spawns: Array.from({ length: n }, (_, i) => i), ticks: [] };
  for (let t = 0; t < ticks; t++) {
    const inp = new Int32Array(n * INPUT_STRIDE);
    for (let e = 0; e < n; e++) {
      const o = e * INPUT_STRIDE;
      inp[o] = e; inp[o + 1] = (rngNext(r) % 255) - 127; inp[o + 2] = (rngNext(r) % 255) - 127;
      const b = rngNext(r); // J2: a jump press 1 tick in 16 (so double jumps and buffered presses happen), running half the time
      inp[o + 3] = ((b & 15) === 0 ? BTN_JUMP : 0) | ((b >>> 4) & 1 ? BTN_RUN : 0);
    }
    rec.ticks.push(inp);
  }
  return rec;
}

export const replayFingerprint = (r: Recording): number => fnv1a(new Uint8Array(new Uint32Array(replay(r)).buffer));
