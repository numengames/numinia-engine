// avatares-vrm (J1): the heavy half of the avatars, loaded only when the first avatar is needed (a dynamic import
// from avatares.ts, so neither three-vrm nor the glTF loader is in the start bundle). One parsed VRM per file,
// cloned per player; one AnimationClip per file × animation, shared by every clone of that file.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { prepararGltf } from "./gltf.ts";
import { clone as clonarEsqueleto } from "three/addons/utils/SkeletonUtils.js";
import { VRMExpressionMorphTargetBind, VRMHumanoid, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import type { MToonMaterialLoaderPlugin, VRM, VRMHumanBones } from "@pixiv/three-vrm";
import { VRMAnimationLoaderPlugin, createVRMAnimationHumanoidTracks } from "@pixiv/three-vrm-animation";
import type { VRMAnimation } from "@pixiv/three-vrm-animation";
import { TRIANGULOS_MAX, acercarA, metaPie } from "./avatares-politica.ts";
import { promedioColor } from "./cuerpo-vr.ts";
import { materialAvatar } from "./avatar-material.ts";
import { bajarCadera } from "./pierna-ik.ts";
import { DEDOS, HUESOS_DEDO, brazoReposoRad, curvaRad } from "./mano-pose.ts";

/** U13: one mesh's "aa" (mouth open) morph target, kept aside before `sinFormas` drops every shape — the other 15
 * (visemes for e/i/o/u and the blink) stay dropped; only this one may come back, and only while needed. */
type Boca = Map<THREE.Mesh, THREE.BufferAttribute>;
/** A VRM file parsed once: never drawn itself, only cloned. */
export type Plantilla = { vrm: VRM; cadera: number; /** lowest hips height of each gait clip (m, the planted step): the bounce is squeezed towards it */ caderaMin: Map<string, number>; /** the points of each foot that can be its lowest, in its ankle bone's frame (m), left then right — the sole, for keeping it out of the ground */ suela: Float32Array | null; /** the lowest ankle over the model's root at rest (m): where a planted foot sits (apoyoDePies) */ pie: number; triangulos: number; clips: Map<string, THREE.AnimationClip>; boca: Boca | null;
  /** t_8217ffea (N2): the head bone's height over the model's root at rest (m); the VR body is scaled so this meets your eyes. */ cabeza: number;
  /** t_8217ffea (N1): the colour of this avatar's hands (0xRRGGBB), read from its texture on first ask; null = could not tell. */ piel?: number | null };
/** One player's copy: its own bones and normalized rig, shared geometry, materials and clips.
 * `boca`: this copy's meshes that carry the kept "aa" shape, each remembering its normal (shape-less) geometry
 * so U13 can put it back unchanged the moment nobody near is heard any more. */
export type Copia = { raiz: THREE.Group; humanoid: VRMHumanoid; mixer: THREE.AnimationMixer; plantilla: Plantilla; boca: { malla: THREE.Mesh; attr: THREE.BufferAttribute; quieta: THREE.BufferGeometry }[] };

// No MToon. three-vrm's MToonNodeMaterial works on both WebGPURenderer backends (checked with tools/vrma/convertir.mjs),
// but it pulls ~30 kB gz of TSL out of three/webgpu INTO THE START BUNDLE (that module is shared with the page, and
// a module is never split between chunks). The file's own fallback material (KHR_materials_unlit, its albedo texture)
// becomes a Lambert material instead: lit like the rest of the plaza, cheaper than PBR on phones, nothing new to load.
const sinMToon = (parser: { loadMesh: (i: number) => Promise<unknown> }) => ({
  beforeRoot: async () => {}, afterRoot: async () => {}, getMaterialType: () => null, extendMaterialParams: async () => {},
  loadMesh: (i: number) => parser.loadMesh(i), // GLTFLoader takes the first plugin answer, even a promise of null
}) as unknown as MToonMaterialLoaderPlugin;
/** The face shapes (visemes, blinks: 16 in the house avatars) are not used yet: dropped, so the shader and the GPU
 * memory shrink (voice and expressions will bring them back). */
function sinFormas(escena: THREE.Object3D): void {
  escena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.morphTargetInfluences) return;
    m.geometry.morphAttributes = {};
    m.morphTargetInfluences = undefined;
    m.morphTargetDictionary = undefined;
  });
}
/** U13: before `sinFormas` drops every face shape, save just the "aa" (mouth open) one: the real VRM expression
 * the file declares (`vrm.expressionManager`, VRM0's `blendShapeMaster` preset "a" — read from the asset, never
 * guessed; the house avatars bind it at morph index 13 of 16, but that is not assumed here). `null` when a future
 * house avatar has no "aa" shape at all: U13 then quietly does nothing for it, same as not being heard. */
