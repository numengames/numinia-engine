// tools/aclarar-avatar.ts — a house avatar whose colour texture is too dark is lifted, once, in the file.
//
// Why: the plaza draws avatars as Lambert (cheap on phones) under physically scaled lights, so a pixel comes out at about
// albedo × light / π. The default avatar's texture has a median of 38/255 (linear 0.02): in a world whose sun is behind a
// wall, or whose ambient light is low, it drew as a black silhouette. The material conversion is faithful (colour and
// sRGB map kept, tested in test/avatares-material.test.ts); the cause is the picture, so the picture is what changes:
// a gamma curve on the sRGB values, shadows lifted most, highlights least, alpha untouched. The result is stored as WebP at
// quality 92 (lossless was 466 kB for a 205 kB file: the lift turns smooth dark gradients into noise a lossless coder cannot
// squeeze), checked after decoding: mean error ≤ 2/255.
// It costs nothing at run time (same file kind, same size class). The other half of the fix, the self-light for worlds with little
// ambient light, is packages/render/src/avatar-material.ts: a lifted picture alone is still black where the light is ~0.
//
// Surgical like tools/aligerar-activos.ts: nodes, meshes, materials, accessors and every extension keep their index and
// JSON; only the image bytes change (the VRM licence block is untouched). Running it twice does nothing: a texture that
// is already bright enough is skipped.
//
// Usage: node tools/aclarar-avatar.ts [files…]   (default: the house default avatar)
//        then: node tools/avatares-catalogo.ts   (the new sha256 + bytes into catalogo.json)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { partirGlb, juntarGlb } from "./aligerar-activos.ts";

/** Median luminance (0–255, sRGB values, Rec. 709 weights) an avatar texture should reach: dark robes still read as dark. */
export const OBJETIVO = 85;
/** Below this median the texture is lifted. The default avatar was 38; the brightest house avatars are above 120. */
export const MEDIANA_MIN = 60;
/** WebP quality of the lifted texture, and the mean error (0–255) the written file may differ from the lifted pixels by. */
export const CALIDAD = 92;
export const ERROR_MEDIO_MAX = 2;
/** The curve never goes harder than this exponent (0.4 would turn black greyish-white). */
export const GAMMA_MIN = 0.4;

const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Median luminance of the opaque pixels of an RGBA picture (0–255). */
export function medianaLuz(rgba: Uint8ClampedArray | Uint8Array): number {
  const cuenta = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] > 0) { cuenta[Math.min(255, Math.round(lum(rgba[i], rgba[i + 1], rgba[i + 2])))]++; n++; }
  if (!n) return 255;
  let acumulado = 0;
  for (let v = 0; v < 256; v++) { acumulado += cuenta[v]; if (acumulado * 2 >= n) return v; }
  return 255;
}

/** The exponent that takes `mediana` to OBJETIVO (1 = leave it as it is). */
export function gammaPara(mediana: number): number {
  if (mediana >= MEDIANA_MIN || mediana <= 0) return 1;
  return Math.max(GAMMA_MIN, Math.log(OBJETIVO / 255) / Math.log(mediana / 255));
}

