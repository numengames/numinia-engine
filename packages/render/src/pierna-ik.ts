// pierna-ik: lower an avatar's hips while the ankle stays where the animation put it, by bending the knee (a two-bone solve on the
// normalized rig, whose legs rest straight down and whose knees bend about +x when the rig faces +z, about -x when it faces -z: a VRM 0.x
// file, and every house avatar is one). It lets the walk and the run bounce less (the head
// rides on the hips) without the feet sinking into the ground. No allocation per call: the temporaries below are reused.
import * as THREE from "three/webgpu";

export type Pierna = { superior: THREE.Object3D; inferior: THREE.Object3D; pie: THREE.Object3D };

const _eje = new THREE.Vector3(1, 0, 0); // the knee's hinge for the rig being solved (see `adelante`)
const _fold = new THREE.Vector3(), _t = new THREE.Vector3(), _p0 = new THREE.Vector3(), _kn = new THREE.Vector3(), _ko = new THREE.Vector3(), _c = new THREE.Vector3();
const _qr = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _qf = new THREE.Quaternion();

/** Least cosine between the knee's and the ankle's rest offsets the solve accepts (0.7 = a rest knee bent up to 45°; the catalogue's worst is 0.88). */
export const REPOSO_COS_MIN = 0.7;

/** Most the knee is asked to bend (rad): past this the leg would look folded, so the hips simply stay higher. */
export const RODILLA_MAX_RAD = 2.2;

/**
 * Lower the hips by `d` metres (negative raises them) with the ankle fixed in the world. `arriba` = world up expressed in the hips' frame.
 * Call it on the nodes' LOCAL transforms (after the mixer, before `humanoid.update()`), once per leg, BEFORE moving the hips' position.
 * `adelante` = which way the normalized rig faces: +1 for +z (a VRM 1.0 file), -1 for -z (a VRM 0.x file, whose normalized bones keep the
 * file's own frame): the knee bends so the shin goes BACK, which is about +x in the first and about -x in the second. Getting it the
 * wrong way round bends every knee backwards (measured: the knee 16 cm behind the hip-ankle line instead of 15 cm in front).
 * The rest pose need not be dead straight (measured on the catalogue: the knee offset and the ankle offset make 0.88 to 0.99 of a cosine): the
 * knee angle is solved on the chain's REAL rest offsets, not on a straight leg. Returns false (and changes nothing) when the rest leg is bent
 * past REPOSO_COS_MIN (a folded or odd chain the solve cannot use).
 */
export function bajarCadera(p: Pierna, arriba: THREE.Vector3, d: number, adelante: 1 | -1 = 1): boolean {
  if (!(Math.abs(d) > 1e-5)) return true;
  _eje.set(adelante < 0 ? -1 : 1, 0, 0);
  const cu = p.superior.position, A = p.inferior.position, B = p.pie.position;
  const L1 = A.length(), L2 = B.length();
  if (L1 < 1e-3 || L2 < 1e-3 || A.dot(B) / (L1 * L2) < REPOSO_COS_MIN) return false; // a rest pose that is not a leg the solve can use
  const qu = p.superior.quaternion, ql = p.inferior.quaternion, qf = p.pie.quaternion;
  // where the ankle is now (hips frame) and where it must be after the hips go down by d: nearer the hips by d: it moves up by d in the hips frame
  _fold.copy(B).applyQuaternion(ql).add(A).applyQuaternion(qu).add(cu);
  _t.copy(_fold).addScaledVector(arriba, d).sub(cu);
  const r = _t.length();
  if (_t.lengthSq() < 1e-12) return false;
  _t.normalize();
  // The knee angle phi (a turn about the hinge, 0 = the rest pose) that makes the hip-ankle distance r. With the shin's offset B turned about
  // the hinge by phi, |A + R(phi)B|^2 = base + 2 (P cos phi + Q sin phi): P and Q come from the rest offsets (a straight leg has Q = 0 and this
  // is the law of cosines). The shin goes BACK: the smallest non-negative root, and never past RODILLA_MAX_RAD.
  const s = adelante < 0 ? -1 : 1;
  const P = A.y * B.y + A.z * B.z, Q = s * (A.z * B.y - A.y * B.z);
  const base = (A.x + B.x) * (A.x + B.x) + A.y * A.y + A.z * A.z + B.y * B.y + B.z * B.z;
  const R = Math.hypot(P, Q), delta = Math.atan2(Q, P);
  const w = Math.acos(Math.max(-1, Math.min(1, (r * r - base) / (2 * R))));
  let phi = delta + w;
  if (delta - w >= 0 && delta - w < phi) phi = delta - w;
  phi = Math.max(0, Math.min(RODILLA_MAX_RAD, phi));
  // the old foot's world rotation (hips frame), kept
  _qf.copy(qu).multiply(ql).multiply(qf);
  _qs.setFromAxisAngle(_eje, phi); // the new knee
  _p0.copy(B).applyQuaternion(_qs).add(A); // the ankle over the hip joint when the thigh is at rest
  // the thigh: swing that puts the ankle on the target, then roll about the target line so the knee hinge keeps the direction it had.
  // The hinge (the thigh's own knee axis) is what the clip decides about the thigh's twist; the old way (match the knee's offset from the line) had
  // no direction to match whenever the leg was straight, so the roll was noise there and the thighs and the skirt on them twisted.
  _qa.setFromUnitVectors(_p0.normalize(), _t);
  _kn.copy(_eje).applyQuaternion(_qa); _ko.copy(_eje).applyQuaternion(qu); // new hinge, old hinge (hips frame)
  _kn.addScaledVector(_t, -_kn.dot(_t)); _ko.addScaledVector(_t, -_ko.dot(_t));
  if (_kn.lengthSq() > 1e-10 && _ko.lengthSq() > 1e-10) {
    _c.crossVectors(_kn, _ko);
    _qr.setFromAxisAngle(_t, Math.atan2(_t.dot(_c), _kn.dot(_ko)));
    _qa.premultiply(_qr);
  }
  qu.copy(_qa); ql.copy(_qs);
  _qi.copy(qu).multiply(ql).invert();
  qf.copy(_qi).multiply(_qf);
  return true;
}
