// V6 part 2 · the voice pool's source cap with accessibility first, the head that the priority is counted from, one pool per
// page, and silence while the tab is hidden. A fake `AudioContext` (Node has no Web Audio): what is checked is WHO sounds,
// not how it sounds.
import test from "node:test";
import assert from "node:assert/strict";
import { crearNucleo } from "../packages/render/src/audio/nucleo.ts";
import { crearVoces, voces, VOCES_MAX, RESERVA_ACCESIBLE, CABEZA_PASO_M, BONO_ACCESIBLE, efectivaDe } from "../packages/render/src/audio/voces.ts";
import { alMoverCabeza, crearOyente, type Camara, type Escucha } from "../packages/render/src/audio/oyente.ts";
import { montarBalizaSonora } from "../apps/plaza/baliza-sonora.ts";

type Param = { value: number; setTargetAtTime(v: number): void; setValueAtTime(v: number): void };
const param = (v = 0): Param => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; } });
type Nodo = Record<string, unknown> & { tipo: string };

function falso() {
  const nodos: Nodo[] = [];
  const nodo = (tipo: string, extra: Record<string, unknown> = {}): Nodo => {
    const n = { tipo, connect(d: unknown) { return d; }, disconnect() {}, ...extra } as Nodo;
    nodos.push(n);
    return n;
  };
  const ctx = {
    state: "running", currentTime: 0, destination: { tipo: "destino" },
    listener: Object.fromEntries(["positionX", "positionY", "positionZ", "forwardX", "forwardY", "forwardZ", "upX", "upY", "upZ"].map((k) => [k, param()])),
    createGain: () => nodo("gain", { gain: param(1) }),
    createBiquadFilter: () => nodo("filtro", { type: "", frequency: param(350) }),
    createPanner: () => nodo("panner", { panningModel: "equalpower", positionX: param(), positionY: param(), positionZ: param() }),
    createBufferSource: () => { const n = nodo("fuente", { playbackRate: param(1), start() {}, stop() {} }); return n; },
    createMediaElementSource: () => nodo("medio"),
    createDynamicsCompressor: () => nodo("limitador", { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    suspend() { ctx.state = "suspended"; return Promise.resolve(); },
    resume() { ctx.state = "running"; return Promise.resolve(); },
    addEventListener() {},
  };
  return ctx;
}
const buf = (duracion = 10) => ({ duration: duracion, length: Math.round(duracion * 48000), numberOfChannels: 1, sampleRate: 48000 }) as unknown as AudioBuffer;

/** `nivel` fijo (como las pruebas de S3) o, sin decirlo, el que la página pone en el núcleo. */
function banco(nivel?: "A" | "B" | "C" | "D") {
  const ctx = falso();
  const nucleo = crearNucleo({ crear: () => ctx as unknown as AudioContext, hayGesto: () => true, trasGesto: (f) => f(), enCadaGesto: () => {}, visibilidad: () => false });
  const v = crearVoces({ nucleo, nivel, azar: () => 0.5, traer: async () => new ArrayBuffer(8), medio: () => ({ play: () => Promise.resolve(), pause() {}, loop: false }) as unknown as HTMLMediaElement });
  return { nucleo, v, ctx };
}
const punto = (x: number) => ({ x, y: 0, z: 0 });
const efecto = (v: ReturnType<typeof banco>["v"], id: string, x: number, extra: Record<string, unknown> = {}) =>
  v.reproducir({ id, buffer: buf(), posicion: punto(x), cooldown: 0, ...extra })!;

test("V6 · el tope sale del nivel del aparato que la página pone en el núcleo (A 32 · B 16 · C 8 · D 4), sin decirlo al pool", () => {
  for (const n of ["A", "B", "C", "D"] as const) {
    const b = banco();
    assert.equal(b.nucleo.aparato(), "A", "sin decir nada, A");
    b.nucleo.aparato(n);
    assert.equal(b.v.estado().nivel, n);
    assert.equal(b.v.estado().tope, VOCES_MAX[n]);
    for (let i = 0; i < VOCES_MAX[n] + 5; i++) efecto(b.v, `e${i}`, 1);
    assert.equal(b.v.estado().reales, VOCES_MAX[n], `en ${n} suenan ${VOCES_MAX[n]} y ni una más`);
  }
  const fijo = banco("C"); fijo.nucleo.aparato("A");
  assert.equal(fijo.v.estado().tope, VOCES_MAX.C, "un pool al que se le dijo el nivel a mano lo respeta");
  const raro = banco(); raro.nucleo.aparato("Z" as never);
  assert.equal(raro.nucleo.aparato(), "A", "un nivel que no existe no cambia nada");
});

test("V6 · lo accesible nunca se aparta antes que lo que no lo es, aunque esté lejos y valga menos", () => {
  const b = banco("D");                                   // cabe 4
  const comunes = [0, 1, 2, 3].map((i) => efecto(b.v, `paso-${i}`, 1, { prioridad: 90 }));
  assert.ok(comunes.every((c) => c.real()), "cuatro sonidos comunes de prioridad 90 llenan el aparato");
  const baliza = efecto(b.v, "baliza", 40, { prioridad: 10, accesible: true });   // lejísimos y de prioridad baja
  assert.ok(baliza.real(), "pero la baliza, accesible, entra igualmente");
  assert.equal(comunes.filter((c) => c.real()).length, 3, "se aparta UNA de las comunes, no la baliza");
  assert.equal(b.v.estado().reales, 4);
  assert.ok(baliza.efectiva() < comunes[0].efectiva(), "y vale menos por prioridad y distancia: ganó por ser accesible");
  assert.ok(BONO_ACCESIBLE > efectivaDe(100, 0, 40), "el bono supera a cualquier prioridad efectiva posible");
  const e = b.v.estado().sonando.find((s) => s.id === "baliza")!;
  assert.equal(e.accesible, true);
  assert.equal(b.v.estado().sonando.filter((s) => s.accesible).length, 1);
});

test("V6 · un aviso (bus interfaz) y una voz de persona son accesibles sin pedirlo; entre dos accesibles manda la prioridad por distancia", () => {
  const b = banco("D");
  const aviso = b.v.reproducir({ id: "ui-aviso", buffer: buf(), bus: "interfaz", prioridad: 5 })!;          // en la cabeza, sin posición
  const voz = efecto(b.v, "voz", 2, { bus: "voz-gente", prioridad: 5 });
  for (let i = 0; i < 6; i++) efecto(b.v, `ruido-${i}`, 1, { prioridad: 100 });
  assert.ok(aviso.real() && voz.real(), "ni con seis efectos de prioridad 100 se calla un aviso o una voz");
  assert.equal(b.v.estado().sonando.find((s) => s.id === "ui-aviso")!.accesible, true);
  // entre accesibles: cuatro avisos accesibles ocupan el aparato y el de menor prioridad es el que espera
  const c = banco("D");
  const altos = [0, 1, 2].map((i) => c.v.reproducir({ id: `alto-${i}`, buffer: buf(), bus: "interfaz", prioridad: 90, cooldown: 0 })!);
  const bajo = c.v.reproducir({ id: "bajo", buffer: buf(), bus: "interfaz", prioridad: 20, cooldown: 0 })!;
  const otro = c.v.reproducir({ id: "otro", buffer: buf(), bus: "interfaz", prioridad: 80, cooldown: 0 })!;
  assert.ok(otro.real() && altos.every((a) => a.real()), "los de más prioridad suenan");
  assert.equal(bajo.real(), false, "el de menor prioridad entre los accesibles es el que se aparta");
});

test("V6 · las camas y la música no se llevan todos los sitios: queda la reserva para lo accesible", () => {
  for (const n of ["A", "B", "C", "D"] as const) {
    const b = banco(n);
    const tope = VOCES_MAX[n], reserva = Math.min(RESERVA_ACCESIBLE[n], tope - 1);
    for (let i = 0; i < tope + 2; i++) b.v.reproducir({ id: `musica-${i}`, buffer: buf(60), bus: "musica", loop: true, cooldown: 0 });
    assert.equal(b.v.estado().reales, tope - reserva, `${n}: la música solo ocupa ${tope - reserva} de ${tope}`);
    assert.equal(b.v.estado().reserva, reserva);
    const baliza = efecto(b.v, "baliza", 5, { accesible: true });
    assert.ok(baliza.real(), `${n}: la baliza tiene su sitio aunque haya música de sobra`);
    assert.equal(b.v.estado().reales, tope - reserva + 1);
  }
  // una cama accesible (la voz del lector, por ejemplo) no espera: puede usar la reserva
  const b = banco("D");
  for (let i = 0; i < 4; i++) b.v.reproducir({ id: `musica-${i}`, buffer: buf(60), bus: "musica", loop: true, cooldown: 0 });
  const lector = b.v.cama({ id: "lector", uri: "lector.opus", bus: "voz-lector", posicion: null })!;
  assert.ok(lector.real(), "la cama del lector de pantalla suena en la reserva");
});

test("V6 · la prioridad y el HRTF cuentan desde la CABEZA, y el reparto solo se rehace si se movió", () => {
  const b = banco("D");                                   // cabe 4
  b.v.cabeza({ x: 0, y: 0, z: 0 });
  const cerca = [efecto(b.v, "a", 0), efecto(b.v, "b", 1), efecto(b.v, "c", -1), efecto(b.v, "d", 2)];
  const lejos = efecto(b.v, "lejos", 40);
  assert.ok(cerca.every((c) => c.real()) && !lejos.real(), "con la cabeza en el origen, la de 40 m espera");
  b.v.cabeza({ x: 0.1, y: 0, z: 0 });                     // un respiro: menos que el paso
  assert.ok(CABEZA_PASO_M > 0.1);
  assert.equal(lejos.real(), false, "un movimiento menor que el paso no rehace el reparto");
  assert.equal(b.v.estado().sonando.find((s) => s.id === "lejos")!.distancia.toFixed(1), "39.9", "pero la distancia ya cuenta desde donde está la cabeza");
  b.v.cabeza({ x: 40, y: 0, z: 0 });                      // la cabeza se va junto a «lejos»
  assert.ok(lejos.real(), "ahora «lejos» está pegada a la cabeza y suena");
  assert.equal(b.v.estado().reales, 4);
  assert.equal(cerca.filter((c) => !c.real()).length, 1, "una de las que quedaron a 40 m se aparta");
});

test("V6 · con la pestaña oculta no se empieza nada y la cabeza no rehace el reparto; al volver, todo vuelve", () => {
  const b = banco("D");
  b.v.cabeza({ x: 0, y: 0, z: 0 });
  const cerca = [0, 1, 2, 3].map((i) => efecto(b.v, `c${i}`, 1));
  const lejos = efecto(b.v, "lejos", 40);
  b.nucleo.pausar(true, "pagina");
  assert.equal(b.nucleo.oculto(), true);
  assert.equal(b.v.reproducir({ id: "nuevo", buffer: buf(), posicion: punto(1), cooldown: 0 }), null, "oculta: ni se construye la cadena");
  assert.equal(b.v.estado().ocultas, 1);
  const nodosAntes = b.ctx.createGain.length; void nodosAntes;
  b.v.cabeza({ x: 40, y: 0, z: 0 });
  assert.equal(lejos.real(), false, "oculta: la cabeza se anota pero no se rehace el reparto");
  b.nucleo.pausar(false, "pagina");
  assert.equal(b.nucleo.oculto(), false);
  b.v.cabeza({ x: 40.5, y: 0, z: 0 });
  assert.ok(lejos.real(), "al volver, la siguiente vez que se mueve la cabeza el reparto se rehace");
  assert.ok(b.v.reproducir({ id: "otro", buffer: buf(), posicion: punto(40), cooldown: 0 }), "y vuelve a poder sonar");
  assert.ok(cerca.length === 4);
});

test("V6 · la pausa de otra razón no cuenta como pestaña oculta", () => {
  const b = banco("D"); b.nucleo.pausar(true, "otra");
  assert.equal(b.nucleo.oculto(), false);
});

test("V6 · el pool de la página es uno, y sigue a la cabeza que escribe oyente.ts", () => {
  assert.equal(voces(), voces(), "un solo pool para todo lo que suena");
  const vistas: number[] = [];
  const quitar = alMoverCabeza((p) => vistas.push(p.x));
  const m = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 7, 1.6, 3, 1]);
  const cam = { matrixWorld: { elements: m }, updateMatrixWorld() {} } as unknown as Camara;
  const escucha = Object.fromEntries(["positionX", "positionY", "positionZ", "forwardX", "forwardY", "forwardZ", "upX", "upY", "upZ"].map((k) => [k, param()])) as unknown as Escucha;
  const o = crearOyente({ camara: () => cam, escucha: () => escucha });
  o.actualizar();
  assert.deepEqual(vistas, [7], "quien pide la cabeza la recibe en cada fotograma, con la misma pose que el oyente");
  quitar(); o.actualizar(true);
  assert.deepEqual(vistas, [7], "y deja de recibirla al soltarla");
});

test("V6 · la baliza suena como sonido accesible y no trabaja con la pestaña oculta", () => {
  const llamadas: { id: string; donde: unknown }[] = [];
  let oculto = true, t = 1000;
  const view = { beacon: (_x: number, _z: number, _t: string, _ms: number) => {}, oyente: () => ({ pose: () => ({ x: 0, y: 1.6, z: 0 }) }) };
  const b = montarBalizaSonora(view, (id) => id === "sonido.baliza", { sonar: (id, donde) => { llamadas.push({ id, donde }); return true; }, ahora: () => t, oculto: () => oculto });
  view.beacon(20, 0, "ir", 60000);
  assert.equal(llamadas.length, 0, "oculta: no suena");
  assert.equal(b.estado().sonadas, 0);
  oculto = false; t += 3000;
  b.pulso();
  assert.equal(llamadas.length, 1, "visible: suena");
  b.quitar();
});
