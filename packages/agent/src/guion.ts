// guion (P4, escalón E0): what an inhabitant does with NO language model. All policy is here, in code (SABER §3.5,
// STD-050 AGW-006/012/013): it walks its route; greets whoever comes near (once per person per `saludo.cada`);
// answers only when called by its name; short orders («sígueme», «quieta», «pasea», «saluda», «baila») are decided
// here; it never answers another AI (loops between agents were the first failures of others: note 08 §3.9) and never
// speaks more than once every 2 s. Presence (2026-11-11): while a person is in its bubble (the server's `mira`) it leaves its
// walk and stays with them, facing them; alone again, it waits PRESENCIA_RESPIRO_TICKS and walks on. A brain (P5a, mente.ts) plugs in through `pensar`: it gets only what this skeleton
// lets through (called by name, not a short order, not an AI) and, when it cannot think, the script answers.
import { Cuerpo, esIA } from "./index.ts";
import type { Oido } from "./index.ts";
import type { Habitante } from "./formato.ts";
import { FRASE_MAX } from "./formato.ts";
import { limpiarRespuesta } from "./cerebro.ts";
import { MARCA_IA } from "../../instance/src/identidad.ts";

export const HZ = 20;
export const HABLAR_CADA_TICKS = 2 * HZ;       // its own messages: at most one every 2 s
export const SALUDAR_CADA_TICKS = 3 * HZ;      // greetings: at most one every 3 s (a crowd arriving is not a flood)
export const MIRAR_CADA_TICKS = HZ / 2;        // who is near is reviewed twice a second
export const SEGUIR_MAX_TICKS = 3 * 60 * HZ;   // it follows someone 3 min at most, then goes back to its walk
export const PERDIDO_TICKS = 5 * HZ;           // the one it follows out of sight for 5 s: back to its walk
export const ORDEN_MAX_PALABRAS = 6;           // a short order (AGW-013); longer is conversation
export const PRESENCIA_RESPIRO_TICKS = 3 * HZ;  // alone again: it waits 3 s before going back to its walk (someone stepping out and back in)

export type Modo = "pasear" | "seguir" | "quieta";

/** Lower case, no accents, only letters and digits separated by single spaces. */
export const normal = (t: string): string => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, " ").trim();
const tiene = (frase: string, palabra: string) => ` ${frase} `.includes(` ${palabra} `);

const ORDENES: { modo: Modo | "saludar" | "bailar"; palabras: string[] }[] = [
  { modo: "seguir", palabras: ["sigueme", "ven", "acompaname", "ven conmigo"] },
  { modo: "quieta", palabras: ["quieta", "quieto", "espera", "alto", "detente", "quedate"] }, // never «para»: it is a preposition (SABER §3.5)
  { modo: "pasear", palabras: ["pasea", "sigue paseando", "vuelve", "continua", "puedes irte"] },
  { modo: "saludar", palabras: ["saluda"] },
  { modo: "bailar", palabras: ["baila"] },
];

export class Guion {
  readonly c: Cuerpo;
  readonly h: Habitante;
  modo: Modo = "pasear";
  private punto = 0;
  private esperaHasta = 0;
  private habloEn = -1e9;
  private saludoEn = -1e9;
  private frase = 0;
  private siguiendo = { entidad: -1, desde: 0, vistoEn: 0 };
  private presente = -1;     // the person it stays with (presence), -1 = walking
  private soloDesde = 0;     // tick it was last with someone
  private readonly saludados = new Map<string, number>(); // name -> tick greeted (names are what stays the same)
  private readonly llamada: string;
  readonly diario: string[] = [];                          // what it did and why (tests, and the service's log)
  /** P5a: the brain's turn. Called with what someone said to it (by name, not a short order); true = it takes it
   * (it will answer later), false = the script answers now (no brain, over a cap, busy…). */
  pensar: ((o: Oido) => boolean) | null = null;
  /** IA5 (set by Mente only when the file has `cerebro.topeDiario`): true = its daily budget is spent and said, so it says nothing more today. */
  silencio: (() => boolean) | null = null;
  /** IA5 (idem): what it puts before its first words to each person («Soy una IA · I'm an AI.»); "" = nothing, as always. */
  presentacion = "";
  private readonly presentados = new Set<string>();

