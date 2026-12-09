# Determinism contract

**Deterministic (same bits on every machine):** everything in `packages/sim`: tick counter, RNG
state, entity allocation, Transform columns (x, y, z), Motion columns (vertical speed, air jump, jump
buffer), the state fingerprint (`stateHash`, FNV-1a 32 over the canonical snapshot bytes).

**How:** Q16.16 fixed point (`fxMul` is exact, tested against BigInt), integer RNG (mulberry32 on a
`Uint32Array` inside the state), ascending-id iteration, inputs re-sorted by entity inside `step`.
Constants that come from decimals (`fx(0.05)`, `fx(1.5)`) are rounded once from exact binary products;
the jump speed is an integer square root (`fxSqrt`), never `Math.sqrt` in a decision.

**One input = one step of that avatar (J2).** An avatar advances only when one of its inputs is applied:
the horizontal move AND gravity. A tick in which the server got nothing from a player leaves that avatar
exactly where it was (mid-air included), so the player's prediction — one local step per input sent —
stays exact however the network bunches or delays inputs. Ground height comes from one function,
`groundHeight(x, z)` (0 everywhere for now): M6 replaces it.

**Format versions.** The sim format is the layout of the state and of the inputs `[entity, mx, mz,
buttons]` (`INPUT_STRIDE` 4); the wire format is `WIRE_FORMAT` in `net` (sent at the end of WELCOME).

| Version | Since | Reference fingerprint (`REFERENCE`: seed 1234, 10,000 ticks, 20 avatars) |
|---|---|---|
| sim 1 · wire 1 | PP0 | `fa94375e` (x, z only) |
| sim 2 · wire 2 | J2 | `93b192c8` (height, vertical speed, jump in the air, jump buffer, running; the reference run presses jump 1 tick in 16 and runs half the time) |
| sim 5 · wire 3 | movement feel | `e6b3a1ce` (steps 1-4: the jump in the air is 75 % of the ground jump (two jumps reach ~2.3 m, were 3 m); coyote ticks `cy` after walking off an edge, and the body has its own horizontal velocity `vx`, `vz` and reaches the stick's speed by ground acceleration/braking, half of it in the air; the own SNAPSHOT part grows 10 bytes: `vx`, `vz`, movement counters) |
| sim 6 · wire 3 | a real walk | `fa118f02` (the house walk is 1.6 m/s, was 3: `SPEED` only; the run stays 6 m/s; same layout, same wire format, the reference run walks half the time so its fingerprint moves) |
| sim 7 · wire 3 | the push dies out | `fa118f02` (unchanged: the reference run never pushes. A push now decays to exactly 0 from either sign; before, a positive one kept up to 7 units of speed for ever and the avatar drifted on; a recording that contains a push replays differently) |
| sim 7 · wire 4 | the dash is predicted | `fa118f02` (unchanged) (the owner's snapshot ends with the push still alive, `ix` 4 · `iz` 4, behind flags bit 4, only while it is not 0: the prediction restarts from the server's exact state. Snapshots without a push are byte for byte what they were; a page of wire 3 and a server of wire 4 do not talk) |
| sim 8 · wire 4 | a brisk walk | `a6ed6a7b` (the house walk is 2 m/s, was 1.6: `SPEED` only; the run stays 6 m/s; same layout, same wire format; the reference run walks a quarter of the time faster, so its fingerprint moves) |
| sim 9 · wire 4 | a turn is a turn | `6b1ef57c` (a turn of more than ~27° between the body's velocity and the stick's uses the braking rate (40 m/s²), not the starting one (20 m/s²): a quarter turn at a run takes 0.25 s, was 0.45 s. Straight lines, starts and stops are untouched; the reference run turns often, so its fingerprint moves) |
The fingerprint is pinned in `test/engine.test.ts` and `test/server.test.ts` (`/health`).

**World geometry (M6):** solid boxes (`solids`) and the collision mesh (`mesh`, an integer BVH in
`packages/sim/src/bvh.ts` built from triangles quantized to 1/64 m) are NOT in the state fingerprint: both sides
build them from the same shared state and the same GLB, and `bvhFingerprint` (FNV-1a over the flat tree) checks
they built the same tree. The ray (`rayBvh`, Möller–Trumbore on integers, one IEEE division for `t`) gives the same
hit on every engine; `test/bvh.test.ts` compares Node and Chromium. The reference run has no solids and no mesh, so
neither is ever consulted there and its fingerprint stands.

**Not deterministic, and allowed to be:** the area of interest in `net` (decides what is SENT, never
game state), timing measurements in `cli`, anything a renderer does. These must never write into
the sim state.

**Coming (PP1–PP2):** browser vs Node identical fingerprints over 10,000 ticks; deterministic
physics (Rapier deterministic build) with its own documented list of non-deterministic surfaces.
