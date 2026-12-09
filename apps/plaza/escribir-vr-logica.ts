// J3c — typing in VR, the pure part (no DOM, no three.js; tested in test/escribir-vr.test.ts).
// Two ways to put a line into the chat from inside a headset, chosen by what the browser CAN do, never by its name:
//   · the system keyboard: where the page can ask for one — the VirtualKeyboard API, or at least a text box it can focus
//     (an immersive session has no DOM overlay, so whether the system shows a keyboard is checked after the press);
//   · dictation: only where a speech recognition constructor exists.
// Neither → no button; one clear line says the quick phrases are the way. The six quick phrases (menu-chat.ts) are always there.
// What was dictated is never sent by itself: it is shown, and the person sends it or says it again.
import { tx } from "../../packages/feature/src/idioma.ts";

/** What the page can do right now, read once per question (see `leerCapacidades` in escribir-vr.ts). */
export type Capacidades = { inmersivo: boolean; tecladoSistema: boolean; dictado: boolean };
export type Forma = "teclado" | "dictado";

/** The ways offered, keyboard first. Nothing is offered outside an immersive session: the computer has its own box. */
export function formasDeEscribir(c: Capacidades): Forma[] {
  if (!c.inmersivo) return [];
  const out: Forma[] = [];
  if (c.tecladoSistema) out.push("teclado");
  if (c.dictado) out.push("dictado");
  return out;
}

/** Where the dictation is. `revisar`: heard, waiting for «Enviar» or «Repetir». */
export type EstadoDictado =
  | { fase: "reposo" }
  | { fase: "escuchando" }
  | { fase: "revisar"; texto: string }
  | { fase: "error"; why: string };

/** The longest line the chat accepts (features/chat: 200 bytes); a longer dictation is cut on a word at this many bytes. */
export const BYTES_MAX = 200;

/** Cut `texto` to at most `max` UTF-8 bytes without splitting a letter, on a word when it can. One clean line. */
export function recortarBytes(texto: string, max: number = BYTES_MAX): string {
  const limpio = texto.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  const enc = new TextEncoder();
  if (enc.encode(limpio).length <= max) return limpio;
  let fin = limpio.length;
  while (fin > 0 && enc.encode(limpio.slice(0, fin)).length > max) fin--;
  const hasta = limpio.slice(0, fin);
  const espacio = hasta.lastIndexOf(" ");
  return (espacio > max / 2 ? hasta.slice(0, espacio) : hasta).trim();
}

/** A button of the entry row: `id` says what pressing does (the page maps it to an action). */
export type BotonEntrada = { id: "teclado" | "dictar" | "enviar" | "repetir" | "cancelar"; texto: string; estilo?: "accion" | "normal" };
export type VistaEntrada = { botones: BotonEntrada[]; nota: string };

/** The entry row and the footnote for the panel's «Chat»: derived from the capabilities, the dictation state and whether the
 * system keyboard is open. At most two buttons (the layout has two places). Fully deterministic: same input, same words. */
export function vistaEntrada(c: Capacidades, d: EstadoDictado, tecladoAbierto: boolean): VistaEntrada {
  const base = tx("People within 20 m can read you.", "Te leen quienes están a menos de 20 m.");
  const formas = formasDeEscribir(c);
  if (d.fase === "escuchando") {
    return { botones: [{ id: "cancelar", texto: tx("Stop", "Parar") }], nota: tx("Listening… say your line.", "Escuchando… di tu frase.") };
  }
  if (d.fase === "revisar") {
    return { botones: [{ id: "enviar", texto: tx("Send", "Enviar"), estilo: "accion" }, { id: "repetir", texto: tx("Again", "Repetir") }],
      nota: tx(`Heard: «${d.texto}»`, `Oído: «${d.texto}»`) };
  }
  if (!formas.length) {
    return { botones: [], nota: c.inmersivo ? tx("No keyboard or dictation here: tap a phrase.", "Aquí no hay teclado ni dictado: toca una frase.") : base };
  }
  const botones: BotonEntrada[] = [];
  if (formas.includes("teclado")) botones.push(tecladoAbierto ? { id: "cancelar", texto: tx("Close keyboard", "Cerrar teclado") } : { id: "teclado", texto: tx("Keyboard", "Teclado") });
  if (formas.includes("dictado")) botones.push({ id: "dictar", texto: tx("Dictate", "Dictar") });
  const aviso = d.fase === "error" ? d.why
    : tecladoAbierto ? tx("Type, then Enter sends it.", "Escribe y pulsa Intro para enviar.")
    : base;
  return { botones, nota: aviso };
}

/** A recogniser's error code as a sentence that says what to do (the codes are the Web Speech API's). */
export function textoErrorDictado(codigo: string): string {
  switch (codigo) {
    case "not-allowed": case "service-not-allowed": return tx("Dictation needs the microphone: allow it and try again.", "Dictar necesita el micrófono: permítelo y prueba otra vez.");
    case "no-speech": return tx("Nothing heard. Press Dictate and speak.", "No se oyó nada. Pulsa Dictar y habla.");
    case "audio-capture": return tx("No microphone found. Use the keyboard or a phrase.", "No hay micrófono. Usa el teclado o una frase.");
    case "network": return tx("Dictation needs a connection. Use the keyboard or a phrase.", "Dictar necesita conexión. Usa el teclado o una frase.");
    case "aborted": return "";
    default: return tx("Dictation did not work. Use the keyboard or a phrase.", "No funcionó el dictado. Usa el teclado o una frase.");
  }
}
