// Measures the walking gait of the house .vrma loops with plain forward kinematics (no browser, no GPU):
// ground speed of the planted foot, stride, hips/head bob, hand distance from the body. Used to pick the clip and
// the playback rate (avatares-politica.ts `clipPara`). Run: node tools/vrma/medir-paso.mjs [clip ...]
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const dir = new URL("../../activos/animaciones/", import.meta.url);
const nombres = process.argv.length > 2 ? process.argv.slice(2) : ["andar", "trotar", "correr"];
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const v = new THREE.Vector3(), q = new THREE.Quaternion();

for (const nombre of nombres) {
  const buf = readFileSync(new URL(`${nombre}.vrma`, dir));
  const gltf = await new Promise((ok, mal) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", ok, mal));
  const clip = gltf.animations[0];
  const huesos = {};
  gltf.scene.traverse((o) => { huesos[o.name] = o; });
  const humanBones = gltf.parser.json.extensions.VRMC_vrm_animation.humanoid.humanBones;
  const nodo = (h) => huesos[gltf.parser.json.nodes[humanBones[h].node].name];
  const hips = nodo("hips"), cab = nodo("head"), pies = [nodo("leftFoot"), nodo("rightFoot")], manos = [nodo("leftHand"), nodo("rightHand")], puntas = [nodo("leftToes"), nodo("rightToes")];
  const alt0 = hips.position.y;
  const mixer = new THREE.AnimationMixer(gltf.scene);
  mixer.clipAction(clip).play();
  const N = 120, dt = clip.duration / N;
  const pie = [[], []], hp = [], hd = [], ma = [[], []];
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt); gltf.scene.updateMatrixWorld(true);
    hips.getWorldPosition(v); const h = v.clone(); hp.push(h);
    cab.getWorldPosition(v); hd.push(v.clone());
    for (let k = 0; k < 2; k++) {
      pies[k].getWorldPosition(v); pie[k].push(v.clone().sub(h)); // foot relative to the hips (the body does not move in the loop)
      manos[k].getWorldPosition(v); ma[k].push(Math.abs(v.x - h.x));
    }
  }
  // planted foot: the longest run of frames where the ankle (or the toes) stays within `UMBRAL` of its lowest height; the backward slide of the
  // foot over the hips, fitted by least squares over that run, is the ground speed the loop is made for (a loop plays in place)
  const UMBRAL = 0.035, res = [];
  for (let k = 0; k < 2; k++) {
    const ys = pie[k].map((p) => p.y), min = Math.min(...ys), bajo = ys.map((y) => y <= min + UMBRAL);
    let mejor = [0, 0];
    for (let i0 = 0; i0 < N; i0++) { // circular scan
      let l = 0; while (l < N && bajo[(i0 + l) % N]) l++;
      if (l > mejor[1]) mejor = [i0, l];
    }
    const xs = [], zs = [];
    for (let l = 0; l < mejor[1]; l++) { xs.push(l * dt); zs.push(pie[k][(mejor[0] + l) % N].z); }
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, mz = zs.reduce((a, b) => a + b, 0) / zs.length;
    let sxy = 0, sxx = 0; for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (zs[i] - mz); sxx += (xs[i] - mx) ** 2; }
    res.push(sxx > 0 ? -sxy / sxx : 0);
    if (process.env.VERBOSO) console.log(nombre, k, "contacto", (mejor[1] * dt).toFixed(2), "s de", clip.duration.toFixed(2));
  }
  const rango = (a) => Math.max(...a) - Math.min(...a);
  // the phase (0..1) at which each foot is furthest forward of the hips: the heel strike (`FASE_TALON` in marcha-mezcla.ts is the left one's)
  const talon = pie.map((q) => { let m = 0; for (let i = 1; i < N; i++) if (q[i].z > q[m].z) m = i; return +(m / N).toFixed(3); });
  // a flight phase: frames where NEITHER foot touches the ground (ankle or toes within `UMBRAL` of the lowest ankle / toe of the loop, both feet)
  const dedosY = [[], []];
  for (let i = 0; i <= N; i++) { mixer.setTime(i * dt); gltf.scene.updateMatrixWorld(true); for (let k = 0; k < 2; k++) { puntas[k].getWorldPosition(v); dedosY[k].push(v.y); } }
  const minTobillo = Math.min(...pie.flatMap((q) => q.map((p) => p.y))), minPunta = Math.min(...dedosY.flat());
  const toca = (k, i) => pie[k][i].y <= minTobillo + UMBRAL || dedosY[k][i] <= minPunta + UMBRAL;
  let vuelo = 0; for (let i = 0; i < N; i++) if (!toca(0, i) && !toca(1, i)) vuelo++;
  const out = {
    taloneaIzq_Der: talon, vueloPct: +(100 * vuelo / N).toFixed(1),
    clip: nombre, duracion: +clip.duration.toFixed(3), cadera: +alt0.toFixed(3),
    velPieApoyadoMs: res.map((x) => +x.toFixed(2)), velMediaMs: +((res[0] + res[1]) / 2).toFixed(2),
    pasoPorCadera: +(((res[0] + res[1]) / 2) / alt0).toFixed(2),
    zancadaPieM: +rango(pie[0].map((p) => p.z)).toFixed(2),
    rebotesCaderaCm: +(rango(hp.map((p) => p.y)) * 100).toFixed(1), rebotesCabezaCm: +(rango(hd.map((p) => p.y)) * 100).toFixed(1),
    balanceoCabezaCm: +(rango(hd.map((p) => p.x)) * 100).toFixed(1),
    manoSeparadaMediaCm: +((ma[0].reduce((a, b) => a + b, 0) + ma[1].reduce((a, b) => a + b, 0)) / (2 * ma[0].length) * 100).toFixed(1),
  };
  console.log(JSON.stringify(out));
}
