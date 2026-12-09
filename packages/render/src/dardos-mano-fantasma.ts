// A ghost hand for the darts' start guide in AR (01-12-2026: «que salgan las manos»): a see-through hand that acts out
// each step (pinch to hang the board, carry the table, take a dart, the throw, press the button). Simple shapes, one unlit
// material (cheap on a headset). Its own frame: fingers point -z, the palm faces down (-y); a right hand has its thumb on -x,
// a left hand (`zurda`) is its mirror (01-12: «hay gente que es zurda»).
// Its look is the house's hand (piel-numinica.ts: skin with circuit lights) but BLUE and see-through (01-12: «que se vea
// que es diferente»): a blue skin with light-blue circuit traces, so nobody takes it for their own gold-lit hand.
import * as THREE from "three/webgpu";
import { trazosCircuito } from "./cuerpo-vr.ts";

export type ManoFantasma = {
  grupo: THREE.Group;
  /** 0 = open, 1 = thumb and index closed together (a pinch). */
  cerrar(k: number): void;
  /** Where the pinch closes, in the hand's own frame (mirrored for a left hand: to hold a dart there). */
  pinza: THREE.Vector3;
  /** 0 → hidden, 1 → its full see-through look. */
  opacidad(k: number): void;
};

/** The ghost's blue, and its circuits' lighter blue. */
export const AZUL_FANTASMA = 0x3d8bff, TRAZO_FANTASMA = "#c8ecff";
const OPACIDAD = 0.55;
let textura: THREE.CanvasTexture | null | undefined;

/** Blue skin with light circuit traces (one small canvas, painted once, shared by every ghost hand); null without a canvas (tests). */
export function texturaFantasma(): THREE.Texture | null {
  if (textura !== undefined) return textura;
  textura = null;
  if (typeof document === "undefined") return null;
  const tam = 128, c = document.createElement("canvas"); c.width = c.height = tam;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "rgba(61,139,255,0.55)"; g.fillRect(0, 0, tam, tam);
  const { segmentos, nodos } = trazosCircuito(0x4e554d, tam);
  g.strokeStyle = TRAZO_FANTASMA; g.lineWidth = 2.5; g.lineCap = "round";
  g.beginPath(); for (const [x0, y0, x1, y1] of segmentos) { g.moveTo(x0, y0); g.lineTo(x1, y1); } g.stroke();
  g.fillStyle = TRAZO_FANTASMA; for (const [x, y] of nodos) { g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return (textura = t);
}

export function crearManoFantasma(zurda = false): ManoFantasma {
  const map = texturaFantasma();
  // with the texture the colour comes from it (white tint); without (tests) a plain blue
  const mat = new THREE.MeshBasicMaterial({ color: map ? 0xffffff : AZUL_FANTASMA, map, transparent: true, opacity: OPACIDAD, depthWrite: false, side: THREE.DoubleSide });
  const grupo = new THREE.Group();
  const cuerpo = new THREE.Group(); grupo.add(cuerpo); // the mirror lives here, so `grupo` turns and moves like any hand
  if (zurda) cuerpo.scale.x = -1;
  const palma = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.08), mat); cuerpo.add(palma);
  const dedo = (x: number, largo: number, r = 0.0085) => {
    const pivote = new THREE.Group(); pivote.position.set(x, 0, -0.04); cuerpo.add(pivote);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, largo, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -largo / 2 - r), mat);
    pivote.add(m); return pivote;
  };
  const indice = dedo(-0.026, 0.065), corazon = dedo(-0.008, 0.07), anular = dedo(0.01, 0.065), menique = dedo(0.027, 0.05, 0.0075);
  // the thumb: from the palm's side, pointing forward and in
  const pulgar = new THREE.Group(); pulgar.position.set(-0.04, -0.004, 0.0); cuerpo.add(pulgar);
  pulgar.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.05, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -0.035), mat));
  const pinza = new THREE.Vector3(zurda ? 0.038 : -0.038, -0.03, -0.085);
  // the other three fingers rest a little curled
  for (const p of [corazon, anular, menique]) p.rotation.x = -0.5;
  function cerrar(k: number): void {
    indice.rotation.x = -0.25 - 0.75 * k; // the index curls down toward the thumb
    pulgar.rotation.set(-0.25 * k, 0.55 - 0.35 * k, 0); // the thumb swings forward and down to meet it
  }
  cerrar(0);
  return { grupo, cerrar, pinza, opacidad: (k) => { mat.opacity = OPACIDAD * k; } };
}
