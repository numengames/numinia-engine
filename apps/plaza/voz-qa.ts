// voz-qa (page side): in a QA session the tester's voice is recorded the whole time and kept by the server in pieces (POST /qa/voz,
// packages/server/src/voz-qa.ts). The rules (when to ask for the microphone, when to cut, what to send) are packages/client/src/voz-qa.ts;
// this file is only the browser: the first click / key / touch (the browser wants a gesture before the microphone), a MediaRecorder per piece
// over one microphone stream, and a small red pill «● Voz QA» at the top centre (free of the HUD at every size measured, 568×320 to 1920×1080) that is ALWAYS there while recording; tapping it
// pauses / resumes. A microphone that is denied says «Voz QA: sin micrófono» and is not asked for again. Nothing exists outside QA mode:
// with QA off the page never asks for the microphone and never sends a byte.
// The Graboso asks for the microphone by itself (apps/plaza/graboso.ts); two calls to getUserMedia are two independent streams, so each
// one's stop never silences the other (the clip keeps its own sound; the voice keeps recording).
import { crearVozQA, elegirFormatoVoz, subirVozQA, textoPastilla, type FaseVoz, type GrabadorVoz } from "../../packages/client/src/voz-qa.ts";
import { tx, alCambiarIdioma } from "../../packages/feature/src/idioma.ts";

export type OpcionesVozQA = {
  activa(): boolean;                 // QA permitted AND on (apps/plaza/main.ts `qaAhora().activa`)
  billete(): string | null;          // the guest token the page keeps
  decir(t: string): void;            // the page's polite aria-live line
  esquina?: HTMLElement;             // where the pill goes (default: document.body)
};

const CSS = `/* i18n-ok: stylesheet, no words */
#voz-qa { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 8; display: none; align-items: center; min-height: 28px; padding: 3px 10px; border: 0; border-radius: 999px;
  background: rgba(20, 24, 30, .82); color: #ff8a8a; font: 600 12px "Geist", system-ui, sans-serif; cursor: pointer; }
#voz-qa.visible { display: inline-flex; }
#voz-qa::after { content: ""; position: absolute; inset: -8px; } /* a 44 px hit box around the small drawing */
#voz-qa.pausa, #voz-qa.sin-micro, #voz-qa.pidiendo { color: #eef2f6; }
#voz-qa.grabando:not(.sin-latido) { animation: voz-qa-latido 2s ease-in-out infinite; }
@keyframes voz-qa-latido { 0%, 100% { opacity: 1; } 50% { opacity: .6; } }
@media (prefers-reduced-motion: reduce) { #voz-qa { animation: none !important; } }
`;

/** The real recorder over one microphone stream: a new MediaRecorder per piece so every file plays alone. */
export function grabadorDeVoz(flujo: MediaStream, tipo: string): GrabadorVoz | null {
  if (typeof MediaRecorder === "undefined") return null;
  let rec: MediaRecorder;
  const trozos: Blob[] = [];
  try { rec = new MediaRecorder(flujo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 }); } catch { return null; }
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) trozos.push(e.data); };
  return {
    empezar() { rec.start(1000); }, // a chunk per second: when the page goes away what is already there is sent without waiting for the recorder to stop
    instantanea() { return trozos.length ? { blob: new Blob(trozos, { type: (rec.mimeType || tipo).split(";")[0] }), tipo: rec.mimeType || tipo } : null; },
    descartar() { rec.ondataavailable = null; try { if (rec.state !== "inactive") rec.stop(); } catch { /* going away */ } },
    parar() {
      return new Promise((ok) => {
        const cerrar = () => ok(trozos.length ? { blob: new Blob(trozos, { type: (rec.mimeType || tipo).split(";")[0] }), tipo: rec.mimeType || tipo } : null);
        if (rec.state === "inactive") return cerrar();
        rec.onstop = cerrar;
        try { rec.stop(); } catch { cerrar(); }
      });
    },
  };
}

export function montarVozQA(o: OpcionesVozQA) {
  const estilo = document.createElement("style"); estilo.textContent = CSS; document.head.appendChild(estilo);
  const pastilla = document.createElement("button");
  pastilla.type = "button"; pastilla.id = "voz-qa";
  (o.esquina ?? document.body).appendChild(pastilla);
  for (const t of ["pointerdown", "wheel", "keydown"]) pastilla.addEventListener(t, (e) => e.stopPropagation()); // not a joystick touch, not a game key

  const formato = typeof MediaRecorder !== "undefined" ? elegirFormatoVoz((t) => MediaRecorder.isTypeSupported(t)) : "";
  const control = crearVozQA({
    activa: o.activa,
    pedirMicro: async () => {
      if (!navigator.mediaDevices?.getUserMedia) return null;
      try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
      catch { return null; } // denied or no device
    },
    soltarMicro: (m) => m.getTracks().forEach((p) => p.stop()),
    vivo: (m) => m.getAudioTracks().some((p) => p.readyState === "live"),
    grabador: (m) => grabadorDeVoz(m, formato),
    subir: (t, alIrse) => subirVozQA(t, { fetch: (u, i) => fetch(u, i), billete: o.billete(), alIrse }),
    ahora: () => Date.now(),
    cada: (ms, fn) => { const id = setInterval(fn, ms); return () => clearInterval(id); },
    consola: (l) => console.warn(l), // i18n-ok: developer log
    alCambiar: (e) => { pintar(e.fase); },
  });

  let ultima: FaseVoz = "espera";
  const pintar = (f: FaseVoz) => {
    const aviso = f !== ultima; ultima = f;
    const t = textoPastilla(f);
    pastilla.textContent = t; pastilla.className = f; pastilla.classList.toggle("visible", t !== "");
    pastilla.setAttribute("aria-label", f === "grabando" ? tx("QA voice is recording; press to pause", "La voz de QA está grabando; pulsa para pausar") : f === "pausa" ? tx("QA voice is paused; press to resume", "La voz de QA está en pausa; pulsa para reanudar") : t);
    if (aviso && (f === "grabando" || f === "pausa" || f === "sin-micro")) o.decir(f === "grabando" ? tx("QA voice is recording.", "La voz de QA está grabando.") : f === "pausa" ? tx("QA voice paused.", "Voz de QA en pausa.") : tx("QA voice: no microphone.", "Voz de QA: sin micrófono."));
  };
  pintar("espera");
  alCambiarIdioma(() => pintar(control.estado.fase));

  pastilla.addEventListener("click", () => { void control.alternar(); });
  // the first gesture of the tester starts it (the browser wants one); later ones are ignored by the controller
  const gesto = () => { void control.gesto(); };
  for (const t of ["pointerdown", "keydown", "touchend"]) addEventListener(t, gesto, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void control.ocultar(false); else void control.volver(); });
  addEventListener("pagehide", () => { void control.ocultar(true); });
  return { control, pastilla };
}
