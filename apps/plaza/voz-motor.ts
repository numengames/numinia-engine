// V3: the engine's own voice on the page. The queue is pure (packages/client/src/voz-cola.ts); this file only gives it a
// mouth (speechSynthesis), the setting that turns it on (accesibilidad.vozMotor, off by default: a screen reader already
// reads the live regions) and the other audio stepping back while it speaks (the audio core's `duck`).
// Everything announced (`anunciar`, a feature's `announce`) goes through `decir`; Control alone or `__numinia.voz.cortar()` silences it.
import { audio } from "../../packages/render/src/audio/nucleo.ts";
import { crearColaVoz, prioridadDe } from "../../packages/client/src/voz-cola.ts";
import type { Prioridad } from "../../packages/client/src/voz-cola.ts";
import { idiomaActivo } from "../../packages/feature/src/idioma.ts";

type Sintesis = { speak(u: unknown): void; cancel(): void };
type Habla = new (texto: string) => { lang: string; rate: number; onend: (() => void) | null; onerror: (() => void) | null };

let fn: { decir(texto: string, prioridad: Prioridad): string; cortar(): void; estado: () => unknown } | null = null;
let hablaMotor = false;
/** True while the engine's voice (or its ducking tail) holds the other audio down: voz.ts adds it to its own «someone speaks». */
export const vozMotorDuck = (): boolean => hablaMotor;

/** Say a line with the engine's voice (a no-op until `montarVozMotor` ran, or when the setting is off). `importancia` 0–3 as in the cards. */
export function decirVoz(texto: string, importancia?: number): void { fn?.decir(texto, prioridadDe(importancia)); }

export function montarVozMotor(o: { activa: () => boolean; sintesis?: Sintesis | null; Habla?: Habla | null }): void {
  const g = globalThis as unknown as { speechSynthesis?: Sintesis; SpeechSynthesisUtterance?: Habla };
  const sint = o.sintesis === undefined ? g.speechSynthesis : o.sintesis, Utt = o.Habla === undefined ? g.SpeechSynthesisUtterance : o.Habla;
  if (!sint || !Utt) return; // no voice on this device: the live regions stay the way
  const cola = crearColaVoz({
    activa: o.activa,
    ahora: () => Date.now(),
    salida: {
      hablar(texto, alTerminar) {
        const u = new Utt(texto); u.lang = idiomaActivo() === "en" ? "en" : "es"; u.rate = 1.05;
        let listo = false; const fin = () => { if (!listo) { listo = true; alTerminar(); } };
        u.onend = fin; u.onerror = fin;
        sint.speak(u);
      },
      parar() { sint.cancel(); },
      duck(a) { hablaMotor = a; audio().duck(a); },
    },
  });
  setInterval(() => cola.tic(), 150);
  document.addEventListener("keydown", (e) => { if (e.key === "Control" && !e.repeat) cola.cortar(); });
  fn = { decir: (t, p) => cola.decir(t, p), cortar: () => cola.cortar(), estado: () => cola.estado() };
  const n = (globalThis as unknown as { __numinia?: Record<string, unknown> }).__numinia ??= {};
  n.voz = { decir: (t: string, i?: number) => cola.decir(t, prioridadDe(i)), cortar: () => cola.cortar(), estado: () => cola.estado() };
}
