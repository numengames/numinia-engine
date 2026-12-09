// The reader of a panel (2026-12-07): the same «Listen» the house's web pages carry, inside a panel of the world.
// The voice reads the panel's text aloud; a small light runs over the word being said and the ink behind it dries (the
// read words fade); a bar slides up inside the panel with play/pause, where it is and how long it lasts, the speed and an
// X that stops it. Loaded on the first «Listen» only (its own chunk, with its own look in lector.css): a world nobody
// listens to downloads none of it. The browser's own voice (speechSynthesis): nothing leaves the device.
import { frases, inicios, situar, letraHablada, LETRAS_POR_SEGUNDO, duracion, reloj, siguienteRitmo, RITMOS, palabraEn, palabrasAtras, inicioDeFrase } from "./lector-logica.ts";
import { icono } from "./iconos.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css)
import "./lector.css";

export type EstadoLector = "parado" | "leyendo" | "pausa";
export type Lector = { alternar(): void; parar(): void; estado(): EstadoLector; /** Words again (the language changed). */ refrescar(): void };
/** What is read: one element, or a function that gives several (a book page: title, story, each step), read in order as blocks. */
export type Zona = HTMLElement | (() => HTMLElement[]);
type Opciones = {
  /** What is read: its visible text, in order; an element marked `data-no-leer` is skipped. */
  zona: Zona;
  /** The surface is light (the paper of the book): the light and the drying ink use dark colours (lector.css). */
  papel?: boolean;
  /** Where the bar goes (an empty element inside the panel). */
  barra: HTMLElement;
  /** The name the bar shows (the quest's title, or who speaks). */
  titulo: () => string;
  alCambiar: (e: EstadoLector) => void;
};

const CLAVE_RITMO = "lector:ritmo";
const leerRitmo = (): number => { try { const r = Number(localStorage.getItem(CLAVE_RITMO)); return (RITMOS as readonly number[]).includes(r) ? r : 1; } catch { return 1; } };
const guardarRitmo = (r: number): void => { try { localStorage.setItem(CLAVE_RITMO, String(r)); } catch { /* private mode */ } };
const SALTA = new Set(["SCRIPT", "STYLE", "BUTTON", "svg", "SVG", "KBD"]);

/** The panel's text as one string with, for every character, the text node and offset it came from; plus the blocks
 *  (paragraphs, headings, list items), so each block is spoken as its own sentences (a list with no full stops still pauses). */
type Mapa = { texto: string; nodos: Text[]; idx: Int32Array; off: Int32Array; bloques: number[] };
function mapear(zona: Zona): Mapa {
  const nodos: Text[] = [], idx: number[] = [], off: number[] = [], bloques: number[] = [];
  let texto = "", hueco = false;
  const recorrer = (el: Element): void => {
    if (SALTA.has(el.tagName) || (el as HTMLElement).dataset?.noLeer !== undefined || (el as HTMLElement).hidden) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return;
    const bloque = !cs.display.startsWith("inline");
    if (bloque) { hueco = true; bloques.push(-1); } // marks a block boundary; the real start is filled with the next character
    for (const h of Array.from(el.childNodes)) {
      if (h.nodeType === Node.ELEMENT_NODE) { recorrer(h as Element); continue; }
      if (h.nodeType !== Node.TEXT_NODE) continue;
      const t = h as Text, d = t.data;
      let n = -1;
      for (let i = 0; i < d.length; i++) {
        if (/\s/.test(d[i])) { hueco = true; continue; }
        if (hueco && texto.length) { texto += " "; idx.push(-1); off.push(0); }
        hueco = false;
        if (bloques.length && bloques[bloques.length - 1] === -1) bloques[bloques.length - 1] = texto.length;
        if (n < 0) n = nodos.push(t) - 1;
        texto += d[i]; idx.push(n); off.push(i);
      }
    }
    if (bloque) hueco = true;
  };
  for (const raiz of typeof zona === "function" ? zona() : [zona]) { hueco = true; bloques.push(-1); recorrer(raiz); hueco = true; } // each element is a block of its own
  const b = [...new Set(bloques.filter((x) => x >= 0))].sort((x, y) => x - y);
  if (b[0] !== 0) b.unshift(0);
  return { texto, nodos, idx: Int32Array.from(idx), off: Int32Array.from(off), bloques: b };
}

