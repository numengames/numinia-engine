// Measures every clip of a Quaternius Universal Animation Library .glb (CC0) with plain forward kinematics (no browser, no GPU):
// the ground speed of the planted foot (what the loop is made to travel at), cadence, hip and head bounce, arm swing, and whether
// both feet ever leave the ground (a flight phase). Used to pick the walk clip (docs/extender/andar.md).
// Run: node tools/vrma/medir-ual.mjs <file.glb> [part of the clip names, «a|b» for either; default all] [--json]
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const [, , ruta, filtro = ".", ...resto] = process.argv;
if (!ruta) { console.error("usage: node tools/vrma/medir-ual.mjs <file.glb> [name part] [--json]"); process.exit(2); }
const comoJson = resto.includes("--json");

// the images are not needed to pose a skeleton (and node has no image decoder): drop them from the file before parsing
function sinImagenes(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const lenJson = dv.getUint32(12, true);
  const json = JSON.parse(Buffer.from(buf.buffer, buf.byteOffset + 20, lenJson).toString("utf8"));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials ?? []) for (const k of Object.keys(m)) { if (/Texture$/.test(k)) delete m[k]; if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; } }
  const txt = Buffer.from(JSON.stringify(json)); const pad = (4 - (txt.length % 4)) % 4;
  const j = Buffer.concat([txt, Buffer.alloc(pad, 0x20)]);
  const resto = Buffer.from(buf.buffer, buf.byteOffset + 20 + lenJson, buf.byteLength - 20 - lenJson);
  const cab = Buffer.alloc(20); cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + j.length + resto.length, 8); cab.writeUInt32LE(j.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
  const out = Buffer.concat([cab, j, resto]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

const buf = readFileSync(ruta);
const gltf = await new Promise((ok, mal) => new GLTFLoader().parse(sinImagenes(buf), "", ok, mal));
const huesos = {};
gltf.scene.traverse((o) => { huesos[o.name] = o; });
const cual = (...n) => { for (const x of n) if (huesos[x]) return huesos[x]; throw new Error(`no bone among ${n}`); };
const hips = cual("pelvis", "Hips", "hips"), cab = cual("Head", "head"), pies = [cual("foot_l", "LeftFoot"), cual("foot_r", "RightFoot")], manos = [cual("hand_l", "LeftHand"), cual("hand_r", "RightHand")];
const bolas = [huesos["ball_l"] ?? pies[0], huesos["ball_r"] ?? pies[1]];
gltf.scene.updateMatrixWorld(true);
const v = new THREE.Vector3(), rango = (a) => Math.max(...a) - Math.min(...a);
const re = { test: (nombre) => filtro === "." || filtro.toLowerCase().split("|").some((p) => nombre.toLowerCase().includes(p)) }; // plain text, «a|b» = either
const salida = [];
for (const clip of gltf.animations) {
  if (!re.test(clip.name)) continue;
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const accion = mixer.clipAction(clip); accion.play();
  const N = Math.max(30, Math.round(clip.duration * 60)), dt = clip.duration / N;
  // the rest-pose hips height (the avatar's own comes from its VRM; here the mannequin's)
  mixer.setTime(0); gltf.scene.updateMatrixWorld(true);
  const pie = [[], []], hp = [], hd = [], ma = [[], []], suelo = [[], []];
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt); gltf.scene.updateMatrixWorld(true);
    hips.getWorldPosition(v); const h = v.clone(); hp.push(h);
    cab.getWorldPosition(v); hd.push(v.clone());
    for (let k = 0; k < 2; k++) {
      pies[k].getWorldPosition(v); pie[k].push(v.clone().sub(h));
      bolas[k].getWorldPosition(v); suelo[k].push(Math.min(v.y, pie[k][i].y + h.y));
      manos[k].getWorldPosition(v); ma[k].push(v.x - h.x);
    }
  }
  const caderaMedia = hp.reduce((a, p) => a + p.y, 0) / hp.length;
  const raiz = hp[N].clone().sub(hp[0]); // a clip with root motion travels; the ones we use play in place
  // planted foot: the longest run where the ankle stays within UMBRAL of its lowest height; the backward slide over the hips (least squares) = ground speed
  const UMBRAL = 0.035, res = [], contacto = [], bajos = [];
  for (let k = 0; k < 2; k++) {
    const ys = pie[k].map((p) => p.y).slice(0, N), min = Math.min(...ys), bajo = ys.map((y) => y <= min + UMBRAL);
    bajos.push(bajo);
    let mejor = [0, 0];
    for (let i0 = 0; i0 < N; i0++) { let l = 0; while (l < N && bajo[(i0 + l) % N]) l++; if (l > mejor[1]) mejor = [i0, l]; }
    const xs = [], zs = [];
    for (let l = 0; l < mejor[1]; l++) { xs.push(l * dt); zs.push(pie[k][(mejor[0] + l) % N].z); }
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, mz = zs.reduce((a, b) => a + b, 0) / zs.length;
    let sxy = 0, sxx = 0; for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (zs[i] - mz); sxx += (xs[i] - mx) ** 2; }
    res.push(sxx > 0 ? -sxy / sxx : 0); contacto.push(mejor[1] * dt / clip.duration);
  }
  // a flight phase: frames where NEITHER ankle is near its lowest height
  let vuelo = 0; for (let i = 0; i < N; i++) if (!bajos[0][i] && !bajos[1][i]) vuelo++;
  const ymin = Math.min(...pie.flatMap((p) => p.map((q) => q.y)));
  // the phase (0..1 of the loop) at which each foot is furthest forward of the hips: the heel strike; two gaits blended must agree on it
  const adelante = pie.map((q) => { let m = 0; for (let i = 1; i < N; i++) if (q[i].z > q[m].z) m = i; return +(m / N).toFixed(3); });
  const out = {
    clip: clip.name, taloneaIzq_Der: adelante, duracion: +clip.duration.toFixed(3), caderaM: +caderaMedia.toFixed(3),
    velPieApoyadoMs: res.map((x) => +x.toFixed(2)), velMediaMs: +((res[0] + res[1]) / 2).toFixed(2), pasoPorCadera: +(((res[0] + res[1]) / 2) / caderaMedia).toFixed(2),
    pasosPorMin: +(120 / clip.duration).toFixed(0), contactoPie: contacto.map((c) => +c.toFixed(2)), vueloPct: +(100 * vuelo / N).toFixed(0),
    zancadaPieM: +rango(pie[0].map((p) => p.z)).toFixed(2), rebotesCaderaCm: +(rango(hp.map((p) => p.y)) * 100).toFixed(1), rebotesCabezaCm: +(rango(hd.map((p) => p.y)) * 100).toFixed(1),
    balanceoManoCm: +(((rango(ma[0]) + rango(ma[1])) / 2) * 100).toFixed(1), desplazaRaizM: +Math.hypot(raiz.x, raiz.z).toFixed(2),
  };
  salida.push(out);
  if (!comoJson) console.log(JSON.stringify(out));
}
if (comoJson) console.log(JSON.stringify(salida, null, 1));
