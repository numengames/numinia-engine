// tools/vrma/bvh-a-vrma.mjs — a walking stretch of a BVH capture as an in-place, seamless-loop .vrma (VRMC_vrm_animation 1.0) for this engine.
// No browser, no GPU: plain forward kinematics (`bvh.mjs`) and a hand-written GLB. Never hand-edit the result: rerun this.
//
// Usage: nice -n 19 node tools/vrma/bvh-a-vrma.mjs --bvh <file.bvh> --desde <frame> --hasta <frame> --nombre <clip> --origen "<where it comes from>" \
//          [--licencia CC-BY-4.0] [--credito "<credit line>"] [--fuente <url>] [--out activos/animaciones] [--sin-escribir]
//   --desde/--hasta   the straight stretch of the capture to take the cycle from (frames of the file); the best loop inside it is found by itself
//   --sin-escribir    only measure and print the choice (no file written)
//
// What it does, in order:
//   1. the gait period (autocorrelation of the two ankle heights) and the travel of the body (a moving average over one period) taken OUT of the
//      hips, so the loop walks in place and keeps only the sway of the pelvis;
//   2. the loop: the pair of frames one period apart whose pose (every joint, the hips height and tilt) and velocity match best; what is left of
//      the mismatch is spread evenly over the loop, so the last frame equals the first;
//   3. the retarget to the VRM 1.0 humanoid: the capture's rest pose is a T-pose with +X = the character's left, +Y up, +Z forward (the frame of
//      VRM 1.0), so each bone's world rotation change from rest is made local to its nearest humanoid parent, exactly as `convertir.js` does for the
//      FBX of the house animations; the fingers (not captured) keep the relaxed hand of `andar.vrma`;
//   4. the floor: the whole clip is lowered so that the lowest toe of the loop touches y = 0.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { leerBvh, rotacionLocal, posicionRaiz, indice } from "./bvh.mjs";