function bocaDe(vrm: VRM): Boca | null {
  const aa = vrm.expressionManager?.getExpression("aa");
  if (!aa) return null;
  const boca: Boca = new Map();
  for (const bind of aa.binds) {
    if (!(bind instanceof VRMExpressionMorphTargetBind)) continue;
    for (const malla of bind.primitives) {
      const attr = (malla.geometry as THREE.BufferGeometry).morphAttributes.position?.[bind.index];
      if (attr instanceof THREE.BufferAttribute) boca.set(malla, attr.clone()); // detached: sinFormas is about to wipe the original
    }
  }
  return boca.size ? boca : null;
}
function aLambert(escena: THREE.Object3D): void {
  const hechos = new Map<THREE.Material, THREE.Material>();
  escena.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const cambiar = (viejo: THREE.Material) => {
      let nuevo = hechos.get(viejo);
      if (!nuevo) {
        nuevo = materialAvatar(viejo);
        hechos.set(viejo, nuevo);
        viejo.dispose();
      }
      return nuevo;
    };
    m.material = Array.isArray(m.material) ? m.material.map(cambiar) : cambiar(m.material);
  });
}

export function crearCargador() {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p, { mtoonMaterialPlugin: sinMToon(p as unknown as { loadMesh: (i: number) => Promise<unknown> }) }));
  loader.register((p) => new VRMAnimationLoaderPlugin(p));
  const listo = prepararGltf(loader); // N22: an avatar uploaded with meshopt or KTX2 reads too
  return {
    async modelo(url: string): Promise<Plantilla> {
      const gltf = await (await listo).loadAsync(url);
      const vrm = gltf.userData.vrm as VRM | undefined;
      if (!vrm) throw new Error(`${url} no es un VRM`);
      let triangulos = 0;
      vrm.scene.traverse((o) => { const g = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry : null; if (g) triangulos += (g.index ? g.index.count : g.attributes.position.count) / 3; });
      if (triangulos > TRIANGULOS_MAX) throw new Error(`${url}: ${triangulos} triángulos > ${TRIANGULOS_MAX}; se queda en cápsula`);
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      VRMUtils.combineSkeletons(vrm.scene);
      const boca = bocaDe(vrm); // U13: saved before the strip below drops it with the rest
      sinFormas(vrm.scene);
      aLambert(vrm.scene);
      const cadera = vrm.humanoid.normalizedRestPose.hips?.position?.[1] ?? 1;
      vrm.scene.updateMatrixWorld(true);
      const cabeza = vrm.humanoid.getRawBoneNode("head")?.getWorldPosition(new THREE.Vector3()).y ?? 1.5;
      return { vrm, cadera, caderaMin: new Map(), suela: puntosDeSuela(vrm), pie: pieMasBajo(vrm.humanoid, vrm.scene) ?? 0, triangulos, clips: new Map(), boca, cabeza };
    },
    async animacion(url: string): Promise<VRMAnimation> {
      const gltf = await (await listo).loadAsync(url);
      const a = (gltf.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0];
      if (!a) throw new Error(`${url} no trae VRMC_vrm_animation`);
      return a;
    },
  };
}

/** The clip of `anim` for this file (made once; track names point at the normalized bones every clone has). */
export function clipDe(p: Plantilla, nombre: string, anim: VRMAnimation): THREE.AnimationClip {
  let c = p.clips.get(nombre);
  if (!c) {
    const { translation, rotation } = createVRMAnimationHumanoidTracks(anim, p.vrm.humanoid, p.vrm.meta.metaVersion);
    c = new THREE.AnimationClip(nombre, anim.duration, [...translation.values(), ...rotation.values()]);
    for (const t of translation.values()) if (t.name.endsWith(".position")) { let min = Infinity; for (let i = 1; i < t.values.length; i += 3) min = Math.min(min, t.values[i]); if (min < Infinity) p.caderaMin.set(nombre, min); break; } // hips only
    p.clips.set(nombre, c);
  }
  return c;
}

/**
 * Clone a parsed VRM for one player. three-vrm has no clone: SkeletonUtils.clone copies the bones (sharing geometry
 * and materials), then a new VRMHumanoid is built over the copied bones, with its own normalized rig. Built at the
 * origin with no rotation, like the loader builds the original; VRM 0.x models face −Z and get turned round after.
 */
