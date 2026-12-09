// vat-normals (A3): a unit normal packed into ONE float32 so the vertex animation texture (crowd.ts) can carry a
// normal per vertex per frame inside the texel it already has (the `w` of the position texel, which used to hold a
// constant 1). Zero extra memory, zero extra texture reads: the shader that reads the position reads the normal.
//
// Packing: octahedral map (a unit vector -> two numbers in -1..1), each number kept in 12 bits (0..4095), joined as
// `qu * 4096 + qv`. The result is an integer below 2^24, which a float32 holds exactly, and which the GPU can split
// again with `floor(w / 4096)` (a division by a power of two is exact). Worst angular error of the 12-bit grid: about
// 0.05 degrees, far below what lighting can show. Pure: no three.js, no DOM (tested in test/vat-normales.test.ts).

const RANGE = 4095; // 12 bits: 0..4095
const BASE = 4096;

/** Pack a (not necessarily unit) normal into one float32-exact integer in [0, 2^24). A zero vector packs as straight up. */
export function packNormal(x: number, y: number, z: number): number {
  const l1 = Math.abs(x) + Math.abs(y) + Math.abs(z);
  if (!(l1 > 0) || !Number.isFinite(l1)) return packNormal(0, 1, 0);
  let u = x / l1, v = y / l1;
  if (z < 0) { // fold the lower hemisphere over the diagonals
    const fu = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1), fv = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1);
    u = fu; v = fv;
  }
  const qu = Math.min(RANGE, Math.max(0, Math.round((u * 0.5 + 0.5) * RANGE)));
  const qv = Math.min(RANGE, Math.max(0, Math.round((v * 0.5 + 0.5) * RANGE)));
  return qu * BASE + qv;
}

/** The CPU twin of the shader's decode (crowd.ts `decodeNormalTsl`): a unit normal back from a packed number. */
export function unpackNormal(w: number): [number, number, number] {
  const qu = Math.floor(w / BASE), qv = w - qu * BASE;
  const u = (qu / RANGE) * 2 - 1, v = (qv / RANGE) * 2 - 1;
  const z = 1 - Math.abs(u) - Math.abs(v);
  let x = u, y = v;
  if (z < 0) { x = (1 - Math.abs(v)) * Math.sign(u); y = (1 - Math.abs(u)) * Math.sign(v); }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Bytes of the baked texture: one RGBA float32 texel (16 bytes) per vertex per frame. The normal rides inside it. */
export function vatBytes(width: number, rows: number, frames: number): { texture: number; ifNormalsWereASecondFloatTexture: number; ifNormalsWereASecondByteTexture: number } {
  const texels = width * rows * frames;
  const texture = texels * 16;
  return { texture, ifNormalsWereASecondFloatTexture: texture * 2, ifNormalsWereASecondByteTexture: texture + texels * 4 };
}
