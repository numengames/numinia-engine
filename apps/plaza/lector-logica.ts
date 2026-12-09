// The pure half of the reader (lector.ts): the same «Listen» player the house's web pages carry, cut to what a panel of the
// world needs. Arithmetic on the string the voice speaks: the queue of sentences, where the voice is inside one when the
// browser reports no word boundaries, the clock, the speeds. No DOM, so it is tested as that (test/lector.test.ts).

/** Longest utterance: browsers cut long ones (about 15 s). */
const MAX_FRASE = 220;

/** The queue the voice speaks: one sentence per utterance (each end is an exact moment, so the light re-syncs every
 *  sentence and never drifts more than one). A sentence longer than a browser holds is cut at a comma, else a space,
 *  never inside a word. Joined with single spaces, the parts are the text. */
export function frases(texto: string): string[] {
  const juntas: string[] = [];
  let desde = 0;
  for (let i = 0; i < texto.length; i++) { // a sentence ends at . ! ? … followed by a space or the end («3.5» goes on)
    if (!/[.!?…]/.test(texto[i]) || (i + 1 < texto.length && !/\s/.test(texto[i + 1]) && !/[.!?…]/.test(texto[i + 1]))) continue;
    if (i + 1 < texto.length && /[.!?…]/.test(texto[i + 1])) continue; // «...» ends at its last mark
    juntas.push(texto.slice(desde, i + 1).trim());
    desde = i + 1;
  }
  if (texto.slice(desde).trim()) juntas.push(texto.slice(desde).trim());
  const out: string[] = [];
  for (const s of juntas.filter(Boolean)) {
    let resto = s;
    while (resto.length > MAX_FRASE) {
      const cabeza = resto.slice(0, MAX_FRASE);
      let corte = cabeza.lastIndexOf(", ");
      if (corte < MAX_FRASE / 3) corte = cabeza.lastIndexOf(" ");
      else corte += 1; // the comma stays with its clause
      if (corte <= 0) corte = MAX_FRASE;
      out.push(resto.slice(0, corte).trim());
      resto = resto.slice(corte).trim();
    }
    if (resto) out.push(resto);
  }
  return out;
}

/** Where each sentence starts inside `texto` (the parts of `frases(texto)` in order). */
export function inicios(texto: string, partes: readonly string[]): number[] {
  const out: number[] = [];
  let desde = 0;
  for (const p of partes) {
    const i = texto.indexOf(p, desde);
    out.push(i < 0 ? desde : i);
    desde = (i < 0 ? desde : i) + p.length;
  }
  return out;
}

/** Which sentence holds the character `en`, and how far into it. */
export function situar(starts: readonly number[], en: number): { indice: number; desplazamiento: number } {
  let indice = 0;
  for (let k = 0; k < starts.length; k++) { if (starts[k] <= en) indice = k; else break; }
  return { indice, desplazamiento: Math.max(0, en - (starts[indice] ?? 0)) };
}

/** How long a word takes to SAY, in letters of ordinary speech: a digit weighs what it is read as («1920» is two words). */
export function pesoHablado(palabra: string): number {
  let w = 0;
  for (let i = 0; i < palabra.length; i++) {
    const c = palabra[i];
    if (c >= "0" && c <= "9") w += 5.5;
    else if (/[-/.:,]/.test(c) && /\d/.test(palabra[i - 1] ?? "") && /\d/.test(palabra[i + 1] ?? "")) w += 4;
    else w += 1;
  }
  return w;
}

/** The character the voice has reached after `letras` letters of speech inside `frase`: the estimate for browsers that
 *  report no word boundaries. Clamped to the end. */
export function letraHablada(frase: string, letras: number): number {
  let gastado = 0, i = 0;
  while (i < frase.length) {
    let e = frase.indexOf(" ", i);
    if (e < 0) e = frase.length;
    const w = pesoHablado(frase.slice(i, e)) + 1; // + the pause of the space
    if (gastado + w > letras) return Math.min(e, i + Math.floor((Math.max(0, letras - gastado) / w) * (e - i)));
    gastado += w;
    i = e + 1;
  }
  return frase.length;
}

/** Letters of speech per second at 1× (180 words a minute, six letters a word with its space). */
export const LETRAS_POR_SEGUNDO = (180 * 6) / 60;
/** Seconds a text of `palabras` words takes at `ritmo`. */
export const duracion = (palabras: number, ritmo: number): number => (palabras / (180 * ritmo)) * 60;
/** m:ss, rounded to the second; never negative. */
export function reloj(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Speeds in the order one button steps through them (1.75 left out: nobody tells it from 2; 0.75 closes the loop for
 *  whoever needs it slower). */
export const RITMOS = [1, 1.25, 1.5, 2, 0.75] as const;
export function siguienteRitmo(r: number): number {
  const i = (RITMOS as readonly number[]).indexOf(r);
  return i < 0 ? 1 : RITMOS[(i + 1) % RITMOS.length];
}

/** The start of the sentence that holds `en` (a tap on the ruler starts the voice there, never mid-word). */
export function inicioDeFrase(texto: string, en: number): number {
  if (!texto) return 0;
  let i = Math.max(0, Math.min(Math.floor(en), texto.length - 1));
  while (i > 0 && texto[i] === " ") i--;
  for (let j = i - 1; j >= 0; j--) {
    if (/[.!?…]/.test(texto[j]) && texto[j + 1] === " ") { let s = j + 1; while (texto[s] === " ") s++; return s; }
  }
  return 0;
}

/** The word around character `en`: [start, end) of `texto`, or [-1, -1] past the end. */
export function palabraEn(texto: string, en: number): [number, number] {
  let n = Math.max(0, Math.min(en, texto.length - 1));
  while (n > 0 && texto[n - 1] !== " ") n--;
  while (n < texto.length && texto[n] === " ") n++;
  if (n >= texto.length) return [-1, -1];
  let f = texto.indexOf(" ", n);
  if (f < 0) f = texto.length;
  return [n, f];
}

/** The start of the word `atras` words before the one at `en` (the ink dries in steps behind the voice). */
export function palabrasAtras(texto: string, en: number, atras: number): number {
  let n = palabraEn(texto, en)[0];
  if (n < 0) n = texto.length;
  for (let k = 0; k < atras && n > 1; k++) n = palabraEn(texto, n - 2)[0];
  return Math.max(0, n);
}

/** The name a reader's bar shows when nobody gives one: the first block that has words (a book page starts with its title),
 *  its whitespace collapsed and cut at a word when it is long. */
export function tituloDe(bloques: readonly string[], max = 80): string {
  const t = bloques.map((b) => b.replace(/\s+/g, " ").trim()).find(Boolean) ?? "";
  if (t.length <= max) return t;
  const corte = t.lastIndexOf(" ", max - 1);
  return `${t.slice(0, corte > max / 2 ? corte : max - 1).trimEnd()}…`;
}
