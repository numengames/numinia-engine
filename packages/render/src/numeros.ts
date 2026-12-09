// numeros — floating combat text: the number a blow did rises from what was hit and fades (a training dummy, a creature).
// Small and cold: one sprite per number, at most NUMEROS_MAX alive (the oldest goes first), each with its own little canvas
// (freed when it ends), nothing runs when no number is alive (`busy()` false, the page sleeps). With «reduce motion» a number
// does not rise: it stays where it appeared and only fades. The text is decided by the caller (a feature); this only draws it.
import * as THREE from "three/webgpu";

export const NUMERO_MS = 900;          // how long a number lives
export const NUMERO_SUBE_M = 1.1;      // how far it rises in that time
export const NUMEROS_MAX = 12;         // alive at once (draw calls on phones)
export const NUMERO_ALTO_M = 0.45;     // height of a normal number in the world; a big one (critical) is ×1.5

export type Numero = { x: number; y: number; z: number; texto: string; color?: string; grande?: boolean; quieto?: boolean };

/** Pure: where a number is and how visible at `edad` ms: rises with an ease-out, holds full opacity for the first half, then fades. */
export function trayecto(edad: number, quieto = false): { subida: number; opacidad: number } {
  const k = Math.max(0, Math.min(1, edad / NUMERO_MS));
  const subida = quieto ? 0 : NUMERO_SUBE_M * (1 - (1 - k) * (1 - k));
  const opacidad = k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.5);
  return { subida, opacidad };
}
/** Pure: the sideways nudge (m) of the n-th number, so a burst of blows does not stack on one line. */
export const ladeo = (n: number): number => [0, 0.28, -0.28, 0.14, -0.14][n % 5]!;

export function crearNumeros(o: { world: THREE.Object3D }) {
  const vivos: { s: THREE.Sprite; desde: number; x: number; y: number; z: number; quieto: boolean }[] = [];
  let n = 0;
  const quitar = (i: number) => {
    const v = vivos[i]!;
    o.world.remove(v.s);
    v.s.material.map?.dispose(); v.s.material.dispose();
    vivos.splice(i, 1);
  };
  return {
    poner(p: Numero, ahora: number): void {
      if (vivos.length >= NUMEROS_MAX) quitar(0);
      const c = document.createElement("canvas"); c.width = 256; c.height = 80;
      const g = c.getContext("2d")!;
      let tam = 56;
      g.font = `900 ${tam}px sans-serif`;
      while (tam > 22 && g.measureText(p.texto).width > 244) { tam -= 4; g.font = `900 ${tam}px sans-serif`; }
      g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 8; g.strokeStyle = "rgba(0,0,0,0.85)"; g.lineJoin = "round";
      g.strokeText(p.texto, 128, 42);
      g.fillStyle = p.color ?? "#ffffff"; g.fillText(p.texto, 128, 42);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
      const alto = NUMERO_ALTO_M * (p.grande ? 1.5 : 1);
      s.scale.set(alto * (256 / 80), alto, 1); s.renderOrder = 12; s.name = "numero";
      const x = p.x + ladeo(n++);
      s.position.set(x, p.y, p.z);
      o.world.add(s);
      vivos.push({ s, desde: ahora, x, y: p.y, z: p.z, quieto: p.quieto === true });
    },
    update(ahora: number): void {
      for (let i = vivos.length - 1; i >= 0; i--) {
        const v = vivos[i]!, edad = ahora - v.desde;
        if (edad >= NUMERO_MS) { quitar(i); continue; }
        const t = trayecto(edad, v.quieto);
        v.s.position.set(v.x, v.y + t.subida, v.z);
        v.s.material.opacity = t.opacidad;
      }
    },
    busy: (): boolean => vivos.length > 0,
    /** For checks: how many numbers are alive now. */
    cuantos: (): number => vivos.length,
  };
}
