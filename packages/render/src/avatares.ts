// avatares (J1): you and the nearest players drawn as VRM humanoids; everybody else stays a capsule.
// Decisions live in avatares-politica.ts (pure, tested); the heavy part (three-vrm, the glTF loader) is a dynamic
// import (avatares-vrm.ts) that starts after the first frame, so the start bundle does not grow.
// The capsules stay as anchors: labels, bounces, the camera and the jump read them; a capsule that has a VRM is only
// hidden from every camera (layers), never `.visible = false`, so those keep working.
import * as THREE from "three/webgpu";
import { acercarPeso, pesoManoMeta } from "./mano-pose.ts";
import { BRAZOS_PEGADOS_RAD, INCLINAR_TAU_S, inclinarMeta, ladearMeta, CABEZA_QUIETA, CABEZA_TAU_S, MARCHA_RITMO, acercarA, esMarcha, levantarSuela, SUELA_BAJA, SUELA_BAJA_MARCHA, PIE_ALCANCE_M, PIE_BAJA, PIE_BAJA_PIE, PIE_MAX_M, PIE_SUBE, caidaDelCuerpo, seguirCaida, reboteDe, ATERRIZAJE_S, ATERRIZAJE_SIN_CARRERA_MS, FUNDIDO_PARADA_S, FUNDIDO_SALTO_S, FUNDIDO_S, PARADA_S, nuevoVuelo, ritmoVoltereta, seguirVuelo, cadenciaAnimacion, clipPara, cupoVRM, distanciaVRM, elegirAvatar, elegirCercanos, empezarMovimiento, estadoPor, girarHacia, metaApoyo, movimientoOcupa, nuevaMarcha, pasoDeMovimiento, seguir, suavizarApoyo } from "./avatares-politica.ts";
import { frenarCambios, limitesMultitud, olvidar } from "./multitud-politica.ts";
import { FASE_TALON, clipsDeMezcla, mezclaMarcha, ritmoDe, tiempoDeClip, type Marchas, type Mezcla } from "./marcha-mezcla.ts";
/** Time constant (s) of turning towards a fixed heading: a person (or an AI) turns to you in about half a second, never snaps. */
export const GIRO_FIJO_S = 0.15;
const ARRANQUE_MS = 300; // after leaving the idle: the clip is chosen by the speed the body has now, the head start fading out over this long
const arranqueRestante = (hasta: number, ahora: number): number => Math.min(1, Math.max(0, (hasta - ahora) / ARRANQUE_MS));
const GIRO_LISTO = 0.01; // radians: close enough, stop asking for frames
import type { Clip, EnCurso, Estado, Marcha, Movimiento, Vuelo } from "./avatares-politica.ts";
import type { Ajuste, Copia, Plantilla } from "./avatares-vrm.ts";
import type { VRMAnimation } from "@pixiv/three-vrm-animation";
import { colocarCuerpo, seguirRumbo } from "./cuerpo-vr.ts";
import type { PoseCabeza } from "./cuerpo-vr.ts";

/** What the page gives: the house avatars (VRM) and animations (VRMA), by URL. */
export type CatalogoAvatares = {
  /** `id` = the house catalogue's id (its portraits: apps/plaza/tu-logica.ts); an upload has none. */
  modelos: { nombre: string; url: string; id?: string }[];
  /** By name: the speed-driven clips (Clip) and the moves' clips (J7b), each fetched only when first played. */
  animaciones: Partial<Record<string, { url: string; pasoPorCadera: number; duracion?: number }>>; // duracion: clip length (s), N1b
};
export type EstadoAvatar = { id: number | "yo"; modelo: string; estado: Estado; clip: string | null; movimiento: string | null; dibujado: boolean; cerca: boolean; velocidad: number; ritmo: number; cadera: number };

const ALTURA_CAPSULA = 0.85; // capsule centre over the ground (index.ts): the VRM stands at capsule.y − this
const REPASO_MS = 500;       // who wears a VRM is decided twice a second
const POZA = 8;              // spare copies kept per file for players who come and go
const CLIPS_MARCHA: readonly Marchas[] = ["andar", "brioso", "trotar", "correr"];
const PRIMERO: Clip[] = ["quieto", "andar", "brioso", "trotar"]; // asked for with the first avatar; the rest when first needed

