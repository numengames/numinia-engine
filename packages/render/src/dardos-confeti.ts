// Confetti from the sky when the darts' start guide is over (01-12-2026: «cuando termine la guía me gustaría que
// cayeran unos confetis del cielo»). One InstancedMesh of small paper squares (one draw call), in the house's colours; they
// fall in front of you, from just above your eyes, sway and spin, and lie a moment on the floor before fading. Nothing is computed while
// none is falling (phones stay cool), and a lower tier passes fewer pieces.
import * as THREE from "three/webgpu";

/** How long a shower lasts (s): the fall, then the fade on the floor. */
export const CONFETI_S = 7;
/** Gold, the ghost hand's blue, light blue, white, a warm pink: the guide's and the house's colours. */
const COLORES = [0xffd27a, 0x3d8bff, 0xc8ecff, 0xffffff, 0xff8fb1, 0x9be564];

export type Confeti = {
  grupo: THREE.Object3D;
  /** A shower around `centro` (a point in front of your eyes: the first pieces must be in view, not over your head), starting from
   *  just above it up to `alto` m higher, down to the floor at `sueloY`. */
  lanzar(centro: THREE.Vector3, sueloY: number, alto?: number): void;
  /** Per frame; false when nothing is falling (then it costs nothing). */
  paso(dt: number): boolean;
  activo(): boolean;
};

type Pieza = { x: number; y: number; z: number; vy: number; fase: number; giro: number; ex: number; ey: number; rx: number; ry: number };

export function crearConfeti(n = 220): Confeti {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 1, depthWrite: false });
  const malla = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.04, 0.026), mat, n);
  malla.frustumCulled = false; malla.visible = false;
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) malla.setColorAt(i, col.setHex(COLORES[i % COLORES.length]));
  const piezas: Pieza[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  let t = -1, suelo = 0;
  return {
    grupo: malla,
    lanzar(centro, sueloY, alto = 0.9) {
      suelo = sueloY; t = 0; piezas.length = 0;
      for (let i = 0; i < n; i++) {
        const r = Math.sqrt(Math.random()) * 1.1, a = Math.random() * Math.PI * 2;
        piezas.push({ x: centro.x + Math.cos(a) * r, y: centro.y + 0.1 + alto * Math.random(), z: centro.z + Math.sin(a) * r,
          vy: 0.35 + Math.random() * 0.35, fase: Math.random() * 6.28, giro: 2 + Math.random() * 5, ex: Math.random() * 6.28, ey: Math.random() * 6.28,
          rx: 0, ry: 0 });
      }
      mat.opacity = 1; malla.visible = true;
    },
    paso(dt) {
      if (t < 0) return false;
      t += Math.min(dt, 0.1);
      if (t > CONFETI_S) { t = -1; malla.visible = false; return false; }
      for (let i = 0; i < piezas.length; i++) {
        const c = piezas[i], enSuelo = c.y <= suelo + 0.003;
        if (!enSuelo) {
          c.y = Math.max(suelo + 0.002, c.y - c.vy * dt);
          c.x += Math.sin(t * 2.2 + c.fase) * 0.18 * dt; c.z += Math.cos(t * 1.7 + c.fase) * 0.18 * dt; // the sway of paper in the air
          c.rx = c.ex + t * c.giro; c.ry = c.ey + t * c.giro * 0.7;
        } else { c.rx = -Math.PI / 2; } // flat on the floor
        p.set(c.x, c.y, c.z); q.setFromEuler(e.set(c.rx, c.ry, 0)); m.compose(p, q, s); malla.setMatrixAt(i, m);
      }
      malla.instanceMatrix.needsUpdate = true;
      mat.opacity = t > CONFETI_S - 1.2 ? Math.max(0, (CONFETI_S - t) / 1.2) : 1;
      return true;
    },
    activo: () => t >= 0,
  };
}
