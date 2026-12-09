// Keeps the «Códice» honest while the book is closed: every few seconds, if you have moved or the world's cards changed, the things you are
// standing near are marked as discovered. Light on purpose (a phone must stay cool): it does nothing while you stand still and nothing
// changes, and it stops by itself with the returned function. The page calls it ONCE after the session exists:
//   `vigilarCodice(() => __numinia.session)`; libro-codice.ts reads the same set.
import { CLAVE_VISTOS, descubrir, leerVistos, textoVistos } from "./libro-codice-datos.ts";

type Sesion = { entity: number; selfPosition(alpha: number): { x: number; z: number } | null; features: { cards(): import("../../packages/feature/src/index.ts").CardView[]; stateVersion?: number } };

let vistos: Set<string> | null = null;
/** The set of discovered ids (loaded once from this browser). */
export function vistosCodice(): Set<string> {
  if (!vistos) { try { vistos = leerVistos(localStorage.getItem(CLAVE_VISTOS)); } catch { vistos = new Set(); } }
  return vistos;
}
export function guardarVistos(): void { try { localStorage.setItem(CLAVE_VISTOS, textoVistos(vistosCodice())); } catch { /* private mode: it lasts until you leave */ } }

/** One look. Cheap when nothing moved: the caller passes what it saw last time and gets the new marks back. */
export function mirarAlrededor(s: Sesion | null, ultimo: { x: number; z: number; v: number } | null): { x: number; z: number; v: number } | null {
  if (!s || s.entity < 0) return ultimo;
  let yo: { x: number; z: number } | null = null;
  try { yo = s.selfPosition(1); } catch { return ultimo; }
  if (!yo) return ultimo;
  const v = s.features.stateVersion ?? 0;
  if (ultimo && ultimo.v === v && Math.hypot(yo.x - ultimo.x, yo.z - ultimo.z) < 3) return ultimo;
  if (descubrir(vistosCodice(), s.features.cards(), yo)) guardarVistos();
  return { x: yo.x, z: yo.z, v };
}

export function vigilarCodice(sesion: () => Sesion | null | undefined, cadaMs = 4000): () => void {
  let ultimo: { x: number; z: number; v: number } | null = null;
  const t = setInterval(() => { if (typeof document !== "undefined" && document.hidden) return; ultimo = mirarAlrededor(sesion() ?? null, ultimo); }, cadaMs);
  return () => clearInterval(t);
}