export function copiar(p: Plantilla): Copia {
  const fuente = p.vrm.scene;
  const escena = clonarEsqueleto(fuente) as THREE.Object3D;
  const par = new Map<THREE.Object3D, THREE.Object3D>();
  const emparejar = (a: THREE.Object3D, b: THREE.Object3D) => { par.set(a, b); a.children.forEach((c, i) => emparejar(c, b.children[i])); };
  emparejar(fuente, escena);
  par.get(p.vrm.humanoid.normalizedHumanBonesRoot)?.removeFromParent(); // the original's rig, copied as dead nodes
  escena.position.set(0, 0, 0); escena.rotation.set(0, 0, 0); escena.scale.set(1, 1, 1);
  escena.updateMatrixWorld(true);
  const huesos: VRMHumanBones = {} as VRMHumanBones;
  for (const [nombre, hueso] of Object.entries(p.vrm.humanoid.humanBones)) {
    const n = hueso && par.get(hueso.node);
    if (n) (huesos as Record<string, { node: THREE.Object3D }>)[nombre] = { node: n };
  }
  const humanoid = new VRMHumanoid(huesos);
  escena.add(humanoid.normalizedHumanBonesRoot);
  if (p.vrm.meta.metaVersion === "0") escena.rotation.y = Math.PI;
  // skinned bounds: three would compute them once from bones that may not be posed yet (and cull the avatar by
  // mistake); the bind-pose sphere with room for arms and hips moving is enough to cull the ones behind you
  escena.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    m.boundingSphere = m.geometry.boundingSphere!.clone();
    m.boundingSphere.radius *= 1.5;
  });
  const raiz = new THREE.Group();
  raiz.name = "avatar-vrm"; // the live meter's census counts it under «personas»
  raiz.add(escena);
  // U13: this copy's own meshes that carry the "aa" shape (there may be none: p.boca is null, or the mesh was
  // pruned by removeUnnecessaryVertices above); `quieta` is its geometry right now, with no shape at all — the
  // very thing to put back once this avatar is not heard any more.
  const boca: Copia["boca"] = [];
  if (p.boca) for (const [original, attr] of p.boca) {
    const malla = par.get(original) as THREE.Mesh | undefined;
    if (malla?.isMesh) boca.push({ malla, attr, quieta: malla.geometry as THREE.BufferGeometry });
  }
  return { raiz, humanoid, mixer: new THREE.AnimationMixer(escena), plantilla: p, boca };
}

/** Free what only this copy owns (its skeleton's bone data); geometry, materials and clips belong to the file. */
export function soltar(c: Copia): void {
  desactivarBoca(c); // never pool a copy with the swapped-in geometry still attached
  c.mixer.stopAllAction();
  c.mixer.uncacheRoot(c.mixer.getRoot());
  c.raiz.removeFromParent();
  c.raiz.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; if (s) s.dispose(); });
}

// U13: the "aa"-only geometry variant is built once per file (lazily, the first time anyone wearing it is heard)
// and shared by however many copies of that file are speaking at once; everyone else keeps the plain, shapeless
// geometry `sinFormas` left behind — nobody pays for it until somebody near is actually heard.
const conBoca = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function geometriaConBoca(quieta: THREE.BufferGeometry, attr: THREE.BufferAttribute): THREE.BufferGeometry {
  let g = conBoca.get(quieta);
  if (!g) { g = quieta.clone(); g.morphAttributes.position = [attr]; conBoca.set(quieta, g); }
  return g;
}
/** U13: bring this copy's mouth shape back (its geometry swaps to the cached `geometriaConBoca` variant, which
 * `Mesh.updateMorphTargets` turns into a one-entry `morphTargetInfluences`); a no-op if it is already on. */
export function activarBoca(c: Copia): void {
  for (const b of c.boca) {
    if (b.malla.geometry !== b.quieta) continue;
    b.malla.geometry = geometriaConBoca(b.quieta, b.attr);
    b.malla.updateMorphTargets();
  }
}
/** U13: put the plain geometry back (same object every other copy of this file already shares: zero extra cost
 * the moment this avatar is not heard any more); a no-op if it is already off. */
export function desactivarBoca(c: Copia): void {
  for (const b of c.boca) {
    if (b.malla.geometry === b.quieta) continue;
    b.malla.geometry = b.quieta;
    b.malla.morphTargetInfluences = undefined;
    b.malla.morphTargetDictionary = undefined;
  }
}
/** U13: how open the mouth is right now (0..1, `avatares-politica.ts`'s `nivelBoca`/`decaerBoca`); does nothing
 * on a copy whose mouth is not active (closed already) or that has no "aa" shape at all. */