const RAIZ = fileURLToPath(new URL("../..", import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FPS = 30;
const RAD = Math.PI / 180;

// the capture's joints → VRM 1.0 humanoid bones (a capture joint with no entry is folded into the bone below it)
const MAPA = { Hips: "hips", Chest: "spine", Chest2: "chest", Chest3: "upperChest", Neck: "neck", Head: "head" };
for (const [s, S] of [["Left", "left"], ["Right", "right"]]) {
  Object.assign(MAPA, { [`${s}Collar`]: `${S}Shoulder`, [`${s}Shoulder`]: `${S}UpperArm`, [`${s}Elbow`]: `${S}LowerArm`, [`${s}Wrist`]: `${S}Hand`,
    [`${s}Hip`]: `${S}UpperLeg`, [`${s}Knee`]: `${S}LowerLeg`, [`${s}Ankle`]: `${S}Foot`, [`${s}Toe`]: `${S}Toes` });
}
// the order the nodes are written in, and each bone's parent (VRM humanoid hierarchy)
const PADRE = { hips: null, spine: "hips", chest: "spine", upperChest: "chest", neck: "upperChest", head: "neck" };
for (const S of ["left", "right"]) {
  Object.assign(PADRE, { [`${S}Shoulder`]: "upperChest", [`${S}UpperArm`]: `${S}Shoulder`, [`${S}LowerArm`]: `${S}UpperArm`, [`${S}Hand`]: `${S}LowerArm`,
    [`${S}UpperLeg`]: "hips", [`${S}LowerLeg`]: `${S}UpperLeg`, [`${S}Foot`]: `${S}LowerLeg`, [`${S}Toes`]: `${S}Foot` });
}

const suma = (a) => a.reduce((x, y) => x + y, 0);
const mediaMovil = (a, w) => a.map((_, i) => { const lo = Math.max(0, i - (w >> 1)), hi = Math.min(a.length - 1, i + (w >> 1)); let s = 0; for (let k = lo; k <= hi; k++) s += a[k]; return s / (hi - lo + 1); });

/** Everything the loop search and the writer need, from a stretch of a capture. */
export function prepararCiclo(b, desde, hasta) {
  const n = hasta - desde + 1;
  const iPorNombre = Object.fromEntries(b.juntas.map((j, k) => [j.nombre, k]));
  const huesos = Object.keys(MAPA).map((nombre) => ({ nombre, k: iPorNombre[nombre], vrm: MAPA[nombre] }));
  for (const h of huesos) if (h.k === undefined) throw new Error(`the capture has no joint «${h.nombre}»`);
  // local rotations of the whole stretch, and the hips path
  const loc = huesos.map((h) => Array.from({ length: n }, (_, i) => rotacionLocal(b, h.k, desde + i)));
  const raiz = Array.from({ length: n }, (_, i) => posicionRaiz(b, desde + i));
  // world positions of the ankles and toes (for the period, the floor and the contact checks)
  const aNombres = ["LeftAnkle", "RightAnkle", "LeftToe", "RightToe"].map((x) => iPorNombre[x]);
  const alturas = aNombres.map(() => new Float64Array(n));
  const pos = [];
  for (let i = 0; i < n; i++) {
    const q = [], p = [];
    for (let j = 0; j < b.juntas.length; j++) {
      const ju = b.juntas[j], l = rotacionLocal(b, j, desde + i);
      if (ju.padre < 0) { q.push(l); p.push(raiz[i].clone()); continue; }
      q.push(q[ju.padre].clone().multiply(l));
      p.push(new THREE.Vector3(...ju.offset).applyQuaternion(q[ju.padre]).add(p[ju.padre]));
    }
    aNombres.forEach((k, m) => { alturas[m][i] = p[k].y; });
    pos.push({ q, p });
  }
  return { n, huesos, loc, raiz, alturas, iPorNombre, pos };
}

/** The gait period in frames: the lag (0.6–1.6 s) at which the difference of the two ankle heights best repeats itself. */
function periodo(ciclo, dt) {
  const s = Array.from({ length: ciclo.n }, (_, i) => ciclo.alturas[0][i] - ciclo.alturas[1][i]);
  const m = suma(s) / s.length, c = s.map((x) => x - m);
  let mejor = [0, -Infinity];
  for (let lag = Math.round(0.6 / dt); lag <= Math.round(1.6 / dt) && lag < ciclo.n / 2; lag++) {
    let r = 0; for (let i = 0; i + lag < c.length; i++) r += c[i] * c[i + lag];
    r /= c.length - lag;
    if (r > mejor[1]) mejor = [lag, r];
  }
  return mejor[0];
}

export function convertirCiclo(b, desde, hasta) {
  const ciclo = prepararCiclo(b, desde, hasta);
  const { n, huesos, loc, raiz } = ciclo;
  const dt = b.dt, T0 = periodo(ciclo, dt);
  // heading of the pelvis (yaw), smoothed over one period, and the smoothed path: both are the «travel» to take out
  const fw = new THREE.Vector3();
  const yaw = []; let prev = null, off = 0;
  for (let i = 0; i < n; i++) {
    fw.set(0, 0, 1).applyQuaternion(loc[0][i]);
    let a = Math.atan2(fw.x, fw.z);
    if (prev !== null) { while (a + off - prev > Math.PI) off -= 2 * Math.PI; while (a + off - prev < -Math.PI) off += 2 * Math.PI; }
    prev = a + off; yaw.push(prev);
  }
  const yawLento = mediaMovil(yaw, T0), cx = mediaMovil(raiz.map((p) => p.x), T0), cz = mediaMovil(raiz.map((p) => p.z), T0);
  // per frame: pelvis orientation with the slow heading removed, the sway of the hips (in the heading frame), hips height
  const ry = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  const q = huesos.map((h, k) => loc[k].map((x) => x.clone()));
  const bamboleo = [], alto = [];
  for (let i = 0; i < n; i++) {
    q[0][i] = ry(-yawLento[i]).multiply(loc[0][i]);
    const d = new THREE.Vector3(raiz[i].x - cx[i], 0, raiz[i].z - cz[i]).applyQuaternion(ry(-yawLento[i]));
    bamboleo.push([d.x, d.z]); alto.push(raiz[i].y);
  }
  // sign continuity
  for (const pista of q) for (let i = 1; i < n; i++) if (pista[i - 1].dot(pista[i]) < 0) { const x = pista[i]; x.set(-x.x, -x.y, -x.z, -x.w); }
  // the loop: the best pair of frames one period apart (even length, so it resamples to whole frames at 30 fps)
  const dist = (i, j) => {
    let s = 0;
    for (let k = 0; k < huesos.length; k++) { const a = q[k][i], c = q[k][j]; const dd = Math.min(1, Math.abs(a.dot(c))); s += 1 - dd; }
    const ya = (alto[i] - alto[j]) / 100, sx = bamboleo[i][0] - bamboleo[j][0], sz = bamboleo[i][1] - bamboleo[j][1];
    return s + 20 * ya * ya + 20 * ((sx * sx + sz * sz) / 1e4);
  };
  let mejor = null;
  const margen = T0;
  for (let L = T0 - (T0 % 2) - 6; L <= T0 + 6; L += 2) {
    for (let s = margen; s + L < n - margen; s++) {
      const c = dist(s, s + L) + 0.5 * (dist(s + 1, s + L + 1) - 0) + 0.5 * dist(s - 1, s + L - 1);
      if (!mejor || c < mejor.c) mejor = { c, s, L };
    }
  }
  const { s, L } = mejor;
  // closure: spread the end-to-start mismatch evenly over the loop (a rotation per joint, a height, a sway)
  const frames = L; // 60 fps frames in the loop; the closing frame is frame 0 again
  const rot = huesos.map((_, k) => {
    const salida = [];
    const fin = q[k][s + L], ini = q[k][s];
    const e = ini.clone().multiply(fin.clone().invert()); // fin · e⁻¹... the correction that takes fin onto ini
    for (let i = 0; i <= L; i++) {
      const t = i / L;
      const corr = new THREE.Quaternion().slerp(e, t); // grows from identity to the whole mismatch
      salida.push(corr.multiply(q[k][s + i]));
    }
    for (let i = 1; i <= L; i++) if (salida[i - 1].dot(salida[i]) < 0) { const x = salida[i]; x.set(-x.x, -x.y, -x.z, -x.w); }
    return salida;
  });
  const lin = (arr) => { const a0 = arr[s], a1 = arr[s + L]; return Array.from({ length: L + 1 }, (_, i) => arr[s + i] - (a1 - a0) * (i / L)); };
  const alt = lin(alto), bx = lin(bamboleo.map((v) => v[0])), bz = lin(bamboleo.map((v) => v[1]));
  // the body's travel speed over the loop (what the capture's walker did), m/s
  const viaje = Math.hypot(cx[s + L] - cx[s], cz[s + L] - cz[s]) / 100 / (L * dt);
  // the floor: the lowest toe over the loop (raw capture heights)
  const suelo = Math.min(...[2, 3].flatMap((m) => Array.from({ length: L + 1 }, (_, i) => ciclo.alturas[m][s + i])));
  return { huesos, rot, alt, bx, bz, L, s, T0, viaje, suelo, ciclo, costeCierre: mejor.c, dt };
}

// ---- writing the .vrma (a hand-made GLB) ----
const resample = (arr, N, L, interp) => Array.from({ length: N + 1 }, (_, k) => {
  const f = (k / N) * L, i = Math.min(L - 1, Math.floor(f)), t = f - i;
  return interp(arr[i], arr[i + 1], t);
});
const slerpQ = (a, c, t) => a.clone().slerp(c, t);
const lerp = (a, c, t) => a + (c - a) * t;

async function manoRelajada() {
  // the finger rotations and offsets of the house hand: the first frame of andar.vrma (the capture has no fingers)
  const buf = readFileSync(join(RAIZ, "activos/animaciones/andar.vrma"));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
  const json = gltf.parser.json, hb = json.extensions.VRMC_vrm_animation.humanoid.humanBones;
  const dedos = {};
  const clip = gltf.animations[0];
  for (const [bone, { node }] of Object.entries(hb)) {
    if (!/Thumb|Index|Middle|Ring|Little/.test(bone)) continue;
    const nombre = json.nodes[node].name;
    const pista = clip.tracks.find((t) => t.name === `${nombre}.quaternion`);
    const padreBone = Object.entries(hb).find(([, v]) => (json.nodes[v.node].children ?? []).includes(node))?.[0];
    dedos[bone] = { t: json.nodes[node].translation ?? [0, 0, 0], q: pista ? Array.from(pista.values.slice(0, 4)) : [0, 0, 0, 1], padre: padreBone };
  }
  return dedos;
}

export async function escribirVrma(res, nombre, dedos) {
  const { huesos, rot, alt, bx, bz, L, dt, suelo, ciclo } = res;
  const N = L / 2; // 60 fps → 30 fps
  const duracion = N / FPS;
  const tiempos = Float32Array.from({ length: N + 1 }, (_, k) => k / FPS);
  // rest skeleton: the capture's offsets (cm → m), zero rotations, folded onto the nearest mapped parent
  const b = ciclo.b;
  const reposo = {};
  {
    const p = [];
    for (let j = 0; j < b.juntas.length; j++) { const ju = b.juntas[j]; p.push(ju.padre < 0 ? new THREE.Vector3() : p[ju.padre].clone().add(new THREE.Vector3(...ju.offset))); }
    for (const [nom, vrm] of Object.entries(MAPA)) reposo[vrm] = p[ciclo.iPorNombre[nom]].clone();
  }
  const rest = {}; // humanoid bone → [x, y, z] metres relative to its parent
  const alturaCadera = (-Math.min(...[...Object.entries(reposo)].filter(([k]) => /Toes/.test(k)).map(([, v]) => v.y))) / 100;
  for (const vrm of Object.keys(PADRE)) {
    const p = reposo[vrm], pp = PADRE[vrm] ? reposo[PADRE[vrm]] : null;
    rest[vrm] = pp ? p.clone().sub(pp).multiplyScalar(0.01).toArray() : [0, alturaCadera, 0];
  }
  // nodes
  const orden = Object.keys(PADRE).concat(Object.keys(dedos));
  const idx = Object.fromEntries(orden.map((x, i) => [x, i]));
  const padreDe = (x) => (x in PADRE ? PADRE[x] : dedos[x].padre);
  const nodos = orden.map((x) => ({ name: x, translation: (x in PADRE ? rest[x] : dedos[x].t).map((v) => +v.toFixed(6)), children: orden.filter((y) => padreDe(y) === x).map((y) => idx[y]) }));
  for (const nd of nodos) if (!nd.children.length) delete nd.children;
  // data
  const trozos = []; let desplazamiento = 0;
  const vistas = [], accesores = [];
  const poner = (f32, tipo, compuesto, conRango) => {
    const bytes = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
    vistas.push({ buffer: 0, byteOffset: desplazamiento, byteLength: bytes.length });
    const a = { bufferView: vistas.length - 1, componentType: 5126, count: f32.length / compuesto, type: tipo };
    if (conRango) { a.min = [Math.min(...f32)]; a.max = [Math.max(...f32)]; }
    accesores.push(a); trozos.push(bytes); desplazamiento += bytes.length;
    return accesores.length - 1;
  };
  const tIn = poner(tiempos, "SCALAR", 1, true);
  const canales = [], muestreadores = [];
  const pistaRot = (nodo, valores) => { const o = poner(Float32Array.from(valores.flatMap((q) => [q.x, q.y, q.z, q.w])), "VEC4", 4, false); muestreadores.push({ input: tIn, output: o, interpolation: "LINEAR" }); canales.push({ sampler: muestreadores.length - 1, target: { node: nodo, path: "rotation" } }); };
  huesos.forEach((h, k) => pistaRot(idx[h.vrm], resample(rot[k], N, L, slerpQ)));
  // the fingers: the relaxed hand, two keys (start and end) so the loop is still a loop
  for (const [bone, d] of Object.entries(dedos)) {
    const q = new THREE.Quaternion(...d.q);
    const o = poner(Float32Array.from([...q.toArray(), ...q.toArray()]), "VEC4", 4, false);
    const ti = poner(Float32Array.from([0, duracion]), "SCALAR", 1, true);
    muestreadores.push({ input: ti, output: o, interpolation: "LINEAR" }); canales.push({ sampler: muestreadores.length - 1, target: { node: idx[bone], path: "rotation" } });
  }
  // hips: metres; x,z the sway, y the height with the lowest toe on y = 0
  const hx = resample(bx, N, L, lerp), hz = resample(bz, N, L, lerp), hy = resample(alt, N, L, lerp);
  const trans = Float32Array.from(hx.flatMap((x, k) => [x / 100, (hy[k] - suelo) / 100, hz[k] / 100]));
  const o = poner(trans, "VEC3", 3, false);
  muestreadores.push({ input: tIn, output: o, interpolation: "LINEAR" }); canales.push({ sampler: muestreadores.length - 1, target: { node: idx.hips, path: "translation" } });
  const humanBones = Object.fromEntries(orden.map((x) => [x, { node: idx[x] }]));
  const json = {
    asset: { version: "2.0", generator: "numinia-engine tools/vrma/bvh-a-vrma.mjs" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: nodos,
    animations: [{ name: nombre, channels: canales, samplers: muestreadores }],
    bufferViews: vistas, accessors: accesores, buffers: [{ byteLength: desplazamiento }],
    extensionsUsed: ["VRMC_vrm_animation"], extensions: { VRMC_vrm_animation: { specVersion: "1.0", humanoid: { humanBones } } },
  };
  const js = Buffer.from(JSON.stringify(json)); const pad = (4 - (js.length % 4)) % 4;
  const jsonChunk = Buffer.concat([js, Buffer.alloc(pad, 0x20)]);
  const bin = Buffer.concat(trozos); const binPad = (4 - (bin.length % 4)) % 4;
  const binChunk = Buffer.concat([bin, Buffer.alloc(binPad, 0)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const cab = Buffer.alloc(12); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(total, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(jsonChunk.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(binChunk.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  return { glb: Buffer.concat([cab, c1, jsonChunk, c2, binChunk]), duracion, frames: N + 1, pistas: canales.length, alturaCadera };
}

// ---- main ----
if (import.meta.url === `file://${process.argv[1]}`) {
  const bvh = arg("--bvh", null);
  if (!bvh) { console.error("usage: node tools/vrma/bvh-a-vrma.mjs --bvh <file.bvh> --desde <f> --hasta <f> --nombre <clip> --origen <text> [--licencia ..] [--credito ..] [--fuente ..] [--sin-escribir]"); process.exit(2); }
  const nombre = arg("--nombre", "andar-brioso");
  const desde = +arg("--desde", 0), hasta = +arg("--hasta", 0);
  const textoBvh = readFileSync(bvh, "utf8");
  const bvhSha = createHash("sha256").update(textoBvh).digest("hex");
  const b = leerBvh(textoBvh);
  const res = convertirCiclo(b, desde, hasta);
  res.ciclo.b = b;
  console.log(JSON.stringify({ periodoFrames: res.T0, desde: desde + res.s, largo: res.L, duracionS: +(res.L * res.dt).toFixed(3), viajeMs: +res.viaje.toFixed(3), costeCierre: +res.costeCierre.toFixed(4) }));
  if (process.argv.includes("--sin-escribir")) process.exit(0);
  const dedos = await manoRelajada();
  const out = await escribirVrma(res, nombre, dedos);
  const dir = join(RAIZ, arg("--out", "activos/animaciones"));
  writeFileSync(join(dir, `${nombre}.vrma`), out.glb);
  const sha = createHash("sha256").update(out.glb).digest("hex");
  const ruta = join(dir, "conversion.json");
  const conv = existsSync(ruta) ? JSON.parse(readFileSync(ruta, "utf8")) : { clips: {} };
  conv.clips[nombre] = {
    from: arg("--origen", bvh), duration: +out.duracion.toFixed(3), frames: out.frames, tracks: out.pistas, bytes: out.glb.length,
    speedMs: 0, speedPerHipHeight: 0, minToeY: 0, sha256: sha, // speed filled in by tools/vrma/medir-paso.mjs --escribir
    externo: { fuente: arg("--fuente", ""), licencia: arg("--licencia", ""), credito: arg("--credito", ""), bvhSha256: bvhSha, cuadros: [desde + res.s, desde + res.s + res.L], viajeCapturaMs: +res.viaje.toFixed(3) },
  };
  writeFileSync(ruta, JSON.stringify(conv, null, 1) + "\n");
  console.log(JSON.stringify({ escrito: `${nombre}.vrma`, bytes: out.glb.length, sha256: sha, duracion: out.duracion, frames: out.frames, alturaCaderaM: +out.alturaCadera.toFixed(4) }));
}
