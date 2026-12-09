// A3: the baked crowd (vertex animation texture) carries a SKINNED normal per vertex per frame, packed in the `w` of
// each position texel (packages/render/src/vat-normals.ts). Before, the figure lit with its rest-pose normals, so an
// arm that swung or a body that turned lit as if still. Pure CPU: the bake runs in node; the shader decode has a CPU
// twin (`unpackNormal`) tested here against the packing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { packNormal, unpackNormal, vatBytes } from "../packages/render/src/vat-normals.ts";
import { bakeVat, createVatCrowd, type Gltf } from "../packages/render/src/crowd.ts";

const deg = (a: [number, number, number], b: [number, number, number]) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;

test("a packed normal is an integer float32 holds exactly, and comes back within 0.1 degrees on the whole sphere", () => {
  let worst = 0;
  const rng = (() => { let s = 12345; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
  const dirs: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.577, 0.577, -0.577], [-0.3, -0.2, -0.93]];
  for (let i = 0; i < 20000; i++) { const x = rng() * 2 - 1, y = rng() * 2 - 1, z = rng() * 2 - 1, l = Math.hypot(x, y, z); if (l > 0.05) dirs.push([x / l, y / l, z / l]); }
  for (const d of dirs) {
    const l = Math.hypot(...d), n: [number, number, number] = [d[0] / l, d[1] / l, d[2] / l];
    const w = packNormal(...n);
    assert.ok(Number.isInteger(w) && w >= 0 && w < 2 ** 24, `packed ${w} must be an integer below 2^24`);
    assert.equal(Math.fround(w), w, "a float32 must hold it exactly");
    const back = unpackNormal(w);
    assert.ok(Math.abs(Math.hypot(...back) - 1) < 1e-6, "unit length");
    worst = Math.max(worst, deg(n, back));
  }
  assert.ok(worst < 0.1, `worst angular error ${worst.toFixed(4)} deg`);
  assert.deepEqual(unpackNormal(packNormal(0, 0, 0)).map((x) => Math.round(x * 1000) / 1000 + 0), [0, 1, 0], "a zero vector packs as up, never as NaN");
  assert.deepEqual(unpackNormal(packNormal(NaN, 1, 2)).map((x) => Math.round(x * 1000) / 1000 + 0), [0, 1, 0]);
});

/** Two bones, the upper one turns 90 degrees about Z in one second; a strip of four vertices whose normals look along +X. */
function brazo(): Gltf {
  const b0 = new THREE.Bone(), b1 = new THREE.Bone();
  b1.position.y = 1; b0.add(b1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ color: 0xff0000 }));
  const scene = new THREE.Group();
  scene.add(b0, mesh);
  mesh.bind(new THREE.Skeleton([b0, b1]));
  const q = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
  const clip = new THREE.AnimationClip("Gira", 1, [new THREE.QuaternionKeyframeTrack(`${b1.name || b1.uuid}.quaternion`, [0, 1], [...q(0).toArray(), ...q(Math.PI / 2).toArray()])]);
  b1.name = b1.name || b1.uuid;
  return { scene, animations: [clip] };
}

const texel = (bake: ReturnType<typeof bakeVat>, frame: number, vertex: number) => {
  const d = bake.tex.image.data as Float32Array, o = (((vertex / bake.width) | 0) + frame * bake.rows) * bake.width * 4 + (vertex % bake.width) * 4;
  return { pos: [d[o], d[o + 1], d[o + 2]] as [number, number, number], w: d[o + 3] };
};

test("the bake stores the skinned normal of every frame: a bone that turns turns the normals of its vertices", () => {
  const bake = bakeVat(brazo(), "Gira", 30, 2);
  assert.equal(bake.frames, 30);
  const at = (f: number, v: number) => unpackNormal(texel(bake, f, v).w);
  // vertices 0 and 1 follow the fixed bone: they never turn
  for (const f of [0, 10, 29]) assert.ok(deg(at(f, 0), [1, 0, 0]) < 0.1, `fixed bone, frame ${f}`);
  // vertices 2 and 3 follow the upper bone: at frame f it has turned (f / 30) * 90 degrees about +Z, +X -> (cos, sin, 0)
  for (const f of [0, 7, 15, 22, 29]) {
    const a = (f / 30) * (Math.PI / 2), want: [number, number, number] = [Math.cos(a), Math.sin(a), 0];
    assert.ok(deg(at(f, 2), want) < 0.2, `upper bone, frame ${f}: ${at(f, 2).map((x) => x.toFixed(3))} vs ${want.map((x) => x.toFixed(3))}`);
    assert.ok(deg(at(f, 3), want) < 0.2);
  }
  // the position is still the position: the weights moved the tip, and the w channel no longer holds a constant
  assert.ok(texel(bake, 29, 3).pos[0] < texel(bake, 0, 3).pos[0] - 0.5, "tip swings toward -X as the bone turns");
  assert.notEqual(texel(bake, 0, 2).w, texel(bake, 29, 2).w);
});

