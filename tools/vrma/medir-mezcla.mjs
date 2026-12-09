// tools/vrma/medir-mezcla.mjs — what the gait BLEND does at a given speed, with plain forward kinematics (no browser, no GPU).
// It plays the house loops the way avatares.ts does (marcha-mezcla.ts: weights and cycles a second from the speed, every loop put at its own time on
// one shared phase) on the walking mannequin of `andar.vrma`, and measures: flight (neither foot touching the ground), how far the planted foot slides over
// the ground, the step, the steps a minute, and the hips / head bob.   Run: node tools/vrma/medir-mezcla.mjs [speed m/s ...] [--json]
// «Planted»: a foot whose ankle or toe is within 3.5 cm of the lowest ankle / toe of the whole run. Slide: while a foot is planted, its speed over
// the ground = (its speed relative to the hips) + the body's speed; reported as the mean of that speed (m/s) and the distance slid a stance (cm).
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const { mezclaMarcha, tiempoDeClip } = await import(process.env.MEZCLA ?? "../../packages/render/src/marcha-mezcla.ts"); // MEZCLA=<path>: measure another version of the blend

const dir = new URL("../../activos/animaciones/", import.meta.url);
const conv = JSON.parse(readFileSync(new URL("conversion.json", dir), "utf8")).clips;
const CASA = 0.907; // hips height of the house avatars (m)
const NOMBRES = ["andar", "brioso", "trotar", "correr"];
const args = process.argv.slice(2);
const comoJson = args.includes("--json");
const velocidades = args.filter((a) => !a.startsWith("--")).map(Number);
const lista = velocidades.length ? velocidades : [0.5, 1.0, 1.4, 1.7, 2.0, 2.1, 2.3, 2.6, 3.0, 4.0, 5.0, 6.0];

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cargar = async (nombre) => {
  const buf = readFileSync(new URL(`${nombre}.vrma`, dir));
  return new Promise((ok, mal) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "", ok, mal));
};
const gltfs = {};
for (const n of NOMBRES) gltfs[n] = await cargar(n);
// the mannequin: andar.vrma's own skeleton, its nodes renamed by humanoid bone; every clip's tracks are renamed the same way
const nombreDeHueso = (g) => { const hb = g.parser.json.extensions.VRMC_vrm_animation.humanoid.humanBones; const m = {}; for (const [bone, { node }] of Object.entries(hb)) m[g.parser.json.nodes[node].name] = bone; return m; };
const cuerpo = gltfs.andar.scene;
{ const m = nombreDeHueso(gltfs.andar); cuerpo.traverse((o) => { if (m[o.name]) o.name = m[o.name]; }); }
cuerpo.updateMatrixWorld(true);
const huesos = {}; cuerpo.traverse((o) => { huesos[o.name] = o; });
const alturaCuerpo = huesos.hips.position.y;
const clips = {};
for (const n of NOMBRES) {
  const g = gltfs[n], m = nombreDeHueso(g), clip = g.animations[0].clone();
  const hipsAlto = g.parser.json.nodes[g.parser.json.extensions.VRMC_vrm_animation.humanoid.humanBones.hips.node].translation?.[1] ?? alturaCuerpo;
  for (const t of clip.tracks) {
    const [nodo, prop] = [t.name.slice(0, t.name.lastIndexOf(".")), t.name.slice(t.name.lastIndexOf(".") + 1)];
    t.name = `${m[nodo] ?? nodo}.${prop}`;
    if (prop === "position") for (let i = 0; i < t.values.length; i++) t.values[i] *= alturaCuerpo / hipsAlto; // the hips travel scaled to the body, as the avatar player does
  }
  clips[n] = clip;
}
const natural = {}, duracion = {};
for (const n of NOMBRES) { natural[n] = conv[n].speedPerHipHeight; duracion[n] = conv[n].duration; }
// the planted-foot speeds the render policy uses for the jog and the sprint (the catalogue's are the toe-off kind): see avatares-politica.ts
const mixer = new THREE.AnimationMixer(cuerpo);
const acc = Object.fromEntries(NOMBRES.map((n) => { const a = mixer.clipAction(clips[n]); a.play(); a.setEffectiveTimeScale(0); return [n, a]; }));
const v3 = new THREE.Vector3();
const rango = (a) => Math.max(...a) - Math.min(...a);