/** A copy of the RGBA picture with out = 255 × (in/255)^gamma on R, G and B (alpha as it is). */
export function aclarar(rgba: Uint8ClampedArray | Uint8Array, gamma: number): Uint8Array {
  const tabla = new Uint8Array(256);
  for (let v = 0; v < 256; v++) tabla[v] = Math.round(255 * Math.pow(v / 255, gamma));
  const out = new Uint8Array(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) { out[i] = tabla[rgba[i]]; out[i + 1] = tabla[rgba[i + 1]]; out[i + 2] = tabla[rgba[i + 2]]; out[i + 3] = rgba[i + 3]; }
  return out;
}

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const MESHOPT = "EXT_meshopt_compression";
const wasm = (m: string) => readFileSync(fileURLToPath(import.meta.resolve(m)));
type Img = { data: Uint8ClampedArray; width: number; height: number };
let codecs: Promise<{ dec: (b: ArrayBuffer) => Promise<Img>; enc: (i: Img) => Promise<ArrayBuffer> }> | null = null;
const cargar = () => (codecs ??= (async () => {
  const [enc, dec] = await Promise.all([import("@jsquash/webp/encode.js"), import("@jsquash/webp/decode.js")]);
  let simd = true;
  try { await enc.init(new WebAssembly.Module(wasm("@jsquash/webp/codec/enc/webp_enc_simd.wasm"))); } catch { simd = false; }
  if (!simd) await enc.init(new WebAssembly.Module(wasm("@jsquash/webp/codec/enc/webp_enc.wasm")));
  await dec.init(new WebAssembly.Module(wasm("@jsquash/webp/codec/dec/webp_dec.wasm")));
  return { dec: (b: ArrayBuffer) => dec.default(b) as Promise<Img>, enc: (i: Img) => enc.default(i as never, { lossless: 0, quality: CALIDAD, method: 4 }) };
})());

/** The bytes of the first image of a .vrm/.glb (its colour texture) and the bufferView that holds them. */
function primeraImagen(json: Json, bin: Uint8Array): { vista: number; bytes: Uint8Array; mime: string } | null {
  const im = (json.images ?? [])[0];
  if (!im || im.bufferView === undefined) return null;
  const bv = json.bufferViews[im.bufferView];
  if (bv.extensions?.[MESHOPT] || (bv.buffer ?? 0) !== 0) return null;
  return { vista: im.bufferView, bytes: bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength), mime: im.mimeType };
}

/** The decoded colour texture of a house avatar (WebP only: what the house files hold), or null. */
export async function texturaDe(vrm: Uint8Array): Promise<Img | null> {
  const { json, bin } = partirGlb(vrm);
  const t = primeraImagen(json, bin);
  if (!t || t.mime !== "image/webp") return null;
  return (await cargar()).dec(t.bytes.slice().buffer);
}

export type Informe = { antes: number; despues: number; medianaAntes: number; medianaDespues: number; gamma: number; motivo?: string };