  constructor(c: Cuerpo, h: Habitante) {
    this.c = c; this.h = h;
    this.llamada = normal(h.nombre).split(" ")[0] ?? normal(h.id);
    c.alOir((o) => this.oir(o));
  }

  /** One tick: the body's step plus the script's decisions (cheap: no allocation on most ticks). */
  paso(): void {
    const t = this.c.tick;
    if (this.c.dentro()) {
      if (this.modo === "pasear") this.pasear(t);
      else if (this.modo === "seguir") this.vigilarSeguir(t);
      if (t % MIRAR_CADA_TICKS === 0) this.saludar(t);
    }
    this.c.paso();
  }

  private pasear(t: number): void {
    if (this.acompanada(t)) return;
    if (!this.c.llegado() || t < this.esperaHasta) return;
    const r = this.h.ruta, p = r[this.punto % r.length], me = this.c.posicion();
    if (Math.hypot(p.x - me.x, p.z - me.z) <= 0.8) { // here: wait, then the next point
      if (r.length === 1) return;
      this.punto = (this.punto + 1) % r.length;
      this.esperaHasta = t + Math.round(this.h.pausa * HZ);
      return;
    }
    this.c.irA(p.x, p.z);
  }

  /** Presence: with someone in its bubble it stops and stays (true = no walking this tick). Alone, it waits a moment, then walks on. */
  private acompanada(t: number): boolean {
    const con = this.c.conQuien();
    if (con >= 0) {
      if (this.presente !== con) { this.presente = con; this.c.parar(); this.diario.push(`${t} se queda con ${con} (en su burbuja)`); }
      this.soloDesde = t;
      return true;
    }
    if (this.presente < 0) return false;
    if (t - this.soloDesde < PRESENCIA_RESPIRO_TICKS) return true;
    this.presente = -1; this.diario.push(`${t} vuelve a su paseo (se ha quedado sola)`);
    return false;
  }

  private vigilarSeguir(t: number): void {
    const s = this.siguiendo, visto = this.c.cercanos(30).some((g) => g.entidad === s.entidad);
    if (visto) s.vistoEn = t;
    if (t - s.desde > SEGUIR_MAX_TICKS || t - s.vistoEn > PERDIDO_TICKS) { this.cambiar("pasear", t - s.desde > SEGUIR_MAX_TICKS ? "tres minutos siguiendo" : "le perdí de vista"); }
  }

  private saludar(t: number): void {
    if (t - this.saludoEn < SALUDAR_CADA_TICKS || t - this.habloEn < HABLAR_CADA_TICKS) return;
    const s = this.h.saludo;
    for (const g of this.c.cercanos(s.radio)) {
      if (!g.nombre || g.ia || /^Robot \d+$/.test(g.nombre)) continue; // people only: never another AI, never the load robots
      const antes = this.saludados.get(g.nombre);
      if (antes !== undefined && t - antes < s.cada * HZ) continue;
      this.saludados.set(g.nombre, t);
      this.saludoEn = t;
      this.hablar(s.frases[this.frase++ % s.frases.length], g.nombre, t, `saluda a ${g.entidad}`);
      if (s.gesto) this.c.gesto(s.gesto);
      return;
    }
  }

  private oir(o: Oido): void {
    if (esIA(o.nombre)) return; // never answers an AI: no loops between agents
    const texto = normal(o.texto);
    if (!tiene(texto, this.llamada)) return; // only when called by its name
    const t = this.c.tick, resto = texto.split(" ").filter((w) => w !== this.llamada);
    if (resto.length <= ORDEN_MAX_PALABRAS) {
      const frase = resto.join(" ");
      // with a brain, an order must BE the phrase («sígueme», «quieta ya»), not a word inside a request («vuelve a poner la mesa»)
      const es = (p: string) => (this.pensar ? frase === p || (frase.startsWith(`${p} `) && resto.length <= 3) : tiene(frase, p));
      const orden = ORDENES.find((x) => x.palabras.some(es));
      if (orden) { this.ordenar(orden.modo, o, t); return; }
    }
    if (this.pensar?.(o)) { this.diario.push(`${t} piensa (le habla ${o.quien})`); return; }
    this.responderGuion(o);
  }

