// escala-interfaz — «Tamaño de la interfaz» (Ajustes › Interfaz): the steps and what «Automático» does.
// The page zooms its whole HUD by ONE custom property, --ui = --ui-modo × --ui-fino (apps/plaza/index.html). This file is the table the
// CSS must agree with (test/hud-interfaz.test.ts reads both): the factor of each step, and the window sizes where «Automático» grows
// the HUD. «Automático» is decided by the window's size in CSS pixels, never by browser, device or system name: a big window gets a
// bigger HUD; a phone, a laptop and a headset's flat window stay as they were.

export const ESCALAS = { normal: 1, grande: 1.25, "muy-grande": 1.5 } as const;
export type Escala = "auto" | keyof typeof ESCALAS;

/** Window sizes (CSS pixels, width AND height both reached) from which «Automático» grows the HUD, biggest first. */
export const AUTO: readonly { ancho: number; alto: number; factor: number }[] = [
  { ancho: 3200, alto: 1400, factor: 1.5 },   // 4K at 100 %, big wall displays
  { ancho: 2200, alto: 900, factor: 1.25 },   // 2560×1440 and up: the buttons of a 1280×720 HUD look small there
];

/** The step a stored value means; anything else (an old or hand-edited value) reads as «auto». */
export const escalaValida = (v: unknown): Escala => (v === "normal" || v === "grande" || v === "muy-grande" ? v : "auto");

/** The factor of a step in a window `ancho`×`alto` CSS pixels (what the CSS does; used by tests and by anything that must know). */
export function factorDe(escala: Escala, ancho: number, alto: number): number {
  if (escala !== "auto") return ESCALAS[escala];
  for (const a of AUTO) if (ancho >= a.ancho && alto >= a.alto) return a.factor;
  return 1;
}