type Vrm = typeof import("./avatares-vrm.ts");
type Avatar = {
  clave: number | "yo"; modelo: number; marcha: Marcha; estado: Estado; copia?: Copia;
  clip?: string; tramo?: string; accion?: THREE.AnimationAction; saliente?: THREE.AnimationAction; fundidoHasta: number;
  ancla?: THREE.Object3D; mascara?: number; cerca: boolean;
  cadencia: 0 | 1 | 2; pendienteDt: number; // J14: how often its animation steps (1 = every frame, 2 = every other, 0 = frozen) and the time not yet given to the mixer
  rumboFijo?: number; // pesca v2: while fishing the body faces the water (only while standing still); also a seat's heading and an AI facing the person it is with
  girando?: boolean;  // turning towards rumboFijo (eased, GIRO_FIJO_S): keep drawing until it gets there
  recortado?: boolean; escala?: number; rumboVR?: number; // t_8217ffea (N2): VR body — head and arms collapsed, scaled to your height, facing where the head looks
  vuelo: Vuelo; aterrizaHasta?: number; antes?: Estado; quietoHasta?: number; // the air: the flight's own tracker (second jump) and when the landing squat ends (ms)
  ajuste?: Ajuste; // the gait polish between frames (bounce, arms, head, soles; avatares-vrm.ts `ajustarMarcha`)
  apoyo?: number; // t_3f0e5846: metres the body is moved so its feet stand on the floor during a calm posture (sitting, crouching); eases back to 0
  marcha2?: { acc: Partial<Record<Marchas, THREE.AnimationAction>>; fase: number; mezcla: Mezcla }; // the gait as a blend: walk, jog and sprint played together on one shared phase (marcha-mezcla.ts)
  extras?: THREE.AnimationAction[]; // the blend's other clips fading out after the body left the gait; stopped when the fade is over
  ritmoVisto?: number; // playback rate of the dominant clip of the blend, for stats()
};