export function ponerNivelBoca(c: Copia, nivel: number): void {
  for (const b of c.boca) if (b.malla.morphTargetInfluences) b.malla.morphTargetInfluences[0] = nivel;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const HUESOS_PIE = ["leftFoot", "rightFoot", "leftToes", "rightToes"] as const; // the toes too: crouching stands on the balls of the feet, the ankles rise
/** The lowest foot joint (ankles and toes, raw bones) over `raiz`'s own origin, in metres, or null when the rig has no feet. Four bone positions, no allocation. */
export function pieMasBajo(humanoid: VRM["humanoid"], raiz: THREE.Object3D): number | null {
  raiz.getWorldPosition(_b);
  let min = Infinity;
  for (const nombre of HUESOS_PIE) { const h = humanoid.getRawBoneNode(nombre); if (h) min = Math.min(min, h.getWorldPosition(_a).y - _b.y); }
  return min === Infinity ? null : min;
}

/** t_8217ffea (N2): your own body in VR hides what would be wrong from inside it: the head (the camera is there) and both arms (they
 * would play the walk clip next to your real hands, which manos.ts draws). A raw bone's scale is not touched by the animation or by
 * `humanoid.update()` (they write rotation and position only), so it stays until it is put back. 0.001, never 0: a zero scale makes
 * a skinned vertex's normal NaN. Cheap: three bone scales. */
export function recortarCuerpo(c: Copia, recortar: boolean): void {
  for (const nombre of ["head", "leftUpperArm", "rightUpperArm"] as const) c.humanoid.getRawBoneNode(nombre)?.scale.setScalar(recortar ? 0.001 : 1);
}

/** t_8217ffea (N1): the colour of this avatar's hands, from its own texture: the mean of the texels at the UVs of the vertices that
 * hang (> half the weight) on a hand or a forearm bone. It is the avatar's real skin, flesh or bone or steel, not a guess. Read once
 * (a 128 px downscale of the texture, a few thousand samples), cached on the template; null where it cannot be read (no texture,
 * no canvas, a texture that is not an image), and then the hands keep the default skin. */
export function colorMano(p: Plantilla): number | null {
  if (p.piel !== undefined) return p.piel;
  p.piel = null;
  try {
    if (typeof document === "undefined") return null;
    const h = p.vrm.humanoid;
    const huesos = new Set<THREE.Object3D>();
    for (const n of ["leftHand", "rightHand", "leftLowerArm", "rightLowerArm"] as const) { const b = h.getRawBoneNode(n); if (b) huesos.add(b); }
    if (!huesos.size) return null;
    const muestras: number[] = [];
    const lienzos = new Map<unknown, { d: Uint8ClampedArray; w: number; h: number } | null>();
    p.vrm.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || muestras.length > 3 * 6000) return;
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshLambertMaterial;
      const img = mat?.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
      const uv = m.geometry.attributes.uv, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      if (!img || !uv || !si || !sw) return;
      let px = lienzos.get(img);
      if (px === undefined) {
        const c = document.createElement("canvas"); c.width = c.height = 128;
        const g = c.getContext("2d", { willReadFrequently: true });
        px = null;
        if (g) { g.drawImage(img, 0, 0, 128, 128); px = { d: g.getImageData(0, 0, 128, 128).data, w: 128, h: 128 }; }
        lienzos.set(img, px);
      }
      if (!px) return;
      const huesosMalla = m.skeleton.bones, tinte = mat.color ?? new THREE.Color(1, 1, 1);
      for (let v = 0; v < uv.count; v++) {
        let peso = 0;
        for (let k = 0; k < 4; k++) if (huesos.has(huesosMalla[si.getComponent(v, k)])) peso += sw.getComponent(v, k);
        if (peso <= 0.5) continue;
        const x = Math.min(px.w - 1, Math.max(0, Math.floor((uv.getX(v) % 1 + 1) % 1 * px.w))), y = Math.min(px.h - 1, Math.max(0, Math.floor((uv.getY(v) % 1 + 1) % 1 * px.h)));
        const i = (y * px.w + x) * 4;
        if (px.d[i + 3] < 128) continue;
        muestras.push(px.d[i] * tinte.r, px.d[i + 1] * tinte.g, px.d[i + 2] * tinte.b);
      }
    });
    p.piel = promedioColor(muestras);
  } catch { p.piel = null; }
  return p.piel ?? null;
}

