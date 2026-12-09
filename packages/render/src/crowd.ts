// crowd: many animated figures at once, two ways, so we can measure the cost of each.
//  - "full":  every figure is a real skinned model with its own skeleton and mixer (what a near
//             avatar costs: several draw calls and CPU skinning work per figure).
//  - "vat":   the animation is baked once into a texture (vertex animation texture) and every
//             figure is an instance of ONE draw call; the GPU reads its pose from the texture.
// A3: the texture also carries a normal per vertex per frame (packed in the `w` of each position texel, see
// vat-normals.ts: zero extra memory, no extra read), skinned like the position and turned with the figure's yaw, so a
// figure lights correctly when it walks and when it turns.
import * as THREE from "three/webgpu";
import { attribute, vertexIndex, textureLoad, ivec2, int, float, vec3, uniform, floor, fract, mod, mix, cos, sin, abs, sign, select, normalize, varying, transformNormalToView } from "three/tsl";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { prepararGltf } from "./gltf.ts";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { packNormal, vatBytes } from "./vat-normals.ts";

export type Gltf = { scene: THREE.Group; animations: THREE.AnimationClip[] };
export type Bake = {
  geometry: THREE.BufferGeometry; tex: THREE.DataTexture; frames: number; fps: number;
  verts: number; width: number; rows: number; tris: number; scale: number; minY: number; ms: number;
  /** bytes of the baked texture (normals included: they ride in the `w` of each texel) */
  bytes: number;
};

export const loadModel = async (url: string): Promise<Gltf> => (await prepararGltf(new GLTFLoader())).loadAsync(url) as Promise<Gltf>; // N22: meshopt/KTX2 too

const _si = new THREE.Vector4(), _sw = new THREE.Vector4(), _bone = new THREE.Matrix4(), _dir = new THREE.Vector4(), _acc = new THREE.Vector3();
/** A vertex normal in the mesh's local space with the current pose applied: the same blend SkinnedMesh.applyBoneTransform does for positions. */
function skinnedNormal(m: THREE.Mesh, i: number, out: THREE.Vector3): THREE.Vector3 {
  const g = m.geometry, sk = m as THREE.SkinnedMesh;
  out.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i); // honours normalized 8/16-bit storage
  if (!sk.isSkinnedMesh || !g.attributes.skinIndex || !g.attributes.skinWeight) return out;
  _si.fromBufferAttribute(g.attributes.skinIndex as THREE.BufferAttribute, i);
  _sw.fromBufferAttribute(g.attributes.skinWeight as THREE.BufferAttribute, i);
  const base = _dir.set(out.x, out.y, out.z, 0).applyMatrix4(sk.bindMatrix);
  _acc.set(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const w = _sw.getComponent(k);
    if (w === 0) continue;
    const b = _si.getComponent(k);
    _bone.multiplyMatrices(sk.skeleton.bones[b].matrixWorld, sk.skeleton.boneInverses[b]);
    _acc.x += w * (_bone.elements[0] * base.x + _bone.elements[4] * base.y + _bone.elements[8] * base.z);
    _acc.y += w * (_bone.elements[1] * base.x + _bone.elements[5] * base.y + _bone.elements[9] * base.z);
    _acc.z += w * (_bone.elements[2] * base.x + _bone.elements[6] * base.y + _bone.elements[10] * base.z);
  }
  _dir.set(_acc.x, _acc.y, _acc.z, 0).applyMatrix4(sk.bindMatrixInverse);
  return out.set(_dir.x, _dir.y, _dir.z).normalize();
}

/**
 * Bake one clip into a float texture: row block per frame, one texel per vertex. xyz = position (model space,
 * metres), w = the skinned normal packed by `packNormal` (A3). Morph targets move positions but not normals.
 */