function medir(v) {
  const m0 = mezclaMarcha(v, CASA, natural, duracion);
  const FPS = 60, SEG = 4, N = FPS * SEG;
  let fase = 0.37;
  const hip = [], cab = [], pie = [[], []], punta = [[], []], pasos = [];
  for (let i = 0; i < N; i++) {
    const m = mezclaMarcha(v, CASA, natural, duracion, m0.dominante);
    fase = (fase + m.ciclos / FPS) % 1;
    for (const n of NOMBRES) { acc[n].time = tiempoDeClip(n, fase, clips[n].duration); acc[n].setEffectiveWeight(m.pesos[n] ?? 0); }
    mixer.update(0); cuerpo.updateMatrixWorld(true);
    huesos.hips.getWorldPosition(v3); const h = v3.clone(); hip.push(h);
    huesos.head.getWorldPosition(v3); cab.push(v3.clone());
    ["leftFoot", "rightFoot"].forEach((b, k) => { huesos[b].getWorldPosition(v3); pie[k].push(v3.clone()); });
    ["leftToes", "rightToes"].forEach((b, k) => { huesos[b].getWorldPosition(v3); punta[k].push(v3.clone()); });
  }
  // use the last 3 s (the first one only settles the blend)
  const i0 = FPS, n = N - i0;
  const minA = Math.min(...pie.flatMap((q) => q.slice(i0).map((p) => p.y))), minT = Math.min(...punta.flatMap((q) => q.slice(i0).map((p) => p.y)));
  const toca = (k, i) => pie[k][i].y <= minA + 0.035 || punta[k][i].y <= minT + 0.035;
  let vuelo = 0, ambos = 0;
  for (let i = i0; i < N; i++) { if (!toca(0, i) && !toca(1, i)) vuelo++; if (toca(0, i) && toca(1, i)) ambos++; }
  // slide: the planted foot's speed over the ground, per foot (foot relative to the hips, along +z, plus the body's speed v)
  let suma = 0, cuenta = 0, deslizado = [], run = 0;
  for (let k = 0; k < 2; k++) {
    run = 0;
    for (let i = i0 + 1; i < N; i++) {
      const rel = (pie[k][i].z - hip[i].z) - (pie[k][i - 1].z - hip[i - 1].z);
      const s = Math.abs(rel * FPS + v);
      if (toca(k, i) && toca(k, i - 1)) { suma += s; cuenta++; run += s / FPS; } else { if (run > 0) deslizado.push(run); run = 0; }
    }
    if (run > 0) deslizado.push(run);
  }
  return {
    v, pesos: Object.fromEntries(NOMBRES.map((n) => [n, +(m0.pesos[n] ?? 0).toFixed(3)])), dominante: m0.dominante, ciclos: +m0.ciclos.toFixed(3),
    pasosPorMin: Math.round(120 * m0.ciclos), pasoM: +(v / (2 * m0.ciclos)).toFixed(2),
    vueloPct: +(100 * vuelo / n).toFixed(1), dosPiesPct: +(100 * ambos / n).toFixed(1),
    deslizaMediaMs: +(suma / Math.max(1, cuenta)).toFixed(2), deslizaApoyoCm: +(100 * (deslizado.reduce((a, b) => a + b, 0) / Math.max(1, deslizado.length))).toFixed(1),
    rebotesCaderaCm: +(100 * rango(hip.slice(i0).map((p) => p.y))).toFixed(1), rebotesCabezaCm: +(100 * rango(cab.slice(i0).map((p) => p.y))).toFixed(1),
  };
}
const salida = lista.map(medir);
if (comoJson) console.log(JSON.stringify(salida, null, 1));
else for (const s of salida) console.log(JSON.stringify(s));
