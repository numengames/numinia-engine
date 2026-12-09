// J3c — typing in VR, the page part: what the browser can do (read, never guessed from its name), the system keyboard (the
// chat box of chat.ts opened and focused: Enter sends, as on the computer) and dictation (a speech recogniser; the heard text
// waits for «Enviar»/«Repetir»). The panel's «Chat» section (xr-menu.ts) asks `vista()` each frame and runs `pulsar(id)`.
// Everything the browser gives is injected, so the node tests drive it with fakes (test/escribir-vr.test.ts).
import { formasDeEscribir, recortarBytes, textoErrorDictado, vistaEntrada, type BotonEntrada, type Capacidades, type EstadoDictado, type VistaEntrada } from "./escribir-vr-logica.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** The part of the Web Speech recogniser this file uses (a fake in the tests). */
export type Reconocedor = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
/** What the page reads from the browser: the pieces are optional so a browser without them just offers less. */
export type Entorno = {
  /** `navigator.virtualKeyboard` (VirtualKeyboard API) if present. */
  virtualKeyboard?: unknown;
  /** The page has a text box it can focus (the chat's own). An immersive session carries no DOM overlay, so whether the
   * system then shows a keyboard is checked after the press (focus kept or not), never assumed. */
  cajaEnfocable?: boolean;
  /** `window.SpeechRecognition ?? window.webkitSpeechRecognition` if present. */
  SpeechRecognition?: (new () => Reconocedor) | null;
  /** Language of the page («es», «en»…) for the recogniser. */
  idioma?: () => string;
};

/** Capabilities from what exists; `inmersivo` says whether a headset session is running now. Never reads a browser name. */
export function leerCapacidades(env: Entorno, inmersivo: boolean): Capacidades {
  return { inmersivo, tecladoSistema: !!env.virtualKeyboard || env.cajaEnfocable === true, dictado: typeof env.SpeechRecognition === "function" };
}

type Caja = { abrir(con?: string): void; cerrar(): void; readonly abierto: boolean };

export function montarEscribirVR(o: {
  caja: Caja;
  /** The chat's text box (to see whether it kept focus after asking for the keyboard). */
  input?: { addEventListener(t: string, f: () => void): void; value: string } | null;
  /** Said through the page's chat (`chat.decir(texto, "cerca")`): its pace and the server's rules apply unchanged. */
  decir: (texto: string) => { ok: boolean; why?: string };
  /** One line the menu shows as a note. */
  nota: (t: string) => void;
  inmersivo: () => boolean;
  env: () => Entorno;
  /** Where focus is now (`document.activeElement`), to know the keyboard really took the box. */
  enFoco?: () => unknown;
  /** The box's own element, to compare with `enFoco`. */
  cajaEl?: unknown;
  esperar?: (f: () => void, ms: number) => unknown;
}) {
  let dictado: EstadoDictado = { fase: "reposo" };
  let reconocedor: Reconocedor | null = null;
  const esperar = o.esperar ?? ((f, ms) => setTimeout(f, ms));
  const caps = (): Capacidades => leerCapacidades(o.env(), o.inmersivo());

  const parar = (): void => { try { reconocedor?.abort(); } catch { /* already stopped */ } reconocedor = null; };
  const reposo = (): void => { dictado = { fase: "reposo" }; };

  function empezarDictado(): void {
    const C = o.env().SpeechRecognition;
    if (typeof C !== "function") { dictado = { fase: "error", why: textoErrorDictado("") || tx("Dictation is not available here.", "Aquí no hay dictado.") }; return; }
    if (o.caja.abierto) o.caja.cerrar(); // one way at a time
    parar();
    let r: Reconocedor;
    try { r = new C(); } catch { dictado = { fase: "error", why: textoErrorDictado("other") }; return; }
    r.lang = o.env().idioma?.() || "en"; r.continuous = false; r.interimResults = false; r.maxAlternatives = 1;
    let oyo = false;
    r.onresult = (e) => {
      let texto = "";
      for (let i = 0; i < e.results.length; i++) texto += ` ${e.results[i]?.[0]?.transcript ?? ""}`;
      texto = recortarBytes(texto);
      if (texto) { oyo = true; dictado = { fase: "revisar", texto }; }
    };
    r.onerror = (e) => { oyo = true; const why = textoErrorDictado(e.error ?? "other"); if (why) dictado = { fase: "error", why }; else reposo(); };
    r.onend = () => { if (reconocedor !== r) return; reconocedor = null; if (!oyo && dictado.fase === "escuchando") dictado = { fase: "error", why: textoErrorDictado("no-speech") }; };
    reconocedor = r; dictado = { fase: "escuchando" };
    try { r.start(); } catch { reconocedor = null; dictado = { fase: "error", why: textoErrorDictado("other") }; }
  }

  function abrirTeclado(): void {
    parar(); reposo();
    o.caja.abrir();
    try { (o.env().virtualKeyboard as { show?: () => void } | undefined)?.show?.(); } catch { /* the API may refuse: the focus check below says */ }
    // the browser may refuse to show a keyboard (no user gesture it accepts, no overlay): say so instead of leaving a dead button
    esperar(() => {
      if (!o.caja.abierto) return;
      if (o.enFoco && o.cajaEl !== undefined && o.enFoco() !== o.cajaEl) {
        o.caja.cerrar();
        dictado = { fase: "error", why: tx("The keyboard did not open. Use dictation or a phrase.", "El teclado no se abrió. Usa el dictado o una frase.") };
      }
    }, 700);
  }

  // closing the keyboard without Enter (the system's own «hide») leaves nothing half open
  o.input?.addEventListener("blur", () => { esperar(() => { if (o.caja.abierto && o.inmersivo() && o.input && !o.input.value) o.caja.cerrar(); }, 300); });

  const alSalir = (): void => { parar(); reposo(); if (o.caja.abierto) o.caja.cerrar(); };

  return {
    capacidades: caps,
    formas: () => formasDeEscribir(caps()),
    /** The entry row and note the panel draws now. */
    vista(): VistaEntrada { if (!o.inmersivo() && (dictado.fase !== "reposo" || reconocedor)) alSalir(); return vistaEntrada(caps(), dictado, o.caja.abierto); },
    estado: (): EstadoDictado => dictado,
    /** A press on one of the row's buttons. */
    pulsar(id: BotonEntrada["id"]): void {
      if (id === "teclado") abrirTeclado();
      else if (id === "dictar" || id === "repetir") empezarDictado();
      else if (id === "cancelar") { parar(); reposo(); if (o.caja.abierto) o.caja.cerrar(); }
      else if (id === "enviar" && dictado.fase === "revisar") {
        const r = o.decir(dictado.texto);
        if (r.ok) reposo(); else { o.nota(r.why ?? tx("Could not say it.", "No se pudo decir.")); } // the text stays: «Enviar» again or «Repetir»
      }
    },
    /** Leaving VR: stop listening, close the box. */
    alSalir,
  };
}
