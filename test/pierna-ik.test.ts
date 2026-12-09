// pierna-ik: lowering the hips with the ankle held still, by bending the knee.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three/webgpu";
import { bajarCadera, RODILLA_MAX_RAD } from "../packages/render/src/pierna-ik.ts";

const cadena = (rodilla = 0.3) => {
  const hips = new THREE.Object3D(), su = new THREE.Object3D(), inf = new THREE.Object3D(), pie = new THREE.Object3D();
  hips.add(su); su.add(inf); inf.add(pie);
  su.position.set(0.09, -0.05, 0); inf.position.set(0, -0.42, 0); pie.position.set(0, -0.42, 0);
  su.quaternion.setFromEuler(new THREE.Euler(-0.2, 0, 0.05)); inf.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rodilla);
  pie.quaternion.setFromEuler(new THREE.Euler(0.4, 0.1, 0));
  hips.updateMatrixWorld(true);
  return { hips, su, inf, pie };
};
const mundo = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const rotMundo = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion());

test("the ankle stays put, the foot keeps its world rotation, the hips end lower", () => {
  for (const [d, rodilla] of [[0.04, 0.3], [0.1, 0.8], [-0.02, 0.5], [0.06, 0]] as const) {
    const c = cadena(rodilla);
    const tobillo = mundo(c.pie), rot = rotMundo(c.pie);
    assert.equal(bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), d), true);
    c.hips.position.y -= d; c.hips.updateMatrixWorld(true);
    assert.ok(mundo(c.pie).distanceTo(tobillo) < 2e-3, `ankle moved ${mundo(c.pie).distanceTo(tobillo)} for d=${d}, knee=${rodilla}`);
    assert.ok(rotMundo(c.pie).angleTo(rot) < 1e-3, "foot rotation kept");
  }
});

test("the knee bends the right way and never past its limit; a chain that is not a straight leg is refused", () => {
  const c = cadena(0.2);
  bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), 0.08);
  const e = new THREE.Euler().setFromQuaternion(c.inf.quaternion);
  assert.ok(e.x > 0.2 && e.x <= RODILLA_MAX_RAD, `knee ${e.x}`);
  const raro = cadena(); raro.pie.position.set(0.3, 0, 0);
  assert.equal(bajarCadera({ superior: raro.su, inferior: raro.inf, pie: raro.pie }, new THREE.Vector3(0, 1, 0), 0.05), false);
});

// live QA (2026-12-05): while walking the thighs twisted and the skirt on them was lost. The knee hinge is the thigh's own +x: the
// solve may swing the thigh to put the ankle where it was, but must keep the twist the animation gave it.
const hinge = (o: THREE.Object3D) => new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion);
const grados = (rad: number) => (rad * 180) / Math.PI;

test("the thigh keeps its twist: the knee hinge stays within a few degrees, straight leg or bent", () => {
  for (const torsion of [0, 0.15, -0.3, 0.6]) {
    for (const rodilla of [0, 0.05, 0.4, 1.0]) {
      for (const d of [0.01, 0.03, 0.06]) {
        const c = cadena(rodilla);
        c.su.quaternion.setFromEuler(new THREE.Euler(-0.3, torsion, 0.06, "YXZ")); // the thigh twisted about its own axis
        c.hips.updateMatrixWorld(true);
        const antes = hinge(c.su);
        assert.equal(bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), d), true);
        const giro = grados(antes.angleTo(hinge(c.su)));
        assert.ok(giro < 12, `twist ${torsion}, knee ${rodilla}, d ${d}: the hinge turned ${giro.toFixed(1)}°`);
      }
    }
  }
});

test("the thighs keep their spread in the frontal plane while the hips go down", () => {
  const lado = (x: number) => {
    const c = cadena(0.1); c.su.position.x = x;
    c.su.quaternion.setFromEuler(new THREE.Euler(-0.25, 0, x > 0 ? 0.04 : -0.04)); c.hips.updateMatrixWorld(true);
    const frente = () => { const k = c.inf.getWorldPosition(new THREE.Vector3()).sub(c.su.getWorldPosition(new THREE.Vector3())); return Math.atan2(k.x, -k.y); };
    const antes = frente();
    bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), 0.04); c.hips.updateMatrixWorld(true);
    return { antes, despues: frente() };
  };
  const i = lado(0.09), d = lado(-0.09);
  const sepAntes = grados(i.antes - d.antes), sepDespues = grados(i.despues - d.despues);
  assert.ok(Math.abs(sepDespues - sepAntes) < 3, `thigh spread ${sepAntes.toFixed(1)}° → ${sepDespues.toFixed(1)}°`);
});