export function bakeVat(gltf: Gltf, clipName = "Walking", fps = 30, targetHeight = 1.7): Bake {
  const t0 = performance.now();
  const root = gltf.scene;
  const clip = THREE.AnimationClip.findByName(gltf.animations, clipName) as THREE.AnimationClip; // null if the model lacks it: the mixer then fails, as before (no runtime check, so no bytes)
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  let verts = 0, tris = 0;
  for (const m of meshes) { verts += m.geometry.attributes.position.count; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }
  const frames = Math.max(2, Math.round(clip.duration * fps));
  const width = Math.min(2048, verts), rows = Math.ceil(verts / width);
  const data = new Float32Array(width * rows * frames * 4);
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of meshes) if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); // a file without normals still lights
  for (let f = 0; f < frames; f++) {
    mixer.setTime((f / frames) * clip.duration);
    root.updateMatrixWorld(true);
    let base = 0;
    for (const m of meshes) {
      const n = m.geometry.attributes.position.count;
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < n; i++) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); // skinned + morphs, then to model space
        skinnedNormal(m, i, nv).applyMatrix3(nm).normalize(); // the same pose, for the light
        const k = base + i, o = (((k / width) | 0) + f * rows) * width * 4 + (k % width) * 4;
        data[o] = v.x; data[o + 1] = v.y; data[o + 2] = v.z; data[o + 3] = packNormal(nv.x, nv.y, nv.z);
      }
      base += n;
    }
  }
  // normalise: feet on the floor, height = targetHeight
  let minY = Infinity, maxY = -Infinity;
  for (let k = 0; k < verts; k++) { const y = data[(((k / width) | 0) * width + (k % width)) * 4 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const scale = targetHeight / (maxY - minY);
  for (let o = 0; o < data.length; o += 4) { data[o] *= scale; data[o + 1] = (data[o + 1] - minY) * scale; data[o + 2] *= scale; }

  // static merged geometry: frame-0 positions, rest normals, material colour per vertex, one index
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3);
  const index: number[] = [];
  let base = 0;
  const c = new THREE.Color();
  mixer.setTime(0); root.updateMatrixWorld(true);
  for (const m of meshes) {
    const g = m.geometry, n = g.attributes.position.count;
    nm.getNormalMatrix(m.matrixWorld);
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    c.copy(mat.color ?? new THREE.Color(0xffffff));
    for (let i = 0; i < n; i++) {
      const k = base + i, o = (((k / width) | 0) * width + (k % width)) * 4;
      pos.set([data[o], data[o + 1], data[o + 2]], k * 3);
      v.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i).applyMatrix3(nm).normalize();
      nor.set([v.x, v.y, v.z], k * 3);
      col.set([c.r, c.g, c.b], k * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index.push(g.index.getX(i) + base);
    else for (let i = 0; i < n; i++) index.push(i + base);
    base += n;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geometry.setIndex(index);
  const tex = new THREE.DataTexture(data, width, rows * frames, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  mixer.stopAllAction();
  return { geometry, tex, frames, fps, verts, width, rows, tris, scale, minY, ms: Math.round(performance.now() - t0), bytes: vatBytes(width, rows, frames).texture };
}

/** N figures in ONE draw call. Per instance: x, z, yaw, phase (0..1 of the clip), and (A4) the height of the feet and the playback rate
 * (1 = walking, 0 = frozen on the pose `phase` picks: a figure standing still does not moonwalk). `count` is the room; `usar(n)` draws the first n. */
export function createVatCrowd(bake: Bake, count: number) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = bake.geometry.index;
  for (const name of ["position", "normal", "color"]) geo.setAttribute(name, bake.geometry.getAttribute(name));
  const inst = new Float32Array(Math.max(1, count) * 4);
  const aInst = new THREE.InstancedBufferAttribute(inst, 4);
  aInst.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aInst", aInst);
  const extra = new Float32Array(Math.max(1, count) * 2);
  for (let i = 1; i < extra.length; i += 2) extra[i] = 1; // rate 1 unless asked otherwise: the A1 page never sets it
  const aExtra = new THREE.InstancedBufferAttribute(extra, 2);
  aExtra.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aExtra", aExtra);
  geo.instanceCount = count;
  const uTime = uniform(0);
  const W = bake.width, R = bake.rows, F = bake.frames;
  const mat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
  // The shared per-vertex taps (declared once per shader, read by the position and by the normal below).
  const a = attribute("aInst", "vec4");
  const ex = attribute("aExtra", "vec2");
  const f = uTime.mul(bake.fps).mul(ex.y).add(a.w.mul(F));
  const fl = floor(f), k = fract(f);
  const f0 = int(mod(fl, F)), f1 = int(mod(fl.add(1), F));
  const vi = int(vertexIndex);
  const colI = vi.mod(int(W)), rowI = vi.div(int(W));
  const t0 = textureLoad(bake.tex, ivec2(colI, rowI.add(f0.mul(int(R))))).toVar();
  const t1 = textureLoad(bake.tex, ivec2(colI, rowI.add(f1.mul(int(R))))).toVar();
  const cy = cos(a.z), sy = sin(a.z);
  const turn = (p: THREE.Node<"vec3">) => vec3(p.x.mul(cy).add(p.z.mul(sy)), p.y, p.z.mul(cy).sub(p.x.mul(sy))); // the figure's yaw
  const pos = turn(mix(t0.xyz, t1.xyz, k));
  mat.positionNode = vec3(pos.x.add(a.x), pos.y.add(ex.x), pos.z.add(a.y));
  // A3: the baked normal of the two frames (nlerp), turned with the figure, handed to the light in view space.
  const decodeNormalTsl = (w: THREE.Node<"float">) => { // twin of unpackNormal (vat-normals.ts)
    const qu = floor(w.div(4096)), qv = w.sub(qu.mul(4096));
    const u = qu.div(4095).mul(2).sub(1), v = qv.div(4095).mul(2).sub(1);
    const z = float(1).sub(abs(u)).sub(abs(v)), fold = z.lessThan(0);
    return normalize(vec3(select(fold, float(1).sub(abs(v)).mul(sign(u)), u), select(fold, float(1).sub(abs(u)).mul(sign(v)), v), z));
  };
  const nLocal = turn(mix(decodeNormalTsl(t0.w), decodeNormalTsl(t1.w), k));
  mat.normalNode = normalize(varying(transformNormalToView(normalize(nLocal))));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    /** write one figure's placement; call commit() once per frame after all writes. `y` = the feet's height, `rate` = 1 walking / 0 standing. */
    set(i: number, x: number, z: number, yaw: number, phase: number, y = 0, rate = 1) { const o = i * 4; inst[o] = x; inst[o + 1] = z; inst[o + 2] = yaw; inst[o + 3] = phase; extra[i * 2] = y; extra[i * 2 + 1] = rate; },
    /** draw only the first n figures (n ≤ the room given to createVatCrowd) */
    usar(n: number) { geo.instanceCount = Math.max(0, Math.min(count, n)); },
    commit(timeSec: number) { uTime.value = timeSec; aInst.needsUpdate = true; aExtra.needsUpdate = true; },
  };
}

/** N real skinned clones, each with its own mixer (the expensive, near-avatar path). */
export function createFullCrowd(gltf: Gltf, bake: Bake, count: number, clipName = "Walking") {
  const clip = THREE.AnimationClip.findByName(gltf.animations, clipName) as THREE.AnimationClip; // null if the model lacks it: the mixer then fails, as before (no runtime check, so no bytes)
  const group = new THREE.Group();
  const figures: { obj: THREE.Object3D; mixer: THREE.AnimationMixer }[] = [];
  for (let i = 0; i < count; i++) {
    const obj = SkeletonUtils.clone(gltf.scene);
    obj.scale.setScalar(bake.scale);
    const mixer = new THREE.AnimationMixer(obj);
    mixer.clipAction(clip).play();
    group.add(obj);
    figures.push({ obj, mixer });
  }
  return {
    group,
    set(i: number, x: number, z: number, yaw: number, phase: number, timeSec: number) {
      const f = figures[i];
      f.obj.position.set(x, -bake.minY * bake.scale, z);
      f.obj.rotation.y = yaw;
      f.mixer.setTime((timeSec + phase * clip.duration) % clip.duration);
    },
  };
}

/** Deterministic walking layout: a sunflower spiral where everyone walks their own circle. */
export function placement(i: number, timeSec: number, speed = 1.4): { x: number; z: number; yaw: number; phase: number } {
  const r = 1.2 * Math.sqrt(i + 4);
  const dir = i % 2 === 0 ? 1 : -1;
  const theta = i * 2.399963 + dir * (speed / r) * timeSec;
  const x = r * Math.cos(theta), z = r * Math.sin(theta);
  const yaw = dir > 0 ? -theta : Math.PI - theta; // face along the circle
  return { x, z, yaw, phase: (i * 0.618034) % 1 };
}
