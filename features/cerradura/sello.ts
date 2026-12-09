// cerradura — how a code lock keeps its code: never in clear. A world's `datos/cerradura.json` travels in the world zip, so what
// it holds must not be the digits. We keep a salted, iterated SHA-256 of the code («sello»): `s1$<rounds>$<salt hex>$<hash hex>`.
// Features may not import node:crypto, so SHA-256 is written here (pure, synchronous: an intent handler cannot await) and the
// test checks it against node:crypto. Honest limit: a 3 to 8 digit code has at most 10^8 values, so whoever holds the zip could
// still try them all offline; the seal keeps the code out of plain sight (and costs that attacker `RONDAS` hashes per try),
// it does not make a short code strong. The online guard (INTENTOS_MAX / ESPERA_MS) is what stops guessing through the page.
export const RONDAS = 5000;
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 of `datos` (FIPS 180-4). */
export function sha256(datos: Uint8Array): Uint8Array {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const n = datos.length, total = ((n + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(total);
  m.set(datos); m[n] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor((n * 8) / 0x100000000)); dv.setUint32(total - 4, (n * 8) >>> 0);
  const w = new Uint32Array(64);
  const rotr = (x: number, k: number) => (x >>> k) | (x << (32 - k));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  const out = new Uint8Array(32), ov = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]);
  return out;
}

const HEX = "0123456789abcdef";
const aHex = (b: Uint8Array): string => { let s = ""; for (const x of b) s += HEX[x >> 4] + HEX[x & 15]; return s; };
const deHex = (s: string): Uint8Array | null => {
  if (!/^(?:[0-9a-f]{2})+$/.test(s)) return null;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
};
const unir = (a: Uint8Array, b: Uint8Array): Uint8Array => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

function derivar(codigo: string, sal: Uint8Array, rondas: number): Uint8Array {
  const c = new TextEncoder().encode(codigo);
  let h = sha256(unir(sal, c));
  for (let i = 1; i < rondas; i++) h = sha256(unir(h, sal));
  return h;
}

/** 16 random bytes from the system's random source (crypto.getRandomValues). */
export const salAzar = (): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(16));

/** The seal of `codigo` with a fresh salt (per lock, per `poner`). Tests pass their own `sal`. */
export function sellar(codigo: string, sal: Uint8Array = salAzar(), rondas: number = RONDAS): string {
  return `s1$${rondas}$${aHex(sal)}$${aHex(derivar(codigo, sal, rondas))}`;
}

/** Is `valor` (whatever the store holds) a seal this module wrote? */
export const esSello = (valor: unknown): valor is string => typeof valor === "string" && /^s1\$[0-9]{1,6}\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(valor);

/** Does `codigo` match `sello`? Compares the whole hash whatever the first difference is (no early exit). Never throws. */
export function coincide(codigo: string, sello: unknown): boolean {
  if (!esSello(sello)) return false;
  const [, rondas, sal, hash] = sello.split("$");
  const s = deHex(sal), esperado = deHex(hash), n = Number(rondas);
  if (!s || !esperado || !(n >= 1)) return false;
  const h = derivar(codigo, s, n);
  let dif = h.length ^ esperado.length;
  for (let i = 0; i < esperado.length; i++) dif |= (h[i] ?? 0) ^ esperado[i];
  return dif === 0;
}