/** The avatar with its texture lifted, or null + why it stays. The picture is the only thing that changes. */
export async function aclararAvatar(bytes: Uint8Array): Promise<{ bytes: Uint8Array | null; informe: Informe }> {
  const inf: Informe = { antes: bytes.length, despues: bytes.length, medianaAntes: 0, medianaDespues: 0, gamma: 1 };
  const no = (motivo: string) => ({ bytes: null, informe: { ...inf, motivo } });
  const { json, bin } = partirGlb(bytes);
  const t = primeraImagen(json, bin);
  if (!t) return no("no tiene textura en el .glb");
  if (t.mime !== "image/webp") return no("la textura no es WebP (corre antes tools/aligerar-activos.ts)");
  const c = await cargar();
  const img = await c.dec(t.bytes.slice().buffer);
  inf.medianaAntes = medianaLuz(img.data);
  inf.gamma = gammaPara(inf.medianaAntes);
  if (inf.gamma === 1) return no(`ya es clara (mediana ${inf.medianaAntes} ≥ ${MEDIANA_MIN})`);
  const nueva = aclarar(img.data, inf.gamma);
  const webp = new Uint8Array(await c.enc({ data: new Uint8ClampedArray(nueva.buffer), width: img.width, height: img.height }));
  const back = await c.dec(webp.slice().buffer);
  if (back.width !== img.width || back.height !== img.height) return no("el WebP no sale del mismo tamaño");
  let suma = 0, n = 0; for (let i = 0; i < nueva.length; i += 4) for (let k = 0; k < 3; k++) { suma += Math.abs(back.data[i + k] - nueva[i + k]); n++; }
  if (suma / n > ERROR_MEDIO_MAX) return no(`el WebP se aparta ${(suma / n).toFixed(2)}/255 de la textura aclarada`);
  inf.medianaDespues = medianaLuz(back.data);

  // New BIN: every range the file keeps in buffer 0 (plain views and meshopt payloads) in its old order, the picture's replaced.
  const rangos: { v: number; ext: boolean; o: number; n: number }[] = [];
  json.bufferViews.forEach((bv: Json, v: number) => {
    const m = bv.extensions?.[MESHOPT];
    if (m) { if (m.buffer === 0) rangos.push({ v, ext: true, o: m.byteOffset ?? 0, n: m.byteLength }); }
    else if ((bv.buffer ?? 0) === 0) rangos.push({ v, ext: false, o: bv.byteOffset ?? 0, n: bv.byteLength });
  });
  rangos.sort((a, b) => a.o - b.o);
  const trozos: Uint8Array[] = [];
  let largo = 0;
  for (const r of rangos) {
    const datos = r.v === t.vista && !r.ext ? webp : bin.subarray(r.o, r.o + r.n);
    const bv = json.bufferViews[r.v];
    if (r.ext) bv.extensions[MESHOPT].byteOffset = largo; else { bv.byteOffset = largo; bv.byteLength = datos.length; }
    trozos.push(datos); largo += datos.length;
    const p = (4 - (largo % 4)) % 4; if (p) { trozos.push(new Uint8Array(p)); largo += p; }
  }
  json.buffers[0].byteLength = largo;
  const nuevoBin = new Uint8Array(largo);
  let o = 0; for (const x of trozos) { nuevoBin.set(x, o); o += x.length; }
  const out = juntarGlb(json, nuevoBin);

  // The check, on the bytes written: the JSON differs only in storage (offsets, lengths), the picture is the lifted one,
  // and every other bufferView holds the very same bytes as before.
  const leido = partirGlb(out);
  const sinAlmacen = (j: Json) => { const k = structuredClone(j); for (const bv of k.bufferViews ?? []) { delete bv.byteOffset; delete bv.byteLength; if (bv.extensions?.[MESHOPT]) { delete bv.extensions[MESHOPT].byteOffset; delete bv.extensions[MESHOPT].byteLength; } } for (const b of k.buffers ?? []) delete b.byteLength; return JSON.stringify(k); };
  if (sinAlmacen(leido.json) !== sinAlmacen(json) || sinAlmacen(json) !== sinAlmacen(partirGlb(bytes).json)) return no("el JSON cambió más allá del almacenamiento");
  const bytesDe = (j: Json, b: Uint8Array, v: number) => { const bv = j.bufferViews[v], m = bv.extensions?.[MESHOPT]; const [off, len] = m ? [m.byteOffset ?? 0, m.byteLength] : [bv.byteOffset ?? 0, bv.byteLength]; return b.subarray(off, off + len); };
  const orig = partirGlb(bytes);
  for (let v = 0; v < orig.json.bufferViews.length; v++) {
    if (v === t.vista) continue;
    const x = bytesDe(orig.json, orig.bin, v), y = bytesDe(leido.json, leido.bin, v);
    if (x.length !== y.length || x.some((b, i) => b !== y[i])) return no(`la vista ${v} cambió`);
  }
  const l = await texturaDe(out);
  if (!l || l.data.some((v, i) => v !== back.data[i])) return no("la textura leída del fichero no es la que se escribió");
  inf.despues = out.length;
  return { bytes: out, informe: inf };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ROOT = fileURLToPath(new URL("..", import.meta.url));
  const files = process.argv.slice(2).length ? process.argv.slice(2) : [join(ROOT, "activos/avatares/Nomad_for_The_Oracles.vrm")];
  for (const f of files) {
    const b = new Uint8Array(readFileSync(f));
    const r = await aclararAvatar(b), i = r.informe;
    if (r.bytes) writeFileSync(f, r.bytes);
    console.log(`${f.replace(ROOT, "")}: ${r.bytes ? `mediana ${i.medianaAntes} → ${i.medianaDespues} (gamma ${i.gamma.toFixed(3)}), ${i.antes} → ${i.despues} B` : `se queda: ${i.motivo}`}`);
  }
}