test("on a rig that faces -z (a VRM 0.x file) the knee bends about -x, so the shin still goes back", () => {
  const hips = new THREE.Object3D(), su = new THREE.Object3D(), inf = new THREE.Object3D(), pie = new THREE.Object3D();
  hips.add(su); su.add(inf); inf.add(pie);
  su.position.set(-0.09, -0.05, 0); inf.position.set(0, -0.42, 0); pie.position.set(0, -0.42, 0);
  inf.quaternion.setFromAxisAngle(new THREE.Vector3(-1, 0, 0), 0.2); // the clip's own knee, bent about -x
  hips.updateMatrixWorld(true);
  const tobillo = mundo(pie);
  assert.equal(bajarCadera({ superior: su, inferior: inf, pie }, new THREE.Vector3(0, 1, 0), 0.06, -1), true);
  hips.position.y -= 0.06; hips.updateMatrixWorld(true);
  assert.ok(mundo(pie).distanceTo(tobillo) < 2e-3, "ankle held");
  const giro = new THREE.Euler().setFromQuaternion(inf.quaternion);
  assert.ok(giro.x < -0.2 && giro.x >= -RODILLA_MAX_RAD, `knee ${giro.x}: bent further about -x`);
});

// Lane G (2026-12-05): measured on the catalogue, three of the four house avatars have a leg that is NOT dead straight at rest (cosine of the
// knee and ankle offsets: Astrodisco 0.95, Skelly 0.95, Polybot 0.88; Nomad 0.99). The solve refused them (< 0.98), so only the Nomad got
// its knees bent when the bounce was squeezed: on the others the hips dipped, the feet sank and the sole lift gave the bounce back.
const RESTOS = {
  nomad: { su: [0.082, 0.012, -0.006], A: [0.016, -0.467, -0.023], B: [-0.012, -0.345, 0.041], e: -1 },
  skelly: { su: [0.086, -0.058, 0], A: [0.015, -0.398, -0.041], B: [-0.015, -0.302, 0.062], e: -1 },
  astrodisco: { su: [0.091, -0.051, 0.004], A: [0.016, -0.422, -0.049], B: [-0.016, -0.335, 0.069], e: -1 },
  polybot: { su: [0.051, -0.043, 0.003], A: [0.056, -0.103, -0.002], B: [0, -0.206, 0], e: -1 },
} as const;
const cadenaReposo = (r: { su: readonly number[]; A: readonly number[]; B: readonly number[]; e: number }, rodilla: number) => {
  const hips = new THREE.Object3D(), su = new THREE.Object3D(), inf = new THREE.Object3D(), pie = new THREE.Object3D();
  hips.add(su); su.add(inf); inf.add(pie);
  su.position.set(r.su[0], r.su[1], r.su[2]); inf.position.set(r.A[0], r.A[1], r.A[2]); pie.position.set(r.B[0], r.B[1], r.B[2]);
  inf.quaternion.setFromAxisAngle(new THREE.Vector3(r.e, 0, 0), rodilla); // the clip's own knee, bent the way this rig bends it
  su.quaternion.setFromEuler(new THREE.Euler(-r.e * 0.25, 0, 0.03));
  hips.updateMatrixWorld(true);
  return { hips, su, inf, pie };
};

test("every catalogue rest pose gets its knees bent: the ankle stays put when the hips go down", () => {
  for (const [nombre, r] of Object.entries(RESTOS)) {
    for (const [d, rodilla] of [[0.02, 0.2], [0.05, 0.6], [0.03, 0]] as const) {
      const c = cadenaReposo(r, rodilla);
      const tobillo = mundo(c.pie), rot = rotMundo(c.pie);
      assert.equal(bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), d, r.e as -1), true, `${nombre}: refused`);
      c.hips.position.y -= d; c.hips.updateMatrixWorld(true);
      assert.ok(mundo(c.pie).distanceTo(tobillo) < 3e-3, `${nombre} d=${d} knee=${rodilla}: ankle moved ${(mundo(c.pie).distanceTo(tobillo) * 1000).toFixed(1)} mm`);
      assert.ok(rotMundo(c.pie).angleTo(rot) < 1e-3, `${nombre}: foot rotation kept`);
    }
  }
});

test("a bow-legged rest pose (Polybot) bends the shin back, not forward, and stays inside the knee limit", () => {
  const r = RESTOS.polybot, c = cadenaReposo(r, 0.3);
  bajarCadera({ superior: c.su, inferior: c.inf, pie: c.pie }, new THREE.Vector3(0, 1, 0), 0.03, -1);
  const giro = new THREE.Euler().setFromQuaternion(c.inf.quaternion);
  assert.ok(giro.x < -0.01 && giro.x >= -RODILLA_MAX_RAD, `knee ${giro.x}`);
});