  /** The script's answer (E0): the first `respuestas` whose word appears, or `siNoEntiende`. */
  responderGuion(o: Oido): void {
    const texto = normal(o.texto), t = this.c.tick;
    const r = this.h.respuestas.find((x) => x.si.some((w) => tiene(texto, normal(w))));
    this.hablar(r ? r.dice : this.h.siNoEntiende, o.nombre, t, r ? `contesta «${r.si[0]}»` : "no entiende");
  }

  /** What a brain may ask the body to do as a mode (go back to its walk, stay, follow who spoke). */
  ordenar(modo: Modo | "saludar" | "bailar", o: Oido, t: number, callada = false): void {
    const decir = (frase: string, porque: string) => { if (!callada) this.hablar(frase, o.nombre, t, porque); };
    if (modo === "saludar" || modo === "bailar") { this.c.gesto(modo); this.diario.push(`${t} gesto ${modo} (orden de ${o.quien})`); return; }
    if (modo === "seguir") {
      this.siguiendo = { entidad: o.quien, desde: t, vistoEn: t };
      this.c.seguir(o.quien, 2);
      this.cambiar("seguir", `orden de ${o.quien}`);
      decir("Voy contigo, {nombre}. Dime «quieta» o «pasea» cuando quieras.", "acepta seguir");
      return;
    }
    if (modo === "quieta") { this.c.parar(); this.cambiar("quieta", `orden de ${o.quien}`); decir("Me quedo aquí.", "se queda"); return; }
    this.c.parar(); this.cambiar("pasear", `orden de ${o.quien}`); decir("Vuelvo a mi paseo.", "vuelve a pasear");
  }

  /** P5a: the brain sent the body somewhere: it stays there (the walk would pull it back) until told otherwise. */
  irA(x: number, z: number, porque: string): void { this.c.irA(x, z); this.cambiar("quieta", porque); this.c.irA(x, z); }

  private cambiar(modo: Modo, porque: string): void {
    if (modo !== "seguir" && this.modo === "seguir") this.c.parar();
    this.modo = modo; this.diario.push(`${this.c.tick} modo ${modo} (${porque})`);
  }

  /** Say something now (the 2-second rule still applies). {nombre} = who it speaks to. */
  get habloEnTick(): number { return this.habloEn; }
  hablar(plantilla: string, nombre: string, t: number, porque: string, canal: "cerca" | "zona" = "cerca", aunCallada = false): void {
    if (this.silencio?.() && !aunCallada) { this.diario.push(`${t} calla (su tope del día está gastado): ${porque}`); return; }
    if (t - this.habloEn < HABLAR_CADA_TICKS) { this.diario.push(`${t} calla (habló hace menos de 2 s): ${porque}`); return; }
    const quien = nombre.endsWith(MARCA_IA) ? nombre.slice(0, -MARCA_IA.length) : nombre;
    let texto = plantilla.replaceAll("{nombre}", quien.slice(0, 32));
    if (this.presentacion && !this.presentados.has(quien)) { // first words to this person: it says it is an AI (IA5)
      texto = limpiarRespuesta(`${this.presentacion}${texto}`, FRASE_MAX);
      if (this.presentados.size >= 500) this.presentados.clear(); // bounded; at worst someone hears it twice
      this.presentados.add(quien);
    }
    const r = this.c.decir(texto, canal);
    this.habloEn = t;
    this.diario.push(`${t} dice «${texto}» (${porque})${r.ok ? "" : ` NO: ${r.why}`}`);
  }
}
