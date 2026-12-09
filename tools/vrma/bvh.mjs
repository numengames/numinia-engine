// tools/vrma/bvh.mjs — a small BVH reader with forward kinematics (no browser, no GPU), used by `bvh-a-vrma.mjs` and `medir-bvh.mjs`.
// BVH: Y up, the offsets in the file's own unit (the 100STYLE files: centimetres, +X = the character's left, +Z = forward).
// A joint's rotation channels name the order: `Yrotation Xrotation Zrotation` means R = Ry · Rx · Zr (the first listed is the outermost).
import * as THREE from "three";

export function leerBvh(texto) {
  const lineas = texto.split(/\r?\n/);
  const juntas = [];
  const pila = [];
  let i = 0, ultima = null;
  for (; i < lineas.length; i++) {
    const t = lineas[i].trim();
    if (t === "MOTION") { i++; break; }
    const m = /^(ROOT|JOINT)\s+(\S+)/.exec(t);
    if (m) { const j = { nombre: m[2], padre: pila.length ? pila[pila.length - 1] : -1, offset: [0, 0, 0], canales: [], primerCanal: 0 }; juntas.push(j); ultima = juntas.length - 1; pila.push(ultima); continue; }
    if (/^End Site/.test(t)) { pila.push(-2); continue; }
    if (t === "}") { pila.pop(); continue; }
    const o = /^OFFSET\s+(\S+)\s+(\S+)\s+(\S+)/.exec(t);
    if (o && pila[pila.length - 1] >= 0) { juntas[pila[pila.length - 1]].offset = [+o[1], +o[2], +o[3]]; continue; }
    const c = /^CHANNELS\s+(\d+)\s+(.*)$/.exec(t);
    if (c) { juntas[pila[pila.length - 1]].canales = c[2].trim().split(/\s+/); }
  }
  let n = 0; for (const j of juntas) { j.primerCanal = n; n += j.canales.length; }
  const nf = +/Frames:\s*(\d+)/.exec(lineas[i])[1];
  const dt = +/Frame Time:\s*(\S+)/.exec(lineas[i + 1])[1];
  const datos = new Float32Array(nf * n);
  for (let f = 0; f < nf; f++) {
    const p = lineas[i + 2 + f].trim().split(/\s+/);
    for (let k = 0; k < n; k++) datos[f * n + k] = +p[k];
  }
  return { juntas, nf, dt, canalesPorFrame: n, datos };
}

const EJE = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, 1) };
const RAD = Math.PI / 180;

/** The local rotation of joint `j` at frame `f`, as a quaternion (written into `out`). */
export function rotacionLocal(b, j, f, out = new THREE.Quaternion()) {
  const junta = b.juntas[j], q = new THREE.Quaternion();
  out.identity();
  for (let k = 0; k < junta.canales.length; k++) {
    const c = junta.canales[k];
    if (!/rotation$/.test(c)) continue;
    q.setFromAxisAngle(EJE[c[0]], b.datos[f * b.canalesPorFrame + junta.primerCanal + k] * RAD);
    out.multiply(q);
  }
  return out;
}

/** The hips position of frame `f` (file units). */
export function posicionRaiz(b, f, out = new THREE.Vector3()) {
  const junta = b.juntas[0];
  out.set(0, 0, 0);
  junta.canales.forEach((c, k) => { if (/position$/.test(c)) out.setComponent("XYZ".indexOf(c[0]), b.datos[f * b.canalesPorFrame + junta.primerCanal + k]); });
  return out;
}

/** Forward kinematics of one frame: world quaternion and world position (file units) of every joint. */
export function pose(b, f) {
  const q = [], p = [];
  for (let j = 0; j < b.juntas.length; j++) {
    const junta = b.juntas[j], loc = rotacionLocal(b, j, f);
    if (junta.padre < 0) { q.push(loc); p.push(posicionRaiz(b, f)); continue; }
    q.push(q[junta.padre].clone().multiply(loc));
    p.push(new THREE.Vector3(...junta.offset).applyQuaternion(q[junta.padre]).add(p[junta.padre]));
  }
  return { q, p };
}

export const indice = (b, nombre) => b.juntas.findIndex((j) => j.nombre === nombre);
