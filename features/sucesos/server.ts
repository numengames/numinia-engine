// sucesos — server part (v1, Y48). The server runs every event, once a second (PASO_TICKS ticks): it counts the
// announcement down, advances a running event by whole numbers (`ritmo`), remembers who stood in the zone, and at the
// end gives EVERY participant the whole reward and draws the chained event from its own integer RNG (core's mulberry32,
// seeded: same seed and same visits → the same chain). A feature never touches the simulation, so this RNG is a stream of
// its own, kept apart from the sim's. Nothing here reads a clock or `Math.random`.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { NO_PUEDE, guardarEnMundo, puedeInterruptor, vigilarPermiso } from "../interruptor.ts";
import type { EntornoMundo } from "../interruptor.ts";
import { sucesos, ALCANCE_M, PASO_TICKS } from "./feature.ts";
import { PROGRESO_ESCALA } from "./feature.ts";
import { elegirSiguiente, leerSucesos, ritmo } from "./esquema.ts";
import type { Fase } from "./feature.ts";
import type { SucesoFichero } from "./esquema.ts";

type Vivo = { f: SucesoFichero; fase: Fase; quedan: number; progreso: number; ayudan: number; hitos: number; participantes: number[]; desde: number };

const cortar = (t: string, max: number): string => {
  const s = String(t ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = ""; for (const ch of s) { if (enc.encode(out + ch).length > max - 3) break; out += ch; }
  return out + "…";
};
const personas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
/** The sentence a card and `mirar` give for an event in its phase. */
export function fraseDe(nombre: string, fase: Fase, quedan: number, progreso: number, ayudan: number): string {
  if (fase === "anunciado") return `${nombre}: empieza en ${quedan} s.`;
  if (fase === "curso") return `${nombre}: va por el ${Math.floor(progreso / 10)} %, ${ayudan ? `${personas(ayudan)} ayudando` : "avanza solo, sin nadie"}.`;
  return `${nombre}: ahora no pasa nada.`;
}

export const FICHERO = "sucesos.json", ESQUEMA = "numinia-engine/sucesos@1";
const APAGADO = "Los sucesos están apagados en este mundo (quien dirige los enciende en Entorno).";
const redondo = (n: number) => Math.round(n * 100) / 100;

/** `activa`: the switch (absent = on when `sucesos` is given, off otherwise). `io`: the world's folder, where the switch keeps sucesos.json (none = it lasts in the server's store). */
export const crearSucesos = (opts: { sucesos?: SucesoFichero[]; semilla?: number; activa?: boolean; io?: EntornoMundo } = {}) => serverPart(sucesos, (api: ServerApi) => {
  // Without a folder to write, what the switch changed (on/off and the list it made) lives in the server's store, so it survives a restart.
  const guardadoEstado = opts.io?.escribir ? undefined : api.store.get("estado") as { activa?: boolean; sucesos?: unknown } | undefined;
  let encendido = typeof guardadoEstado?.activa === "boolean" ? guardadoEstado.activa : (opts.activa ?? opts.sucesos !== undefined);
  let lista: SucesoFichero[] = guardadoEstado?.sucesos !== undefined ? leerSucesos({ sucesos: guardadoEstado.sucesos }).valor : opts.sucesos ?? [];
  const vivos: Vivo[] = [];
  const rng = new Uint32Array([(opts.semilla ?? 1) >>> 0]);
  const por = (id: string) => vivos.find((v) => v.f.id === id);
  const publicar = (v: Vivo, texto?: string) => {
    const { f } = v;
    const m: Msg = { nombre: f.nombre, x: f.x, y: f.y ?? 0, z: f.z, radio: f.radio, fase: v.fase, quedan: v.quedan, progreso: Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), ayudan: v.ayudan, texto: cortar(texto ?? fraseDe(f.nombre, v.fase, v.quedan, Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), v.ayudan), 120) };
    if (!api.state.set(f.id, m, { at: { x: f.x, z: f.z } })) api.log(`sucesos: «${f.id}» no cabe en el esquema`);
  };
  const anunciar = (v: Vivo) => {
    v.fase = "anunciado"; v.quedan = v.f.aviso; v.progreso = 0; v.ayudan = 0; v.hitos = 0; v.participantes = []; v.desde = api.tick(); // it counts from the NEXT step, never in the one that woke it
    publicar(v);
    api.emit("anuncio", { id: v.f.id, nombre: cortar(v.f.nombre, 60), texto: cortar(v.f.anuncio, 120), quedan: v.quedan }, { near: { x: v.f.x, z: v.f.z }, radius: ALCANCE_M });
    api.log(`[sucesos] ${v.f.id} anunciado (empieza en ${v.quedan} s)`);
  };
  /** Put the world's events in the shared state (the ones the file says start with the server get their announcement on the first step: nobody is here yet to hear it, the card tells whoever arrives). */
  const montar = () => {
    for (const f of lista) {
      const v: Vivo = { f, fase: "dormido", quedan: 0, progreso: 0, ayudan: 0, hitos: 0, participantes: [], desde: -1 };
      vivos.push(v);
      if (f.empieza) { v.fase = "anunciado"; v.quedan = f.aviso; }
      publicar(v);
    }
  };
  const desmontar = () => { for (const v of vivos) api.state.delete(v.f.id); vivos.length = 0; };
  /** Keep the switch: in sucesos.json (every other key kept as it is), else in the server's store. */
  const guardarInterruptor = (cambios: Record<string, unknown>): string => {
    const r = guardarEnMundo(opts.io, FICHERO, ESQUEMA, cambios, api.log);
    if (r === "sin carpeta") { api.store.set("estado", { activa: encendido, sucesos: lista, ...cambios }); return ""; }
    return r;
  };
  if (encendido) montar();

  const donde = (v: Vivo) => ({ near: { x: v.f.x, z: v.f.z }, radius: ALCANCE_M });
  const termina = (v: Vivo) => {
    const { f } = v;
    const presentes = api.players();
    const premiados = v.participantes.filter((e) => presentes.includes(e)).sort((a, b) => a - b);
    for (const e of premiados) { // the WHOLE reward to each one: the same for everybody, never divided
      api.emit("recompensa", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(f.recompensa.texto, 120), cosa: f.recompensa.cosa, cuanto: f.recompensa.cuanto }, { to: e });
      if (f.recompensa.cosa && f.recompensa.cuanto > 0) api.emit("otorga", { id: f.id, quien: e, cosa: f.recompensa.cosa, cuanto: f.recompensa.cuanto }, "server");
    }
    const sig = elegirSiguiente(f.siguiente, rng);
    const texto = f.final || `${f.nombre} ha terminado${premiados.length ? `: ${personas(premiados.length)} tomaron parte` : ""}.`;
    api.emit("termina", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(texto, 120), participantes: premiados.length, siguiente: sig }, donde(v));
    api.emit("cadena", { id: f.id, siguiente: sig, participantes: premiados.length }, "server");
    api.log(`[sucesos] ${f.id} termina: ${premiados.length} participante(s), siguiente «${sig}»`);
    v.fase = "dormido"; v.quedan = 0; v.progreso = 0; v.ayudan = 0; v.participantes = [];
    publicar(v);
    const otro = sig ? por(sig) : undefined;
    if (otro && otro.fase === "dormido") anunciar(otro);
    else if (otro) api.log(`[sucesos] ${sig} ya estaba en marcha: no se anuncia otra vez`);
  };
  const paso = (v: Vivo) => {
    const { f } = v;
    if (v.desde === api.tick()) return;
    if (v.fase === "anunciado") {
      v.quedan = Math.max(0, v.quedan - 1);
      if (v.quedan > 0) return publicar(v);
      v.fase = "curso"; v.progreso = 0; v.hitos = 0;
      api.emit("hito", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(`${f.nombre} ha empezado. Quien esté en su zona lo acelera.`, 120), progreso: 0, ayudan: 0 }, donde(v));
      return publicar(v);
    }
    if (v.fase !== "curso") return;
    const dentro = api.overlapSphere(f.x, f.y ?? 0, f.z, f.radio);
    for (const e of dentro) if (!v.participantes.includes(e)) v.participantes.push(e);
    v.ayudan = dentro.length;
    v.progreso = Math.min(PROGRESO_ESCALA, v.progreso + ritmo(f, dentro.length));
    const cuarto = Math.floor(v.progreso / (PROGRESO_ESCALA / 4));
    if (v.progreso < PROGRESO_ESCALA && cuarto > v.hitos) {
      v.hitos = cuarto;
      api.emit("hito", { id: f.id, nombre: cortar(f.nombre, 60), texto: cortar(`${f.nombre}: ${cuarto * 25} %, ${v.ayudan ? personas(v.ayudan) + " ayudando" : "avanza solo"}.`, 120), progreso: cuarto * 250, ayudan: v.ayudan }, donde(v));
    }
    if (v.progreso >= PROGRESO_ESCALA) return termina(v);
    publicar(v);
  };
  api.onTick((t) => { if (encendido && t % PASO_TICKS === 0) for (const v of vivos) paso(v); });

  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo, 160) }, { to: e }); };
  const mirar = (e: number, id: string) => {
    if (!encendido) return rechazar(e, APAGADO);
    const v = por(id);
    if (!v) return rechazar(e, `No hay ningún evento «${cortar(id, 16)}».`);
    api.emit("estado", { id, texto: cortar(fraseDe(v.f.nombre, v.fase, v.quedan, Math.floor(v.progreso / (PROGRESO_ESCALA / 1000)), v.ayudan), 120) }, { to: e });
  };
  const lanzar = (e: number, id: string) => {
    if (!encendido) return rechazar(e, APAGADO);
    if (!puedeInterruptor(api, e)) return rechazar(e, NO_PUEDE);
    const v = por(id);
    if (!v) return rechazar(e, `No hay ningún evento «${cortar(id, 16)}».`);
    if (v.fase !== "dormido") return rechazar(e, `${v.f.nombre} ya está en marcha.`);
    anunciar(v);
  };
  api.on("mirar", (e, m) => mirar(e, String(m.id ?? "")));
  api.on("lanzar", (e, m) => lanzar(e, String(m.id ?? "")));

  api.onJoin((e) => { api.emit("encendido", { activa: encendido }, { to: e }); });
  vigilarPermiso(api);
  /** The switch: who directs or rules turns the events on or off for the whole world. The file's events are kept either way; what was running stops when it is off. */
  api.on("encender", (e, m) => {
    if (!puedeInterruptor(api, e)) return rechazar(e, NO_PUEDE);
    const activa = m.activa === true, quien = cortar(api.who(e)?.nombre ?? `Persona ${e}`, 40) || `Persona ${e}`;
    if (activa === encendido) return rechazar(e, activa ? "Los sucesos ya están encendidos." : "Los sucesos ya están apagados.");
    if (activa) {
      let nuevos = lista, cambios: Record<string, unknown> = { activa: true };
      if (!nuevos.length) { // first time, no event defined: a sleeping example a few metres from who turns it on (the director launches it with the card or /evento), kept in sucesos.json
        const escrito = (opts.io?.leer?.(FICHERO) as { sucesos?: unknown } | undefined)?.sucesos;
        if (Array.isArray(escrito) && escrito.length) return rechazar(e, "sucesos.json lista eventos pero ninguno vale: arréglalos a mano (el motivo de cada uno está en el registro del servidor) antes de encender.");
        const p = api.position(e);
        if (!p) return;
        const ejemplo = { id: "ejemplo", nombre: "Suceso de ejemplo", x: redondo(p.x + 10), z: redondo(p.z), y: redondo(p.y), radio: 8, anuncio: "Algo se acerca: quien esté cerca lo acelera", aviso: 10, duracion: 120, recompensa: { texto: "Has tomado parte en el suceso", cosa: "", cuanto: 0 } };
        const leido = leerSucesos({ sucesos: [ejemplo] });
        nuevos = leido.valor;
        cambios = { activa: true, sucesos: [ejemplo] };
      }
      const fallo = guardarInterruptor(cambios);
      if (fallo) return rechazar(e, fallo);
      lista = nuevos; encendido = true; montar();
      api.emit("encendido", { activa: true }, "all");
      api.log(`[sucesos] ${quien} enciende los sucesos (${lista.length})`);
    } else {
      const fallo = guardarInterruptor({ activa: false });
      if (fallo) return rechazar(e, fallo);
      encendido = false; desmontar();
      api.emit("encendido", { activa: false }, "all");
      api.log(`[sucesos] ${quien} apaga los sucesos (la lista se guarda; lo que corría se para)`);
    }
  });

  // the chat (a keyboard, VR included): /evento <id> (what is going on) · /evento <id> lanzar (who directs)
  api.listen("chat", "orden", (m) => {
    const partes = String(m.texto ?? "").trim().split(/\s+/), from = Number(m.quien);
    if ((partes[0] ?? "").toLowerCase() !== "evento") return false;
    if (!encendido) { rechazar(from, APAGADO); return true; }
    const id = (partes[1] ?? "").toLowerCase();
    if (!id) { rechazar(from, `Escribe /evento y el nombre: ${vivos.map((v) => v.f.id).join(", ") || "este mundo no tiene sucesos"}.`); return true; }
    if ((partes[2] ?? "").toLowerCase() === "lanzar") lanzar(from, id); else mirar(from, id);
    return true;
  });
});

export default crearSucesos();