/** Sentences of the whole text, block by block, and where each one starts. */
function cola(m: Mapa): { partes: string[]; starts: number[] } {
  const partes: string[] = [], starts: number[] = [];
  for (let k = 0; k < m.bloques.length; k++) {
    const a = m.bloques[k], z = k + 1 < m.bloques.length ? m.bloques[k + 1] : m.texto.length;
    const trozo = m.texto.slice(a, z), ps = frases(trozo), ss = inicios(trozo, ps);
    ps.forEach((p, i) => { partes.push(p); starts.push(a + ss[i]); });
  }
  return { partes, starts };
}

export function crearLector(o: Opciones): Lector | null {
  if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") return null;
  const voz = speechSynthesis;
  let estado: EstadoLector = "parado", ritmo = leerRitmo();
  let mapa: Mapa = mapear(o.zona), q = cola(mapa);
  let frase = 0, dentro = 0, limite = 0, desde = 0, turno = 0, ritmoFrase = ritmo;
  let vivo: number | undefined, cuadro = 0;

  // ---- the bar, inside the panel ----
  const barra = o.barra;
  barra.replaceChildren();
  barra.classList.add("lec-barra");
  barra.setAttribute("role", "group");
  barra.setAttribute("aria-label", tx("Reading player", "Reproductor de lectura"));
  const boton = (clase: string, html: string, etiqueta: string): HTMLButtonElement => {
    const b = document.createElement("button");
    // `html` is only ever a house icon (icono(): a fixed SVG from iconos.ts) or empty; no outside text reaches innerHTML
    b.type = "button"; b.className = `lec-btn ${clase}`; b.innerHTML = html; b.setAttribute("aria-label", etiqueta); b.title = etiqueta;
    barra.append(b);
    return b;
  };
  const play = boton("lec-play", icono("pause-fill", 18), tx("Pause", "Pausa"));
  const medio = document.createElement("div"), meta = document.createElement("div"), nombre = document.createElement("span"), tiempo = document.createElement("span");
  const regla = document.createElement("div"), lleno = document.createElement("div"), cabeza = document.createElement("div");
  medio.className = "lec-medio"; meta.className = "lec-meta"; nombre.className = "lec-titulo"; tiempo.className = "lec-tiempo";
  regla.className = "lec-regla"; lleno.className = "lec-lleno"; cabeza.className = "lec-cabeza";
  regla.tabIndex = 0; regla.setAttribute("role", "slider"); regla.setAttribute("aria-label", tx("Reading position", "Posición de la lectura"));
  regla.setAttribute("aria-valuemin", "0"); regla.setAttribute("aria-valuemax", "100");
  meta.append(nombre, tiempo); regla.append(lleno, cabeza); medio.append(meta, regla); barra.append(medio);
  const velocidad = boton("lec-ritmo", "", "");
  const quitar = boton("lec-parar", icono("x", 16), tx("Stop listening", "Dejar de escuchar"));
  const vivoTexto = document.createElement("span");
  vivoTexto.className = "solo-lector"; vivoTexto.setAttribute("aria-live", "polite");
  barra.append(vivoTexto);
  const pintarRitmo = (): void => {
    velocidad.textContent = `${ritmo}×`;
    const t = tx(`Speed: ${ritmo}×. Press to change it`, `Velocidad: ${ritmo}×. Pulsa para cambiarla`);
    velocidad.setAttribute("aria-label", t); velocidad.title = t;
  };
  pintarRitmo();

  // ---- the light that runs over the word, and the ink that dries behind it ----
  const tinta = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight === "function";
  const sufijo = o.papel ? "-papel" : ""; // two readers on screen (a box and a book page) never share their highlights
  const seco = tinta ? new Highlight() : null, secando = tinta ? new Highlight() : null;
  if (tinta) { CSS.highlights.set(`lec-seco${sufijo}`, seco!); CSS.highlights.set(`lec-secando${sufijo}`, secando!); }
  const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N_ESTELA = quieto ? 1 : 10;
  let bola: HTMLDivElement | null = null, puntos: HTMLElement[] = [], rastro: [number, number][] = [];
  let palabra: Range | null = null, inicioPalabra = -1, msPalabra = 300, tPalabra = 0, bx = 0, by = 0, vx = 0, vy = 0, colocada = false, tAnt = 0;
  const rango = (a: number, z: number): Range | null => {
    let i = a, f = z - 1;
    while (i < z && mapa.idx[i] < 0) i++;
    while (f > i && mapa.idx[f] < 0) f--;
    if (i >= z || mapa.idx[i] < 0 || mapa.idx[f] < 0) return null;
    const ni = mapa.nodos[mapa.idx[i]], nf = mapa.nodos[mapa.idx[f]];
    if (!ni?.isConnected || !nf?.isConnected) return null;
    const r = document.createRange();
    r.setStart(ni, mapa.off[i]); r.setEnd(nf, mapa.off[f] + 1);
    return r;
  };
  const rangos = (a: number, z: number): Range[] => { // one range per text node, so the ink never covers a button between them
    const out: Range[] = [];
    let k = a;
    while (k < z) {
      while (k < z && mapa.idx[k] < 0) k++;
      if (k >= z) break;
      const n = mapa.idx[k];
      let f = k;
      while (f + 1 < z && (mapa.idx[f + 1] === n || (mapa.idx[f + 1] < 0 && mapa.idx[f + 2] === n))) f++;
      const r = rango(k, f + 1);
      if (r) out.push(r);
      k = f + 1;
    }
    return out;
  };
  const secar = (en: number): void => {
    if (!tinta) return;
    seco!.clear(); secando!.clear();
    if (en <= 0 || estado === "parado") return;
    const ahora = palabraEn(mapa.texto, en)[0], tres = palabrasAtras(mapa.texto, en, 3);
    for (const r of rangos(0, tres)) seco!.add(r);
    if (ahora > tres) for (const r of rangos(tres, ahora)) secando!.add(r);
  };
  const ponerBola = (): void => {
    if (bola) return;
    bola = document.createElement("div");
    bola.className = o.papel ? "lec-bola lec-papel" : "lec-bola"; bola.setAttribute("aria-hidden", "true");
    puntos = [];
    for (let i = N_ESTELA - 1; i >= 0; i--) { const p = document.createElement("i"); p.style.setProperty("--i", String(i)); bola.append(p); puntos[i] = p; }
    document.body.append(bola);
  };
  const quitarBola = (): void => { bola?.remove(); bola = null; puntos = []; rastro = []; colocada = false; palabra = null; inicioPalabra = -1; };

  // ---- where the voice is ----
  const hablado = (): number => { // characters into the current sentence beyond `dentro`
    if (limite > 0) return limite;
    if (!desde) return 0;
    const s = (performance.now() - desde) / 1000;
    return letraHablada((q.partes[frase] ?? "").slice(dentro), s * LETRAS_POR_SEGUNDO * ritmoFrase * 0.94);
  };
  const posicion = (): number => {
    const a = q.starts[frase] ?? 0, z = a + (q.partes[frase]?.length ?? 1) - 1;
    return Math.min(a + dentro + (estado === "leyendo" ? hablado() : 0), z);
  };
  const palabras = (): number => (mapa.texto ? mapa.texto.split(" ").length : 0);
  const pintarBarra = (): void => {
    const en = posicion(), total = Math.max(1, mapa.texto.length - 1), dura = duracion(palabras(), ritmo), f = Math.min(1, en / total);
    regla.style.setProperty("--p", String(f));
    const a = reloj(f * dura), b = reloj(dura);
    tiempo.textContent = `${a} / ${b}`;
    regla.setAttribute("aria-valuenow", String(Math.round(f * 100)));
    regla.setAttribute("aria-valuetext", tx(`${a} of ${b}`, `${a} de ${b}`));
  };
  const cuadroBola = (t: number): void => {
    cuadro = 0;
    if (estado === "parado") return;
    const dt = Math.min(0.05, tAnt ? (t - tAnt) / 1000 : 0.016);
    tAnt = t;
    if (estado === "leyendo") {
      const [a, z] = palabraEn(mapa.texto, posicion());
      if (a >= 0 && a !== inicioPalabra) {
        inicioPalabra = a; palabra = rango(a, z); tPalabra = performance.now();
        msPalabra = ((z - a + 1) / (LETRAS_POR_SEGUNDO * ritmo)) * 1000;
        secar(a); pintarBarra();
      }
    }
    const caja = palabra?.getClientRects()[0] ?? palabra?.getBoundingClientRect();
    if (bola && caja && (caja.width || caja.height)) {
      const k = estado === "leyendo" ? Math.min(1, (performance.now() - tPalabra) / Math.max(120, msPalabra)) : 0.5;
      const x = caja.left + caja.width * (0.15 + 0.7 * k), y = caja.top - 5;
      if (!colocada || quieto || Math.abs(y - by) > 220) { bx = x; by = y; vx = vy = 0; colocada = true; rastro = []; }
      else { const m = 2 * Math.sqrt(90); vx += (90 * (x - bx) - m * vx) * dt; vy += (90 * (y - by) - m * vy) * dt; bx += vx * dt; by += vy * dt; }
      const ola = quieto || estado !== "leyendo" ? 0 : Math.sin(t / (900 / ritmo)) * 1.2;
      rastro.unshift([bx, by + ola]);
      if (rastro.length > N_ESTELA * 3) rastro.length = N_ESTELA * 3;
      for (let i = 0; i < puntos.length; i++) { const p = rastro[Math.min(rastro.length - 1, i * 3)]; if (p) puntos[i].style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; }
    }
    cuadro = requestAnimationFrame(cuadroBola);
  };

  // ---- speaking ----
  const vozDe = (): SpeechSynthesisVoice | null => {
    const l = (document.documentElement.lang || "es").toLowerCase(), vs = voz.getVoices();
    return vs.find((v) => v.lang.toLowerCase() === l) ?? vs.find((v) => v.lang.toLowerCase().startsWith(l.slice(0, 2))) ?? null;
  };
  const intacto = (): boolean => { // the page may be redrawn under the voice: same words, new nodes → carry on; other words → stop
    if (mapa.nodos.every((n) => n.isConnected)) return true;
    const m = mapear(o.zona);
    if (m.texto !== mapa.texto) return false;
    mapa = m; q = cola(m); inicioPalabra = -1;
    return true;
  };
  const aVista = (i: number): void => { // a new sentence that starts out of sight: its scroller brings it in (nothing moves if it is already visible)
    const r = rango(q.starts[i] ?? 0, (q.starts[i] ?? 0) + 1), e = r?.startContainer.parentElement;
    if (e && i > 0) e.scrollIntoView({ block: "nearest", behavior: quieto ? "auto" : "smooth" });
  };
  const decir = (i: number, d = 0): void => {
    if (i >= q.partes.length || !intacto()) { parar(); return; }
    if (i !== frase) aVista(i);
    frase = i;
    dentro = d > 0 && d < q.partes[i].length - 1 ? q.partes[i].lastIndexOf(" ", d) + 1 : 0;
    limite = 0;
    const mio = turno, u = new SpeechSynthesisUtterance(q.partes[i].slice(dentro)), v = vozDe();
    if (v) u.voice = v;
    u.lang = v?.lang ?? (document.documentElement.lang || "es");
    u.rate = ritmo; ritmoFrase = ritmo; desde = performance.now();
    u.onstart = () => { if (mio === turno) desde = performance.now(); };
    u.onboundary = (e) => { if (mio === turno && typeof e.charIndex === "number" && e.charIndex > 0) limite = e.charIndex; };
    u.onend = () => { if (mio === turno && estado === "leyendo") decir(frase + 1); };
    u.onerror = (e) => { if (mio === turno && e.error !== "interrupted" && e.error !== "canceled") parar(); };
    voz.speak(u);
  };
  const vigilar = (): void => { // some browsers pause a long voice on their own: nudge it on
    if (vivo === undefined) vivo = window.setInterval(() => { if (estado === "leyendo" && voz.paused) voz.resume(); }, 5000);
  };
  const callar = (): void => { if (vivo !== undefined) { clearInterval(vivo); vivo = undefined; } };
  const pintar = (): void => {
    barra.hidden = estado === "parado";
    barra.classList.toggle("abierta", estado !== "parado");
    play.innerHTML = icono(estado === "leyendo" ? "pause-fill" : "play-fill", 18);
    const t = estado === "leyendo" ? tx("Pause", "Pausa") : tx("Resume", "Seguir");
    play.setAttribute("aria-label", t); play.title = t;
    nombre.textContent = o.titulo();
    if (bola) { bola.classList.toggle("en-pausa", estado === "pausa"); }
    pintarBarra();
    o.alCambiar(estado);
  };
  const empezar = (): void => {
    const m = mapear(o.zona);
    if (m.texto !== mapa.texto) { mapa = m; q = cola(mapa); frase = 0; dentro = 0; } else mapa = m;
    if (!mapa.texto) return;
    turno++; voz.cancel();
    estado = "leyendo"; inicioPalabra = -1;
    ponerBola(); pintar(); vigilar(); decir(frase, dentro);
    if (!cuadro) { tAnt = 0; cuadro = requestAnimationFrame(cuadroBola); }
    vivoTexto.textContent = tx("Reading", "Leyendo");
  };
  const pausar = (): void => {
    dentro += hablado(); limite = 0; estado = "pausa"; turno++; voz.cancel(); callar(); pintar();
    vivoTexto.textContent = tx("Paused", "En pausa");
  };
  const seguir = (): void => { estado = "leyendo"; turno++; pintar(); vigilar(); decir(frase, dentro); if (!cuadro) { tAnt = 0; cuadro = requestAnimationFrame(cuadroBola); } vivoTexto.textContent = tx("Reading", "Leyendo"); };
  function parar(): void {
    if (estado === "parado") return;
    turno++; estado = "parado"; frase = 0; dentro = 0; limite = 0; desde = 0;
    voz.cancel(); callar(); secar(0); quitarBola();
    if (cuadro) { cancelAnimationFrame(cuadro); cuadro = 0; }
    pintar();
    vivoTexto.textContent = "";
  }
  const ir = (en: number): void => { // a tap on the ruler: from the head of that sentence
    const { indice, desplazamiento } = situar(q.starts, inicioDeFrase(mapa.texto, en));
    turno++; voz.cancel();
    frase = indice; dentro = desplazamiento; limite = 0; inicioPalabra = -1;
    if (estado === "leyendo") decir(frase, dentro);
    else { const [a, z] = palabraEn(mapa.texto, posicion()); palabra = a >= 0 ? rango(a, z) : null; secar(a); pintarBarra(); }
  };

  play.addEventListener("click", () => (estado === "leyendo" ? pausar() : seguir()));
  quitar.addEventListener("click", () => parar());
  velocidad.addEventListener("click", () => {
    ritmo = siguienteRitmo(ritmo); guardarRitmo(ritmo); pintarRitmo();
    if (estado === "leyendo") { dentro += hablado(); limite = 0; turno++; voz.cancel(); decir(frase, dentro); }
    pintarBarra();
  });
  regla.addEventListener("pointerdown", (e) => {
    const r = regla.getBoundingClientRect();
    ir(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (mapa.texto.length - 1)));
  });
  regla.addEventListener("keydown", (e) => {
    const en = inicioDeFrase(mapa.texto, posicion());
    if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); const m = /[.!?…] /.exec(mapa.texto.slice(en)); if (m) ir(en + m.index + 2); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); ir(en > 1 ? inicioDeFrase(mapa.texto, en - 2) : 0); }
    else if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); ir(0); }
  });
  addEventListener("pagehide", () => parar());
  pintar();
  const refrescar = (): void => {
    barra.setAttribute("aria-label", tx("Reading player", "Reproductor de lectura"));
    regla.setAttribute("aria-label", tx("Reading position", "Posición de la lectura"));
    const t = tx("Stop listening", "Dejar de escuchar"); quitar.setAttribute("aria-label", t); quitar.title = t;
    pintarRitmo(); pintar();
  };
  return {
    refrescar,
    alternar: () => (estado === "parado" ? empezar() : estado === "leyendo" ? pausar() : seguir()),
    parar,
    estado: () => estado,
  };
}