/** Points kept per foot: the extreme vertex of its skin towards each of `SUELA_DIRECCIONES` turns of "down" in the foot's own side view. */
const SUELA_DIRECCIONES = [-90, -60, -30, 0, 30, 60, 90].map((g) => (g * Math.PI) / 180);
const SUELA_PUNTOS = SUELA_DIRECCIONES.length;
/**
 * The sole of each foot at rest: for each foot, the vertices of the skin that follows the ankle or a bone below it (toes), reduced to the ones that would be the lowest
 * whatever the foot's pitch (toe down, flat, heel down): the extreme vertex towards each direction between "forwards" and "backwards" through
 * "down". Each in its ankle bone's own frame, so the lowest of them can be found again every frame from the two ankle bones alone, with no skinning.
 * [left × SUELA_PUNTOS, right × SUELA_PUNTOS] triples; null when the rig has no feet.
 */
function puntosDeSuela(vrm: VRM): Float32Array | null {
  vrm.scene.updateMatrixWorld(true);
  const pies = [vrm.humanoid.getRawBoneNode("leftFoot"), vrm.humanoid.getRawBoneNode("rightFoot")];
  if (!pies[0] || !pies[1]) return null;
  const delPie = (h: THREE.Object3D | null, pie: THREE.Object3D): boolean => { for (let n = h; n; n = n.parent) if (n === pie) return true; return false; }; // the ankle or anything below it (toes: mapped or not)
  const fuera = new Float32Array(6 * SUELA_PUNTOS);
  const v = new THREE.Vector3(), enPie: THREE.Vector3[][] = [[], []];
  vrm.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.skeleton) return;
    const pos = m.geometry.attributes.position, idx = m.geometry.attributes.skinIndex, pes = m.geometry.attributes.skinWeight;
    if (!idx || !pes) return;
    for (let i = 0; i < pos.count; i++) {
      let mejor = 0, w = -1;
      for (let k = 0; k < 4; k++) { const wk = pes.getComponent(i, k); if (wk > w) { w = wk; mejor = k; } }
      const hueso = m.skeleton.bones[idx.getComponent(i, mejor)];
      const lado = delPie(hueso, pies[0]!) ? 0 : delPie(hueso, pies[1]!) ? 1 : -1;
      if (lado < 0) continue;
      m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
      enPie[lado].push(v.clone());
    }
  });
  for (let lado = 0; lado < 2; lado++) {
    const vs = enPie[lado];
    if (vs.length < 8) return null;
    const inv = new THREE.Matrix4().copy(pies[lado]!.matrixWorld).invert();
    SUELA_DIRECCIONES.forEach((g, k) => {
      const dy = -Math.cos(g), dz = Math.sin(g); // "down" turned by g towards the front (+z)
      let mejor = vs[0], d = -Infinity;
      for (const p of vs) { const e = p.y * dy + p.z * dz; if (e > d) { d = e; mejor = p; } }
      new THREE.Vector3().copy(mejor).applyMatrix4(inv).toArray(fuera, (lado * SUELA_PUNTOS + k) * 3);
    });
  }
  return fuera;
}

/** What the gait polish does to one copy between frames (see avatares-politica.ts `esMarcha`): the fade 0…1 and the head's slow average. */
export type Ajuste = { marcha: number; cuello: THREE.Quaternion; cabeza: THREE.Quaternion; listo: boolean; suela: number; /** how far each ankle is held up (m, negative = reached down onto a lower tread): [left, right] */ pies: [number, number]; /** how far the whole body is held up (m) where a leg cannot bend any further to bring its ankle up */ cuerpo: number; /** how far the body is drawn under the simulation's height, where the stair's step is not yet under its centre (m) */ caida: number; inclinar: number; ladear: number; vAntes: number; rumboAntes: number; /** how much of the relaxed hand the fingers wear (0…1) */ manos: number };
export const nuevoAjuste = (): Ajuste => ({ marcha: 0, cuello: new THREE.Quaternion(), cabeza: new THREE.Quaternion(), listo: false, suela: 0, pies: [0, 0], cuerpo: 0, caida: 0, inclinar: 0, ladear: 0, vAntes: 0, rumboAntes: 0, manos: 0 });

type DedoNodo = { hueso: THREE.Object3D; dedo: (typeof DEDOS)[number]; junta: 0 | 1 | 2; der: boolean };
const _dedos = new WeakMap<Copia, DedoNodo[]>(); // the 30 finger bones of a copy, found once
const _qd = new THREE.Quaternion(), _ejeZ = new THREE.Vector3(0, 0, 1);
/**
 * After the mixer, before `humanoid.update()`: put the fingers `peso` (0…1) of the way from what the clip drew to the relaxed hand of
 * mano-pose.ts (gently curled, each finger a little different). Normalized bones: the fingers rest along ±x and curl about z, towards the
 * palm side (down in the T-pose), mirrored on the right hand and on a VRM 0.x rig exactly like the arms. No allocation after the first call.
 */