test("a figure that is not skinned turns its normals with the node that animates it", () => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  mesh.name = "caja";
  const scene = new THREE.Group(); scene.add(mesh);
  const clip = new THREE.AnimationClip("Vuelta", 1, [new THREE.QuaternionKeyframeTrack("caja.quaternion", [0, 1], [0, 0, 0, 1, ...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).toArray()])]);
  const bake = bakeVat({ scene, animations: [clip] }, "Vuelta", 30, 1);
  // vertex 0 of a box is on the +X face: normal +X at the start, about -X by the last frame (176 of 180 degrees about Y)
  assert.ok(deg(unpackNormal(texel(bake, 0, 0).w), [1, 0, 0]) < 0.1);
  const a = (29 / 30) * Math.PI;
  assert.ok(deg(unpackNormal(texel(bake, 29, 0).w), [Math.cos(a), 0, -Math.sin(a)]) < 0.2);
});

test("the robot: posed normals agree with the posed triangles at least as well as the rest-pose normals did, and cost no extra memory", async () => {
  const glb = readFileSync(new URL("../activos/robot/RobotExpressive.glb", import.meta.url));
  const g = await new Promise<Gltf>((ok, mal) => new GLTFLoader().parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer, "", ok as never, mal));
  const bake = bakeVat(g, "Walking", 30, 1.7);
  const idx = bake.geometry.index!, rest = bake.geometry.getAttribute("normal");
  const d = bake.tex.image.data as Float32Array;
  const tri = idx.count / 3;
  // for a frame: the share of triangles whose geometric normal points the same side as the mean of their three vertex normals
  const agreement = (f: number, usar: (v: number) => [number, number, number]) => {
    let ok = 0, n = 0;
    const P = (v: number) => { const o = (((v / bake.width) | 0) + f * bake.rows) * bake.width * 4 + (v % bake.width) * 4; return new THREE.Vector3(d[o], d[o + 1], d[o + 2]); };
    for (let t = 0; t < tri; t++) {
      const a = idx.getX(t * 3), b = idx.getX(t * 3 + 1), c = idx.getX(t * 3 + 2);
      const pa = P(a), pb = P(b), pc = P(c);
      const gn = pb.clone().sub(pa).cross(pc.clone().sub(pa));
      if (gn.length() < 1e-9) continue;
      gn.normalize();
      const na = usar(a), nb = usar(b), nc = usar(c);
      const m = new THREE.Vector3(na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]).normalize();
      n++; if (gn.dot(m) > 0.2) ok++;
    }
    return ok / n;
  };
  const w = (f: number) => (v: number) => unpackNormal(d[(((v / bake.width) | 0) + f * bake.rows) * bake.width * 4 + (v % bake.width) * 4 + 3]);
  const restN = (v: number): [number, number, number] => [rest.getX(v), rest.getY(v), rest.getZ(v)];
  let worstPosed = 1, bestGain = 0;
  for (const f of [0, 5, 10, 15, 20, 25, bake.frames - 1]) {
    const posed = agreement(f, w(f)), old = agreement(f, restN);
    worstPosed = Math.min(worstPosed, posed);
    bestGain = Math.max(bestGain, posed - old);
    assert.ok(posed >= old - 0.005, `frame ${f}: posed ${posed.toFixed(3)} vs rest ${old.toFixed(3)}`);
  }
  assert.ok(worstPosed > 0.9, `posed normals must agree with the posed surface (worst frame ${worstPosed.toFixed(3)})`);
  assert.ok(bestGain > 0.01, `at some frame the rest normals must have been visibly wrong (gain ${bestGain.toFixed(3)})`);
  // memory: the normal rides in the existing texel
  const m = vatBytes(bake.width, bake.rows, bake.frames);
  assert.equal(bake.bytes, m.texture);
  assert.equal(bake.bytes, bake.width * bake.rows * bake.frames * 16);
  console.log(`# robot VAT: ${bake.verts} verts, ${bake.frames} frames, texture ${bake.bytes} B (${(bake.bytes / 1048576).toFixed(2)} MiB) = unchanged by A3; a second float texture would be ${m.ifNormalsWereASecondFloatTexture} B, a second 8-bit one ${m.ifNormalsWereASecondByteTexture} B; worst posed agreement ${worstPosed.toFixed(3)}, best gain over rest normals ${bestGain.toFixed(3)}; bake ${bake.ms} ms`);
});

test("the crowd material takes its normal from the texture and keeps one draw call", () => {
  const bake = bakeVat(brazo(), "Gira", 30, 2);
  const crowd = createVatCrowd(bake, 1000);
  const mat = crowd.mesh.material as THREE.MeshStandardNodeMaterial;
  assert.ok(mat.positionNode, "position from the texture");
  assert.ok(mat.normalNode, "normal from the texture too (A3)");
  assert.equal((crowd.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount, 1000, "one mesh, 1000 figures: one draw call");
  crowd.set(0, 1, 2, 0.5, 0.25); crowd.commit(1.5);
});