export function createAvatares(o: { world: THREE.Object3D; mobile: boolean; xr: () => boolean; catalogo?: CatalogoAvatares; yo?: () => number; /** your own stick/keys are held now (asked every frame): a pause is then a turn round, not a stop */ mando?: () => boolean; compilar?: (raiz: THREE.Object3D) => Promise<unknown>; suelo?: (x: number, z: number, y: number) => number;
  /** the walkable mesh exactly under a point (no footprint), NaN/-Infinity = none: where the centre of a body and each sole really stand (stairs). */
  punto?: (x: number, z: number, y: number) => number;
  /** avatares/suelo-relieve: metres to add to the feet so a standing avatar is drawn on the drawn terrain (it walks on the coarser collision mesh); 0 elsewhere. */
  asentar?: (x: number, z: number, y: number) => number;
  /** H10: which house avatar (index into `catalogo.modelos`, possibly grown with uploads by the caller) this player
   * wears right now, or undefined to keep the old per-entity default (`elegirAvatar`). Asked every sync(). */
  eleccion?: (clave: number | "yo") => number | undefined,
  /** Y25: «reduce motion» is on (asked every frame): no flip in the second jump, no squat on landing. */
  reducido?: () => boolean;
  /** A4: the far crowd is drawn baked (multitud.ts). Asked at every repaso: when on, the number of full avatars and how far they reach come from
   * `limitesMultitud` (never above the J1/J14 caps) and a person changes between full and baked at most once per `PERMANENCIA_MS`. Off: as before. */
  multitud?: () => boolean }) {
  const cat = o.catalogo;
  const n = cat?.modelos.length ?? 0;
  let vrm: Promise<{ m: Vrm; carga: ReturnType<Vrm["crearCargador"]> }> | null = null;
  let modulo: Vrm | null = null; // the heavy half, once it has arrived
  const herramientas = () => (vrm ??= import("./avatares-vrm.ts").then((m) => { modulo = m; return { m, carga: m.crearCargador() }; }));
  const plantillas = new Map<number, Plantilla>(), pedidas = new Set<number>(), fallidas = new Set<number>();
  const anims = new Map<string, VRMAnimation>(), animPedidas = new Set<string>();
  const movs = new Map<number | "yo", EnCurso>(); // J7b: who is making a move (only avatars that wear a VRM)
  const poza = new Map<number, Copia[]>();
  const avatares = new Map<number | "yo", Avatar>();
  const altos = new WeakMap<THREE.Object3D, { cima: number }>(); // N18: top of each VRM copy's head over its head bone
  let ultimoVR = 0;
  let cargando = 0, errores = 0, cuadros = 0, ultimoRepaso = -Infinity, antes = -1, ocupado = false;
  let conVrm = new Set<number>();
  const ultimoCambio = new Map<number, number>(); // A4: when each person last changed between full and baked
  let cuerpoPropio = true; // t_8217ffea (N2): in VR your own body is drawn (the setting controles.cuerpoVR)
  const nivelesVoz = new Map<number, number>(); // U13: who you hear right now, 0..1 (apps/plaza/voz.ts pushes this)
  const natural: Partial<Record<Clip, number>> = {};
  const duracion: Record<string, number> = {}; // N1b: loop lengths (s), for the step rate; J7b: how long each move's clip lasts
  for (const [c, a] of Object.entries(cat?.animaciones ?? {})) { natural[c as Clip] = a!.pasoPorCadera; duracion[c] = a!.duracion ?? 0; }
  const durDe = (c: string) => duracion[c];

  const fallo = (que: string, e: unknown) => { errores++; console.warn(`[avatares] ${que}: ${(e as Error)?.message ?? e}`); };
  function pedirModelo(i: number): void {
    if (pedidas.has(i) || !cat) return;
    pedidas.add(i); cargando++;
    for (const c of PRIMERO) pedirAnim(c);
    herramientas().then(async ({ m, carga }) => {
      const p = await carga.modelo(cat.modelos[i].url);
      // compile its shaders before the first draw (a first draw that compiles stalls the page and the 20 Hz input
      // ticks behind it are lost); compiled away from the camera, so nothing culls it; the copy waits in the pool
      const primera = m.copiar(p);
      primera.raiz.traverse((x) => { x.frustumCulled = false; });
      await o.compilar?.(primera.raiz).catch(() => {});
      primera.raiz.traverse((x) => { x.frustumCulled = true; });
      poza.set(i, [...(poza.get(i) ?? []), primera]);
      plantillas.set(i, p);
    })
      .catch((e) => { fallidas.add(i); fallo(`no se pudo cargar ${cat.modelos[i].url}`, e); })
      .finally(() => { cargando--; });
  }
  function pedirAnim(c: string): void {
    const a = cat?.animaciones[c];
    if (!a || animPedidas.has(c)) return;
    animPedidas.add(c); cargando++;
    herramientas().then(({ carga }) => carga.animacion(a.url))
      .then((x) => { anims.set(c, x); })
      .catch((e) => fallo(`no se pudo cargar la animación ${c}`, e))
      .finally(() => { cargando--; });
  }

  function vestir(a: Avatar, m: Vrm, p: Plantilla): void {
    a.copia = poza.get(a.modelo)?.pop() ?? m.copiar(p);
    o.world.add(a.copia.raiz);
  }
  function desvestir(a: Avatar): void {
    if (a.ancla && a.mascara !== undefined) a.ancla.layers.mask = a.mascara; // the capsule comes back
    a.mascara = undefined;
    const c = a.copia;
    if (!c) return;
    c.mixer.stopAllAction();
    c.raiz.removeFromParent();
    const libres = poza.get(a.modelo) ?? [];
    if (libres.length < POZA) { libres.push(c); poza.set(a.modelo, libres); }
    else void herramientas().then(({ m }) => m.soltar(c));
    a.copia = undefined; a.accion = undefined; a.saliente = undefined; a.clip = undefined; a.tramo = undefined; a.apoyo = undefined; a.ajuste = undefined; a.marcha2 = undefined; a.extras = undefined;
    movs.delete(a.clave);
  }

  function poner(a: Avatar, clip: string, ahora: number, m: Vrm, bucle = true): void {
    const c = a.copia!;
    const nueva = c.mixer.clipAction(m.clipDe(c.plantilla, clip, anims.get(clip)!));
    if (a.saliente && a.saliente !== nueva) a.saliente.stop(); // a third clip mid-fade: the oldest goes
    a.saliente = undefined;
    for (const x of a.extras ?? []) if (x !== nueva) x.stop();
    a.extras = undefined;
    nueva.setLoop(bucle ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    nueva.clampWhenFinished = !bucle; // J7b: a move played once keeps its last pose until the next clip fades in
    nueva.reset(); nueva.setEffectiveWeight(1); nueva.setEffectiveTimeScale(1); nueva.play();
    const f = clip === "saltar" ? FUNDIDO_SALTO_S : clip === "quieto" && a.clip !== undefined && a.clip !== "quieto" ? FUNDIDO_PARADA_S : FUNDIDO_S;
    if (a.marcha2) { // leaving the blended gait: every clip of the mix fades out with the one that fades in
      const otras = Object.values(a.marcha2.acc).filter((x) => x !== a.accion && x !== nueva);
      for (const x of otras) x.fadeOut(f);
      a.extras = otras; a.fundidoHasta = ahora + f * 1000; a.marcha2 = undefined;
    }
    if (a.accion && a.accion !== nueva) { // a body that stopped must not keep walking: into the idle the fade is short (FUNDIDO_PARADA_S)
      nueva.crossFadeFrom(a.accion, f, false); a.saliente = a.accion; a.fundidoHasta = ahora + f * 1000;
    }
    a.accion = nueva; a.clip = clip;
  }

  function actualizar(a: Avatar, ancla: THREE.Object3D, oculto: boolean, desde: { x: number; z: number } | null, ahora: number, dt: number, m: Vrm | null): void {
    const pos = ancla.position;
    const agarrado = a.clave === "yo" && !!o.mando?.();
    seguir(a.marcha, pos.x, pos.z, dt, a.clave === "yo" ? (agarrado ? PARADA_S.yoMandando : PARADA_S.yo) : PARADA_S.otros, agarrado);
    let altura = pos.y - ALTURA_CAPSULA;
    // the speed the clip is chosen for: while it starts (the first ARRANQUE_MS after the idle), the speed the body has NOW (not the smoothed one
    // still climbing from 0: no walk clip for the first frames of a run); otherwise the smoothed one (no flicker between walk and jog)
    if (a.clip === "quieto" || a.clip === undefined) a.quietoHasta = ahora + ARRANQUE_MS;
    const v = a.marcha.velocidad + Math.max(0, a.marcha.objetivo - a.marcha.velocidad) * arranqueRestante(a.quietoHasta ?? 0, ahora); // the head start fades out, it does not switch off (that was a flicker at the end of the start)
    a.estado = estadoPor(v, altura - (o.suelo?.(pos.x, pos.z, altura) ?? 0)); // over the ground under you
    if (a.estado !== "saltar" && a.marcha.objetivo === 0) a.estado = "quieto";
    // the air: a second jump is recognised from how the body rises; a landing without a run on squats a moment (neither with «reduce motion»)
    const doble = seguirVuelo(a.vuelo, pos.y, dt, a.estado === "saltar");
    const sinMovimiento = o.reducido?.() === true;
    if (a.estado === "saltar") { if (a.clave === "yo" || a.cerca) for (const c of ["saltar", "rodar", "agachado"]) pedirAnim(c); }
    else if (a.antes === "saltar" && !sinMovimiento && a.marcha.velocidad < ATERRIZAJE_SIN_CARRERA_MS) a.aterrizaHasta = ahora + ATERRIZAJE_S * 1000;
    a.antes = a.estado;
    if (doble && !sinMovimiento && cat?.animaciones.rodar) a.vuelo.volteretaDesde = ahora; // the body stopped (the speed is still dying out): the idle now, not the walk slowing down on the spot
    if (o.asentar && a.estado !== "saltar") altura += o.asentar(pos.x, pos.z, altura); // on relieve: drawn on the drawn ground, not buried in the collision mesh
    a.cadencia = a.clave === "yo" || !desde ? 1 : cadenciaAnimacion(Math.hypot(pos.x - desde.x, pos.z - desde.z));
    a.cerca = a.cadencia > 0;
    if (fallidas.has(a.modelo)) return;
    const p = plantillas.get(a.modelo);
    if (!p) { pedirModelo(a.modelo); return; }
    if (!m) return;
    const hay = (c: Clip) => anims.has(c);
    let quiere = clipPara(a.estado, v, p.cadera, natural, (c) => !!cat?.animaciones[c], duracion);
    let unaVez = false; // the flip plays once and holds its last pose
    const rodar = a.estado === "saltar" && a.vuelo.volteretaDesde !== null && hay("rodar" as Clip) && ahora - a.vuelo.volteretaDesde < (duracion.rodar ?? 0) / ritmoVoltereta(duracion.rodar ?? 0) * 1000;
    if (rodar) { quiere = { clip: "rodar" as Clip, ritmo: ritmoVoltereta(duracion.rodar ?? 0) }; unaVez = true; }
    else if (a.aterrizaHasta !== undefined && ahora < a.aterrizaHasta && a.estado === "quieto" && hay("agachado" as Clip)) quiere = { clip: "agachado" as Clip, ritmo: 1 };
    if (quiere && !hay(quiere.clip)) pedirAnim(quiere.clip);
    if (!a.copia) {
      // dressed only when a first clip is there: never a frame of T-pose
      const primero = clipPara(a.estado, v, p.cadera, natural, hay, duracion);
      if (!primero) return;
      vestir(a, m, p);
      poner(a, primero.clip, ahora, m);
    }
    const c = a.copia!;
    if (a.ancla !== ancla) { if (a.ancla && a.mascara !== undefined) a.ancla.layers.mask = a.mascara; a.ancla = ancla; a.mascara = undefined; }
    if (a.mascara === undefined) { a.mascara = ancla.layers.mask; ancla.layers.mask = 0; }
    c.raiz.position.set(pos.x, altura, pos.z);
    // a fixed heading (seat, fishing, an AI facing you) is turned to, eased, and it is where the next walk starts from (no jump back)
    if (a.rumboFijo !== undefined && a.estado === "quieto") {
      a.marcha.rumbo = girarHacia(a.marcha.rumbo, a.rumboFijo, dt, GIRO_FIJO_S);
      const d = a.rumboFijo - a.marcha.rumbo;
      a.girando = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > GIRO_LISTO;
    } else a.girando = false;
    c.raiz.rotation.y = a.marcha.rumbo;
    c.raiz.visible = !oculto;
    // t_8217ffea (N2): in VR your body stands under your head (colocarVR, every frame): the head and the arms are collapsed, and back on the flat page nothing stays changed
    if (a.clave === "yo") {
      const cuerpo = o.xr() && cuerpoPropio;
      if (cuerpo !== !!a.recortado) { m.recortarCuerpo(c, cuerpo); a.recortado = cuerpo; }
      if (!cuerpo && a.escala !== undefined) { c.raiz.scale.setScalar(1); a.escala = undefined; a.rumboVR = undefined; }
    }
    // J7b: a move, while there is one, plays over the speed-driven clip; walking or jumping ends it (pasoDeMovimiento)
    const mov = movs.get(a.clave);
    let paso = mov ? pasoDeMovimiento(mov, ahora, a.estado, durDe, hay) : null;
    if (mov) for (const c of mov.mov.clips) if (!hay(c)) pedirAnim(c); // fetched only now that someone plays it
    if (paso?.fin) { movs.delete(a.clave); paso = null; }
    if (mov && paso && !paso.esperar) {
      const tramo = `${mov.serie}:${paso.tramo}`;
      if (a.tramo !== tramo) { poner(a, paso.clip, ahora, m, paso.bucle); a.tramo = tramo; }
    } else {
      a.tramo = undefined;
      // the gait is a blend of the walk, jog and sprint loops on one shared phase (marcha-mezcla.ts); every other clip is one at a time, crossfaded
      const mezcla = (a.estado === "andar" || a.estado === "correr") && !unaVez ? mezclaMarcha(v, p.cadera, natural, duracion, esMarcha(a.clip) ? (a.clip as Marchas) : undefined) : null;
      const pide = mezcla ? clipsDeMezcla(mezcla) : [];
      for (const k of pide) if (!hay(k)) pedirAnim(k);
      if (mezcla && pide.every(hay)) {
        const dom = mezcla.dominante;
        if (!a.marcha2) { // entering the gait: the dominant clip fades in from whatever played; the others join once the fade is over
          let fase = 0;
          if (a.accion && esMarcha(a.clip) && a.clip === dom) fase = ((a.accion.time / (a.accion.getClip().duration || 1) - FASE_TALON[dom]) % 1 + 1) % 1; // keeps the step it was in
          if (a.clip !== dom || !a.accion) poner(a, dom, ahora, m);
          a.accion!.setEffectiveTimeScale(0);
          a.marcha2 = { acc: { [dom]: a.accion! }, fase, mezcla };
        }
        const g = a.marcha2;
        g.mezcla = mezcla; a.clip = dom; a.ritmoVisto = Math.round(ritmoDe(mezcla, duracion) * 100) / 100;
        if (ahora >= a.fundidoHasta) for (const k of pide) if (!g.acc[k]) {
          const x = c.mixer.clipAction(m.clipDe(c.plantilla, k, anims.get(k)!));
          x.setLoop(THREE.LoopRepeat, Infinity); x.reset(); x.setEffectiveTimeScale(0); x.setEffectiveWeight(0); x.play(); g.acc[k] = x;
        }
      } else {
        // keep the old clip until the new one has loaded, then fade (SABER §3.4)
        if (quiere && quiere.clip !== a.clip && hay(quiere.clip)) poner(a, quiere.clip, ahora, m, !unaVez);
        if (a.accion && quiere && quiere.clip === a.clip && !a.marcha2) a.accion.setEffectiveTimeScale(quiere.ritmo);
      }
    }
    if (ahora > a.fundidoHasta) {
      if (a.saliente) { a.saliente.stop(); a.saliente = undefined; }
      if (a.extras) { for (const x of a.extras) x.stop(); a.extras = undefined; }
    }
    // far ones stand still (cold phones); middle ones step every other frame (J14), the parity set by the id so they do not all fall on the same frame
    if (a.cerca && !oculto) {
      a.pendienteDt += dt;
      if (a.cadencia === 1 || ((cuadros + (typeof a.clave === "number" ? a.clave : 0)) & 1) === 0) {
        const dtp = a.pendienteDt, aj = a.ajuste ??= m.nuevoAjuste();
        const g = a.marcha2;
        if (g) { // the blend: one shared phase, each clip put at its own time on it, weights by speed (the entry fade owns the weights until it is over)
          g.fase = (g.fase + g.mezcla.ciclos * dtp) % 1;
          for (const k of CLIPS_MARCHA) { const x = g.acc[k]; if (!x) continue; x.time = tiempoDeClip(k, g.fase, x.getClip().duration); if (ahora >= a.fundidoHasta) x.setEffectiveWeight(g.mezcla.pesos[k]); }
        }
        const reducido = o.reducido?.() === true;
        // V7: with «reduce motion» a body standing idle holds its first pose (the idle clip is breathing; walking, jumping, waving and dancing still play)
        if (!(reducido && a.clip === "quieto" && !a.extras && !a.saliente && ahora >= a.fundidoHasta)) c.mixer.update(dtp);
        // the gait polish (bounce, arms, head): fades in with a gait clip and out with any other, so a wave or a dance is left as authored
        aj.marcha = acercarA(aj.marcha, esMarcha(a.clip) ? 1 : 0, dtp, MARCHA_RITMO);
        let caderaMin = a.clip ? p.caderaMin.get(a.clip) : undefined, rebote = reboteDe(a.clip, v, reducido);
        if (g) { // each clip of the blend squeezes its own bounce towards its own lowest hips, by its weight
          let cm = 0, rb = 0, w = 0;
          for (const k of CLIPS_MARCHA) { const mn = p.caderaMin.get(k), pk = g.mezcla.pesos[k]; if (mn !== undefined && pk > 0) { cm += mn * pk; rb += reboteDe(k, v, reducido) * pk; w += pk; } }
          if (w > 0) { caderaMin = cm / w; rebote = rb / w; }
        }
        // the lean into a start, a stop and a turn: from the change of the (already smoothed) speed and heading, itself smoothed; nothing while a move or the air has the body
        const libre = a.estado !== "saltar" && !(mov && paso && !paso.esperar) && !a.apoyo && a.marcha.listo && aj.listo;
        if (dtp > 0) {
          const d = a.marcha.rumbo - aj.rumboAntes, giro = Math.atan2(Math.sin(d), Math.cos(d)) / dtp;
          const k = 1 - Math.exp(-dtp / INCLINAR_TAU_S);
          aj.inclinar += ((libre ? inclinarMeta((v - aj.vAntes) / dtp, reducido) : 0) - aj.inclinar) * k;
          aj.ladear += ((libre ? ladearMeta(giro, v, reducido) : 0) - aj.ladear) * k;
        }
        aj.vAntes = v; aj.rumboAntes = a.marcha.rumbo;
        m.ajustarMarcha(c, aj, { caderaMin, rebote: 1 + (rebote - 1) * aj.marcha, brazos: BRAZOS_PEGADOS_RAD * aj.marcha, quieta: CABEZA_QUIETA * aj.marcha, alfa: 1 - Math.exp(-dtp / CABEZA_TAU_S), inclinar: aj.inclinar, ladear: aj.ladear });
        aj.manos = acercarPeso(aj.manos, pesoManoMeta(a.clip), dtp); // the fingers: the relaxed hand in the loops of the body, the clip's own in a gesture
        m.manosRelajadas(c, aj.manos);
        c.humanoid.update(); a.pendienteDt = 0;
        // the soles are kept out of the ground while standing or walking (a posture that plants its own feet, below, and the air are left alone)
        const aSuelo = a.estado !== "saltar" && !(mov && paso && !paso.esperar) && !a.apoyo;
        const suela = aSuelo ? m.suelaMasBaja(c) : null;
        aj.suela = levantarSuela(aj.suela, suela === null ? 0 : suela, dtp, aj.marcha > 0.5 ? SUELA_BAJA_MARCHA : SUELA_BAJA);
        // the slope under each foot (not the flat floor at the root): the ankle that would be under the surface comes up, the hips stay
        // a stair: the simulation lifts the body when its footprint touches the step, so it is drawn down to where its centre stands (the feet then reach up onto the tread)
        aj.caida = seguirCaida(aj.caida, aSuelo && o.punto ? caidaDelCuerpo(altura, o.punto(pos.x, pos.z, altura)) : 0, dtp);
        if (aSuelo && o.suelo) {
          const sueloF = o.suelo, asentarF = o.asentar, puntoF = o.punto;
          const consulta = altura + PIE_ALCANCE_M; // the ray starts above the foot that reaches up a slope
          if (m.ajustarPies(c, aj, { raizY: altura + aj.suela - aj.caida, dt: dtp, max: PIE_MAX_M, sube: PIE_SUBE, baja: PIE_BAJA, bajaPie: PIE_BAJA_PIE, superficie: (x, z) => { const p = puntoF?.(x, z, consulta); return (p !== undefined && Number.isFinite(p) ? p : sueloF(x, z, consulta)) + (asentarF ? asentarF(x, z, consulta) : 0); } })) c.humanoid.update();
        } else aj.cuerpo = 0;
      }
    } else a.pendienteDt = 0;
    // t_3f0e5846: a sitting or crouching body keeps its feet on the floor whatever its leg proportions (two ankle positions, only while the posture plays)
    const planta = !!(mov && paso && !paso.esperar && mov.mov.apoya);
    if ((planta || a.apoyo) && a.cerca && !oculto) {
      const pie = planta ? m.pieMasBajo(c.humanoid, c.raiz) : null;
      a.apoyo = suavizarApoyo(a.apoyo ?? 0, pie === null ? 0 : metaApoyo(pie, p.pie), dt);
      if (!a.apoyo && !planta) a.apoyo = undefined;
    }
    c.raiz.position.y = altura + (a.apoyo ?? 0) + (a.ajuste?.suela ?? 0) + (a.ajuste?.cuerpo ?? 0) - (a.ajuste?.caida ?? 0); // the sole lift: how far the lowest sole point would be under the ground; the body lift: what the legs cannot bring up on a slope; the body drop: a stair's step not yet under the centre
    // U13: your mouth shape is never driven here (you never hear yourself, voz.ts); others' comes from who you hear
    if (c.boca.length && typeof a.clave === "number") {
      const nivel = nivelesVoz.get(a.clave) ?? 0;
      if (nivel > 0) { m.activarBoca(c); m.ponerNivelBoca(c, nivel); }
      else m.desactivarBoca(c); // cheap no-op once it is already off (the common case)
    }
  }

  return {
    /** After the capsules are placed: who wears a VRM, where, facing where, with which clip. */
    sync(yo: THREE.Object3D | null, otros: Map<number, THREE.Object3D>, primeraPersona: boolean, ahora: number): void {
      if (!n) return;
      const dt = antes < 0 ? 0 : Math.min(0.25, (ahora - antes) / 1000);
      antes = ahora;
      if (++cuadros < 2) return; // after the first frame: the plaza shows before any avatar is asked for
      const desde = yo ? { x: yo.position.x, z: yo.position.z } : null;
      if (ahora - ultimoRepaso >= REPASO_MS) {
        ultimoRepaso = ahora;
        const lista = [...otros].map(([id, m]) => ({ id, x: m.position.x, z: m.position.z }));
        const clase = { mobile: o.mobile, xr: o.xr() };
        if (o.multitud?.()) { // A4: fewer full avatars, nearer, and nobody pops more than once per second
          const l = limitesMultitud(clase), cupo = Math.min(cupoVRM(clase), l.completos);
          const quiere = elegirCercanos(desde, lista, cupo, conVrm, undefined, Math.min(distanciaVRM(clase), l.desdeM));
          const presentes = new Set<number>(); for (const q of lista) presentes.add(q.id);
          olvidar(ultimoCambio, presentes);
          for (const id of conVrm) if (!presentes.has(id)) conVrm.delete(id); // gone: its place is free at once
          conVrm = frenarCambios(conVrm, quiere, ultimoCambio, ahora, cupo - (desde ? 1 : 0));
        } else conVrm = elegirCercanos(desde, lista, cupoVRM(clase), conVrm, undefined, distanciaVRM(clase));
      }
      const quien = new Set<number | "yo">();
      if (yo) {
        quien.add("yo");
        const modelo = o.eleccion?.("yo") ?? elegirAvatar(Math.max(0, o.yo?.() ?? 0), n);
        let a = avatares.get("yo");
        if (a && a.modelo !== modelo) { desvestir(a); avatares.delete("yo"); a = undefined; }
        if (!a) { a = { clave: "yo", modelo, marcha: nuevaMarcha(), vuelo: nuevoVuelo(), estado: "quieto", fundidoHasta: 0, cerca: true, cadencia: 1, pendienteDt: 0 }; avatares.set("yo", a); }
        actualizar(a, yo, o.xr() ? !cuerpoPropio : primeraPersona, desde, ahora, dt, modulo);
      }
      for (const id of conVrm) {
        const ancla = otros.get(id);
        if (!ancla) continue;
        quien.add(id);
        const modelo = o.eleccion?.(id) ?? elegirAvatar(id, n);
        let a = avatares.get(id);
        if (a && a.modelo !== modelo) { desvestir(a); avatares.delete(id); a = undefined; } // H10: someone else just changed avatar
        if (!a) { a = { clave: id, modelo, marcha: nuevaMarcha(), vuelo: nuevoVuelo(), estado: "quieto", fundidoHasta: 0, cerca: true, cadencia: 1, pendienteDt: 0 }; avatares.set(id, a); }
        actualizar(a, ancla, false, desde, ahora, dt, modulo);
      }
      for (const [k, a] of avatares) if (!quien.has(k)) { desvestir(a); avatares.delete(k); if (typeof k === "number") nivelesVoz.delete(k); }
      ocupado = cargando > 0 || [...avatares.values()].some((a) => a.copia && a.cerca && (a.estado !== "quieto" || a.girando || ahora < a.fundidoHasta || ahora < (a.aterrizaHasta ?? 0) || (movs.has(a.clave) && movimientoOcupa(movs.get(a.clave)!, ahora, durDe))));
    },
    /** t_3f0e5846: ask for these clips ahead (the move the wheel is pointing at), so the first time a move is made it does not wait for its files.
     * Nothing is fetched at world entry (the page weight): only what the person is about to choose. Asking twice costs nothing. */
    precargar(clips: readonly string[]): void { for (const c of clips) pedirAnim(c); },
    /** J7b: play a move on this avatar (`null` stops it). False when it wears no VRM now (the caller shows a label). */
    movimiento(clave: number | "yo", mov: Movimiento | null): boolean {
      const a = avatares.get(clave);
      if (!mov) { movs.delete(clave); return !!a?.copia; }
      if (!a?.copia || !mov.clips.every((c) => cat?.animaciones[c])) return false;
      for (const c of mov.clips) pedirAnim(c);
      movs.set(clave, empezarMovimiento(mov, performance.now()));
      ocupado = true; // draw the next frames even if the scene stood still
      return true;
    },
    /** U13: who you hear right now, 0..1 (apps/plaza/voz.ts, the decoded/receiving side's volume) — `0` or
     * omitted stops driving that avatar's mouth (it closes on its own next frame, same as not being heard). */
    nivelVoz(id: number, nivel: number): void { if (nivel > 0) nivelesVoz.set(id, nivel); else nivelesVoz.delete(id); },
    /** Loading, fading, or someone near moving: keep drawing. A near avatar standing idle does not (it breathes at the idle frame rate). */
    busy(): boolean { return ocupado; },
    /** t_8217ffea (N2): in VR, stand your own VRM under your head (call every XR frame, after the headset moved): `pose` is the XR camera, or null for none.
     * Only x/z, the turn and the scale change (the feet stay where the sim puts them); other players still see you where the sim says. */
    colocarVR(pose: PoseCabeza | null, ahora: number): void {
      const a = avatares.get("yo");
      if (!a?.copia?.raiz.parent || !a.recortado || !pose) return;
      const c = a.copia, p = plantillas.get(a.modelo);
      const col = p && colocarCuerpo(pose, c.raiz.position.y, p.cabeza);
      if (!col) return;
      const dt = a.rumboVR === undefined ? 0 : Math.min(0.1, (ahora - (ultimoVR || ahora)) / 1000);
      ultimoVR = ahora;
      a.rumboVR = a.rumboVR === undefined ? col.rumbo : seguirRumbo(a.rumboVR, col.rumbo, dt);
      c.raiz.position.x = col.x; c.raiz.position.z = col.z; c.raiz.rotation.y = a.rumboVR; c.raiz.scale.setScalar(col.escala); a.escala = col.escala;
    },
    /** t_8217ffea (N2): draw your own body in VR (default yes); off = the avatar stays hidden in the headset, as before. */
    cuerpoPropio(on: boolean): void { cuerpoPropio = on; },
    /** t_8217ffea (N1): the colour of this player's avatar's hands (0xRRGGBB, from its texture), or null while it is not loaded or cannot be read. */
    colorPiel(clave: number | "yo"): number | null {
      const a = avatares.get(clave), p = a && plantillas.get(a.modelo);
      return p && modulo ? modulo.colorMano(p) : null;
    },
    /** C: avatar files (a VRM, its first clips) asked for so far and how many are still on the way — the loading screen counts them. */
    cargas(): { pedidas: number; pendientes: number } { return { pedidas: pedidas.size + animPedidas.size, pendientes: cargando }; },
    /** pesca v2: a hand's place in the world (the VRM's raw bone), or null while that player wears a capsule. */
    mano(clave: number | "yo", lado: "derecha" | "izquierda", out: THREE.Vector3): THREE.Vector3 | null {
      const c = avatares.get(clave)?.copia;
      if (!c || !c.raiz.parent) return null;
      const hueso = c.humanoid.getRawBoneNode(lado === "derecha" ? "rightHand" : "leftHand");
      return hueso ? hueso.getWorldPosition(out) : null;
    },
    /** N18: the head's place in the world (the VRM's raw bone), or null while that player wears a capsule. */
    cabeza(clave: number | "yo", out: THREE.Vector3): THREE.Vector3 | null {
      const c = avatares.get(clave)?.copia;
      if (!c || !c.raiz.parent) return null;
      const hueso = c.humanoid.getRawBoneNode("head");
      if (!hueso) return null;
      // the TOP of the head, not its bone (a big robot head would swallow what sits on it): the bone's x/z, and the
      // model's height measured once (its standing box) over the feet, following the bone when it bobs or bends
      let alto = altos.get(c.raiz);
      if (alto === undefined) {
        const r = new THREE.Vector3(), h = new THREE.Vector3();
        c.raiz.updateMatrixWorld(true); c.raiz.getWorldPosition(r); hueso.getWorldPosition(h);
        const top = new THREE.Box3().setFromObject(c.raiz).max.y;
        alto = { cima: top - h.y }; altos.set(c.raiz, alto);
      }
      hueso.getWorldPosition(out); out.y += alto.cima;
      return out;
    },
    /** N18: where an avatar faces (three's rotation.y), or undefined when it has no entry here. */
    rumbo(clave: number | "yo"): number | undefined { const a = avatares.get(clave); return a ? (a.copia?.raiz.parent ? a.copia.raiz.rotation.y : a.marcha.rumbo) : undefined; },
    /** N12: the VRM copies in the world right now (index.ts hides the ones the fog covers while the frame is drawn). */
    /** N16: the root of someone's VRM (null while they wear a capsule), to hide it for a frame. */
    raiz(clave: number | "yo"): THREE.Object3D | null { return avatares.get(clave)?.copia?.raiz ?? null; },
    *raices(): Iterable<THREE.Object3D> { for (const a of avatares.values()) if (a.copia?.raiz.parent) yield a.copia.raiz; },
    /** pesca v2: make a standing avatar face `rumbo` (three's rotation.y; undefined = walk-driven again). */
    orientar(clave: number | "yo", rumbo: number | undefined): void { const a = avatares.get(clave); if (a) a.rumboFijo = rumbo; },
    /** For checks and the HUD: files, clips, and who wears what. */
    stats(): { cupo: number; modelos: { pedidos: number; cargados: number; fallidos: number }; animaciones: string[]; dibujados: number; errores: number; lista: EstadoAvatar[] } {
      const lista: EstadoAvatar[] = [...avatares.values()].map((a) => ({ id: a.clave, modelo: cat?.modelos[a.modelo]?.nombre ?? "", estado: a.estado, clip: a.clip ?? null, movimiento: movs.get(a.clave)?.mov.id ?? null, dibujado: !!a.copia?.raiz.visible && !!a.copia?.raiz.parent, cerca: a.cerca,
        velocidad: Math.round(a.marcha.velocidad * 100) / 100, ritmo: a.marcha2 ? a.ritmoVisto ?? 0 : Math.round((a.accion?.getEffectiveTimeScale() ?? 0) * 100) / 100, cadera: Math.round((plantillas.get(a.modelo)?.cadera ?? 0) * 1000) / 1000 }));
      return { cupo: cupoVRM({ mobile: o.mobile, xr: o.xr() }), modelos: { pedidos: pedidas.size, cargados: plantillas.size, fallidos: fallidas.size }, animaciones: [...anims.keys()], dibujados: lista.filter((a) => a.dibujado).length, errores, lista };
    },
  };
}