export function manosRelajadas(c: Copia, peso: number): void {
  if (!(peso > 0)) return;
  let lista = _dedos.get(c);
  if (!lista) {
    lista = [];
    for (const lado of ["left", "right"] as const) for (const d of DEDOS) HUESOS_DEDO[d].forEach((n, j) => {
      const hueso = c.humanoid.getNormalizedBoneNode((lado + n[0].toUpperCase() + n.slice(1)) as keyof VRMHumanBones);
      if (hueso) lista!.push({ hueso, dedo: d, junta: j as 0 | 1 | 2, der: lado === "right" });
    });
    _dedos.set(c, lista);
  }
  const e = c.plantilla.vrm.meta.metaVersion === "0" ? -1 : 1;
  for (const f of lista) {
    const rad = curvaRad(f.dedo, f.junta, 0, f.der);
    _qd.setFromAxisAngle(_ejeZ, (f.der ? 1 : -1) * e * rad);
    f.hueso.quaternion.slerp(_qd, peso);
  }
}

const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _qh = new THREE.Quaternion(), _arriba = new THREE.Vector3();
/**
 * After the mixer, before `humanoid.update()`: squeeze the hips' bounce towards `caderaMin`, pull the upper arms in by `brazos` rad and replace
 * the head's and neck's quick turning by their slow average (`quieta`, `alfa` = how far the average moves this step). Normalized bones only
 * (they are all in the same T-pose frame whatever the file), no allocation.
 */
export function ajustarMarcha(c: Copia, aj: Ajuste, o: { caderaMin: number | undefined; rebote: number; brazos: number; quieta: number; alfa: number; inclinar?: number; ladear?: number }): void {
  const h = c.humanoid;
  // a VRM 0.x file keeps its own frame on the normalized rig: it faces -z, its left is -x (VRM 1.0: +z and +x). Every axis below is written for +z
  // and mirrored by `e` (x and z flip) for the other, so the arms go DOWN, the knees bend BACK and the lean tips FORWARD in both.
  const e = c.plantilla.vrm.meta.metaVersion === "0" ? -1 : 1;
  const cadera = h.getNormalizedBoneNode("hips");
  if (cadera && o.caderaMin !== undefined && o.rebote < 1) {
    const y = o.caderaMin + o.rebote * (cadera.position.y - o.caderaMin), d = cadera.position.y - y;
    if (d > 0.002) { // the hips go down and the ankles stay where the clip put them: the knees bend (else the feet would sink and the sole lift would bring the bounce back)
      _arriba.set(0, 1, 0).applyQuaternion(_qh.copy(cadera.quaternion).invert());
      for (const lado of ["left", "right"] as const) {
        const su = h.getNormalizedBoneNode(`${lado}UpperLeg`), inf = h.getNormalizedBoneNode(`${lado}LowerLeg`), pie = h.getNormalizedBoneNode(`${lado}Foot`);
        if (su && inf && pie) bajarCadera({ superior: su, inferior: inf, pie }, _arriba, d, e);
      }
    }
    cadera.position.y = y;
  }
  // an arm whose rest pose already hangs (the Polybot's, 38°) is lifted back by that much, always: every clip turns the arm down from a flat T-pose
  for (const lado of ["left", "right"] as const) {
    const arm = h.getNormalizedBoneNode(`${lado}UpperArm`), fore = h.getNormalizedBoneNode(`${lado}LowerArm`);
    if (!arm || !fore) continue;
    const lift = brazoReposoRad(fore.position.x, fore.position.y);
    if (lift > 0) arm.quaternion.premultiply(_q.set(0, 0, (lado === "left" ? 1 : -1) * e * Math.sin(lift / 2), Math.cos(lift / 2)));
  }
  if (o.brazos > 0) {
    const medio = o.brazos / 2;
    const izq = h.getNormalizedBoneNode("leftUpperArm"), der = h.getNormalizedBoneNode("rightUpperArm");
    if (izq) izq.quaternion.premultiply(_q.set(0, 0, -e * Math.sin(medio), Math.cos(medio))); // the left arm points to +x (−x on a VRM 0.x rig): down is a turn about −z (+z)
    if (der) der.quaternion.premultiply(_q.set(0, 0, e * Math.sin(medio), Math.cos(medio)));
  }
  if (o.inclinar || o.ladear) { // the lean: the spine tips forward (about +x) and to the body's left (about −z); the legs and the head's own steadying are left alone
    const sp = h.getNormalizedBoneNode("spine");
    if (sp) {
      if (o.inclinar) sp.quaternion.premultiply(_q.set(e * Math.sin((o.inclinar ?? 0) / 2), 0, 0, Math.cos((o.inclinar ?? 0) / 2)));
      if (o.ladear) sp.quaternion.premultiply(_q.set(0, 0, -e * Math.sin((o.ladear ?? 0) / 2), Math.cos((o.ladear ?? 0) / 2)));
    }
  }
  for (const [nombre, media] of [["neck", aj.cuello], ["head", aj.cabeza]] as const) {
    const n = h.getNormalizedBoneNode(nombre);
    if (!n) continue;
    if (!aj.listo) media.copy(n.quaternion); else media.slerp(n.quaternion, o.alfa);
    if (o.quieta > 0) n.quaternion.slerp(media, o.quieta);
  }
  aj.listo = true;
}

