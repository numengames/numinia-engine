// J13b: the minimap in the VR panel, painted. The numbers (where each marker goes, north up or heading up) come ready from the page
// (apps/plaza/minimapa-vr-logica.ts, the same arithmetic as the computer's minimap); this only draws them on the panel's canvas. Canvas
// calls only, no three.js. Shape AND colour tell kinds apart (never colour alone): the same shape names as the computer's map.
import { COLOR, FUENTE } from "./vr-pintura.ts";

/** One marker on the VR minimap, in the map's own px (0..lado from its top-left corner). */
export type PuntoMiniVR = {
  id: string; px: number; py: number; color: string;
  /** The kind's shape (`Forma` of packages/client/src/mapa.ts); a name this does not know is drawn as a dot. */
  forma: string;
  /** Half-size in map px. */
  tam: number;
  /** Turn in degrees, clockwise from up (arrows only). */
  ang: number;
  /** Outside the map's disc: pinned to its rim and drawn as an arrow that points the way. */
  fuera: boolean;
  /** The row chosen in the list: ringed and drawn on top. */
  elegido: boolean;
};
export type MiniVR = {
  /** Side of the square the disc is drawn in (px). */
  lado: number;
  /** Turns with the camera (what you face stays up) or north up — the computer's setting `interfaz.minimapaGira`. */
  gira: boolean;
  /** Metres from the centre to the rim. */
  radioM: number;
  /** You: always at the centre; `ang` is the arrow's turn in degrees (0 when the map turns with you). Null while the page does not know where you are. */
  yo: { ang: number } | null;
  /** Where north sits on the rim, and its angle in degrees clockwise from up. */
  norte: { x: number; y: number; grados: number };
  /** Lowest first (drawn first); the chosen one is last. */
  puntos: PuntoMiniVR[];
};

const K = 2.2; // the computer's marker sizes are for ~150 px: here the disc is ~420 px
const poligono = (g: CanvasRenderingContext2D, pts: [number, number][]): void => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

/** One shape centred at (x, y), half-size `s`, turned `grados` (arrows only). Exported for the picture checks. */
export function formaMini(g: CanvasRenderingContext2D, forma: string, x: number, y: number, s: number, grados: number, color: string): void {
  g.save(); g.translate(x, y);
  g.fillStyle = color; g.strokeStyle = "#14110F"; g.lineWidth = 2; g.lineJoin = "round";
  switch (forma) {
    case "flecha": g.rotate((grados * Math.PI) / 180); poligono(g, [[0, -s], [s * 0.75, s * 0.8], [0, s * 0.35], [-s * 0.75, s * 0.8]]); break;
    case "cuadrado": case "agenda": case "pantalla": case "libro": poligono(g, [[-s, -s], [s, -s], [s, s], [-s, s]]); break;
    case "rombo": poligono(g, [[0, -s * 1.2], [s, 0], [0, s * 1.2], [-s, 0]]); break;
    case "rombo-hueco": poligono(g, [[0, -s * 1.2], [s, 0], [0, s * 1.2], [-s, 0]]); g.fillStyle = "rgba(249,235,220,0.7)"; g.fill(); g.strokeStyle = color; g.lineWidth = 3; g.stroke(); g.restore(); return;
    case "triangulo": poligono(g, [[0, -s * 1.1], [s, s * 0.8], [-s, s * 0.8]]); break;
    case "hexagono": poligono(g, [0, 1, 2, 3, 4, 5].map((i): [number, number] => [Math.cos((i * Math.PI) / 3 - Math.PI / 2) * s * 1.2, Math.sin((i * Math.PI) / 3 - Math.PI / 2) * s * 1.2])); break;
    case "estrella": poligono(g, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i): [number, number] => { const r = i % 2 ? s * 0.5 : s * 1.25, a = (i * Math.PI) / 5 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; })); break;
    case "anillo": case "portal": g.beginPath(); g.arc(0, 0, s, 0, Math.PI * 2); g.lineWidth = 4; g.strokeStyle = color; g.stroke(); g.beginPath(); g.arc(0, 0, s * 0.35, 0, Math.PI * 2); g.fill(); g.restore(); return;
    default: g.beginPath(); g.arc(0, 0, forma === "punto" ? s * 0.8 : s, 0, Math.PI * 2); // a person: a dot (also «!», «?» and «✓», which the computer draws as discs)
  }
  g.fill(); g.stroke(); g.restore();
}

/** The minimap's disc with its markers, its north and you at the centre, with its top-left corner at (x0, y0). */
export function pintarMiniVR(g: CanvasRenderingContext2D, x0: number, y0: number, m: MiniVR): void {
  const c = m.lado / 2, r = c - 2;
  g.save(); g.translate(x0, y0);
  g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fillStyle = "rgba(249,235,220,0.05)"; g.fill();
  g.save(); g.clip();
  g.strokeStyle = "rgba(166,218,213,0.18)"; g.lineWidth = 2; // the half-radius ring and the cross: how far things are
  g.beginPath(); g.arc(c, c, r / 2, 0, Math.PI * 2); g.moveTo(c - r, c); g.lineTo(c + r, c); g.moveTo(c, c - r); g.lineTo(c, c + r); g.stroke();
  for (const p of m.puntos) {
    const s = p.tam * K;
    if (p.elegido) { g.beginPath(); g.arc(p.px, p.py, s + 12, 0, Math.PI * 2); g.lineWidth = 5; g.strokeStyle = COLOR.texto; g.stroke(); g.lineWidth = 2; g.strokeStyle = "rgba(1,142,161,0.9)"; g.beginPath(); g.arc(p.px, p.py, s + 19, 0, Math.PI * 2); g.stroke(); }
    formaMini(g, p.fuera ? "flecha" : p.forma, p.px, p.py, p.fuera ? s * 0.8 : s, p.ang, p.color);
  }
  if (m.yo) formaMini(g, "flecha", c, c, 7 * K, m.yo.ang, "#e07a3f");
  g.restore();
  g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = COLOR.linea; g.stroke();
  g.font = `600 28px ${FUENTE}`; g.fillStyle = COLOR.verdemar; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("N", m.norte.x, m.norte.y);
  g.restore();
}