/** The lowest of the sole points over the avatar's root (m; negative = under the ground), or null without feet. Call after `humanoid.update()`. */
export function suelaMasBaja(c: Copia): number | null {
  const s = c.plantilla.suela;
  if (!s) return null;
  c.raiz.getWorldPosition(_p);
  const base = _p.y;
  let min = Infinity;
  for (let lado = 0; lado < 2; lado++) {
    const pie = c.humanoid.getRawBoneNode(lado === 0 ? "leftFoot" : "rightFoot");
    if (!pie) continue;
    pie.updateWorldMatrix(true, false);
    for (let k = 0; k < SUELA_PUNTOS; k++) { _p.fromArray(s, (lado * SUELA_PUNTOS + k) * 3).applyMatrix4(pie.matrixWorld); min = Math.min(min, _p.y - base); }
  }
  return min === Infinity ? null : min;
}

const _pp = new THREE.Vector3();
/**
 * Keep each foot out of the SLOPE it steps on (QA 7-12: «las cuestas las sube, pero se le siguen enterrando los pies»). `suelaMasBaja` + the body lift
 * only know a flat floor at the root's height, so on a ramp the foot reaching uphill (or any foot ahead of the body) goes under the surface by
 * reach × tan(slope). Here every sole point is compared with the surface under THAT point (`superficie(x, z)` = the walkable height, m): the
 * deepest one says how far the ankle must come up, and the knee bends for it with the hips staying put (the same two-bone solve as `bajarCadera`).
 * Only ever lifts (a foot above the surface is left to the clip). `raizY` = the world height the root will have this frame. Call after
 * `humanoid.update()` and the body lift; returns true when a leg changed, so the caller runs `humanoid.update()` once more.
 * `meta` = how far each ankle must come up now (m), `aj.pies` = the smoothed value (rises at once, relaxes in a few frames).
 */
export function ajustarPies(c: Copia, aj: Ajuste, o: { raizY: number; superficie: (x: number, z: number) => number; dt: number; max: number; sube: number; baja: number; /** rate (1/s) at which a planted foot reaches down onto a lower tread */ bajaPie: number }): boolean {
  const s = c.plantilla.suela;
  if (!s) return false;
  const e = c.plantilla.vrm.meta.metaVersion === "0" ? -1 : 1;
  c.raiz.getWorldPosition(_p);
  const base = _p.y;
  let cambio = false, cuerpo = 0;
  for (let lado = 0; lado < 2; lado++) {
    const pie = c.humanoid.getRawBoneNode(lado === 0 ? "leftFoot" : "rightFoot");
    if (!pie) continue;
    pie.updateWorldMatrix(true, false);
    let falta = 0, hueco = Infinity, bajo = Infinity;
    for (let k = 0; k < SUELA_PUNTOS; k++) {
      _pp.fromArray(s, (lado * SUELA_PUNTOS + k) * 3).applyMatrix4(pie.matrixWorld);
      const sup = o.superficie(_pp.x, _pp.z), y = _pp.y - base + o.raizY;
      bajo = Math.min(bajo, _pp.y - base);
      if (Number.isFinite(sup)) { falta = Math.max(falta, sup - y); hueco = Math.min(hueco, y - sup); }
    }
    // up out of a surface (as before), or down onto a tread lower than the floor the clip planted the foot on (stairs)
    const meta = metaPie(falta, hueco, bajo, o.max);
    const d = meta - aj.pies[lado];
    aj.pies[lado] = Math.abs(d) < 0.0005 ? meta : aj.pies[lado] + d * (1 - Math.exp(-(d > 0 ? o.sube : meta < 0 ? o.bajaPie : o.baja) * Math.max(0, o.dt)));
    // what the ankle cannot do (past `max`, or a knee already as bent as the solve allows) the whole body does instead: a hip that rises on a steep slope
    // is a walker climbing, a foot under the slope is a bug
    let pendiente = Math.max(0, falta - Math.max(0, aj.pies[lado]));
    if (Math.abs(aj.pies[lado]) >= 0.002) {
      const nombre = lado === 0 ? "left" : "right", h = c.humanoid;
      const su = h.getNormalizedBoneNode(`${nombre}UpperLeg` as "leftUpperLeg"), inf = h.getNormalizedBoneNode(`${nombre}LowerLeg` as "leftLowerLeg"), pi = h.getNormalizedBoneNode(`${nombre}Foot` as "leftFoot"), cad = h.getNormalizedBoneNode("hips");
      if (su && inf && pi && cad) {
        pi.updateWorldMatrix(true, false);
        const y0 = _pp.setFromMatrixPosition(pi.matrixWorld).y;
        _arriba.set(0, 1, 0).applyQuaternion(_qh.copy(cad.quaternion).invert());
        if (bajarCadera({ superior: su, inferior: inf, pie: pi }, _arriba, aj.pies[lado], e)) cambio = true;
        su.updateWorldMatrix(true, true);
        if (aj.pies[lado] > 0) pendiente += Math.max(0, aj.pies[lado] - (_pp.setFromMatrixPosition(pi.matrixWorld).y - y0)); // the rise the knee could not make
      } else if (aj.pies[lado] > 0) pendiente += aj.pies[lado];
    }
    cuerpo = Math.max(cuerpo, pendiente);
  }
  // a leg that stops short also swings the foot a little sideways (into a rising slope), and a foot reached down onto a tread turns the thigh and the foot with it:
  // look again at the pose as it is now. What is still under the surface comes from the body (a foot that rose) or from the ankle itself (a foot that reached down:
  // it never leaves a sole inside a step)
  const bajando = aj.pies[0] < -0.002 || aj.pies[1] < -0.002;
  if (cuerpo > 0.001 || bajando) {
    c.humanoid.update();
    c.raiz.getWorldPosition(_p);
    const hoy = _p.y;
    for (let lado = 0; lado < 2; lado++) {
      const pie = c.humanoid.getRawBoneNode(lado === 0 ? "leftFoot" : "rightFoot");
      if (!pie) continue;
      pie.updateWorldMatrix(true, false);
      let falta = 0;
      for (let k = 0; k < SUELA_PUNTOS; k++) {
        _pp.fromArray(s, (lado * SUELA_PUNTOS + k) * 3).applyMatrix4(pie.matrixWorld);
        const sup = o.superficie(_pp.x, _pp.z);
        if (Number.isFinite(sup)) falta = Math.max(falta, sup - (_pp.y - hoy + o.raizY + cuerpo));
      }
      if (aj.pies[lado] < -0.002) { // the reaching foot: bring up what is still under the tread (edge check), the body stays where it is
        if (!(falta > 0.004)) continue;
        const nombre = lado === 0 ? "left" : "right", h = c.humanoid;
        const su = h.getNormalizedBoneNode(`${nombre}UpperLeg` as "leftUpperLeg"), inf = h.getNormalizedBoneNode(`${nombre}LowerLeg` as "leftLowerLeg"), pi = h.getNormalizedBoneNode(`${nombre}Foot` as "leftFoot"), cad = h.getNormalizedBoneNode("hips");
        if (!su || !inf || !pi || !cad) continue;
        _arriba.set(0, 1, 0).applyQuaternion(_qh.copy(cad.quaternion).invert());
        const yAntes = (pi.updateWorldMatrix(true, false), _pp.setFromMatrixPosition(pi.matrixWorld).y);
        const pedido = Math.min(falta, o.max);
        if (bajarCadera({ superior: su, inferior: inf, pie: pi }, _arriba, pedido, e)) {
          aj.pies[lado] += pedido;
          // a short leg's knee stops at its limit before the ankle is where it was asked: what it did not bring up (the sole would stay in the tread's edge) the body does
          su.updateWorldMatrix(true, true);
          cuerpo += Math.max(0, falta - Math.max(0, _pp.setFromMatrixPosition(pi.matrixWorld).y - yAntes));
        } else cuerpo += falta;
      } else if (falta > 0) cuerpo += falta;
    }
    cambio = true;
  }
  aj.cuerpo = cuerpo > aj.cuerpo ? cuerpo : acercarA(aj.cuerpo, cuerpo, o.dt, o.baja);
  return cambio;
}
