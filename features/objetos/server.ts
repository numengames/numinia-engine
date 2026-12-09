// objetos — server part (H1). The server decides everything: who may build (api.puede), that the model is in the
// library, the zone's limit, names for things that are not decoration, pinned things stay put. Every change is
// one state entry (no `at`: the whole zone gets it), saved as text (S4), and goes on the undo stack of whoever
// made it (by identity, I1; bots and agents without one by connection).
// U12: holes (huecos). `hueco` makes a picture a frame that waits for a work (and keeps that picture as the card it
// goes back to), `rellenar` puts an uploaded image in it — the server measures its pixels (api.medidas, from the file,
// never from the page) and fits it whole, centred, never distorted — and `vaciar` brings the card back. They work on
// a pinned hole too: it stays where it is, only its picture changes.
import { serverPart, transformarPuntos } from "../../packages/feature/src/index.ts";
import type { Msg } from "../../packages/feature/src/index.ts";
import { objetos, PASO, OBJETOS_MAX, SOLIDOS_TOPE, DESHACER_MAX, ENCARGO_TICKS, ENCARGO_DISTANCIA_M, ENCARGO_TOPE_MAX, TRAZOS, TIPOS, EXTENSIONES, HUECO_MIN_M, HUECO_PX_MAX, ESCALA_MIN, encajar, colisionDe, motivoEnlace } from "./feature.ts";
import type { Tipo, Colision } from "./feature.ts";
import { IDIOMA_OBJETOS, textoObjetos } from "./textos.ts";
import biblioteca from "./biblioteca.json" with { type: "json" };
import { alturaEn } from "../../packages/relieve/src/relieve.ts";
import { alturaBase, SEMILLA_BASE_DEFECTO } from "../../packages/relieve/src/espacio-base.ts";

export type Modelo = { id: string; nombre: string; modelo: string; fichero: string; licencia: string };
type Autor = { autor: string | null; nombre: string | null; cuando: string };
/** M22c: one object's half of a change (what it was before, and who had touched it when it is a delete). */
type Item = { id: string; antes: Msg | null; autor?: Autor };
/** M22: a step on the undo stack. M22c: `items` can hold more than one object — a group action (move several,
 * delete several) tagged with the same `lote` folds into ONE entry, so deshacer/rehacer treats it as one step. */
type Cambio = { items: Item[]; tick: number; mover?: boolean; lote?: string; via?: string };
/** IA4: an inhabitant AI acting on a person's request (intent `encargo`): whose request, until when, and the most it may place for that person today. */
type Encargo = { por: number; hasta: number; tope: number };
/** U12: what a hole shows when it is empty (its card), kept when it became a hole. */
type Cartel = { modelo: string; ext: string; sx: number; sy: number; sz: number; nombre: string; decorado: boolean };
const esHueco = (o: Msg | undefined | null) => Number(o?.huecoAncho) > 0 && Number(o?.huecoAlto) > 0;

/** Round to the wire's step and drop float noise, so what is saved is what every page receives. */
const q = (v: unknown, paso: number) => Number((Math.round(Number(v) / paso) * paso).toFixed(paso < 0.1 ? 2 : 1));
const girado = (g: number) => q(((((g + 180) % 360) + 360) % 360) - 180, PASO.grados);
const TICK_HZ = 20;
type Caja = [number, number, number, number, number, number]; // x0 y0 z0 x1 y1 z1

/** U10: the world box (axis-aligned) of a thing's own box after its scale, turn (YXZ, degrees) and position: what
 * `solido` collides with. Computed here once, so every page and the server's simulation get the same numbers.
 * M6 h8: the rotation itself is `transformarPuntos` (packages/feature), shared with the server wiring that turns a
 * `malla` thing's .glb triangles into world space (R-1: one piece of maths, not two). */
export function cajaEnMundo(o: Msg, c: Caja): Record<"bx0" | "by0" | "bz0" | "bx1" | "by1" | "bz1", number> {
  const esquinas = new Float64Array(24);
  for (let i = 0; i < 8; i++) { esquinas[i * 3] = i & 1 ? c[3] : c[0]; esquinas[i * 3 + 1] = i & 2 ? c[4] : c[1]; esquinas[i * 3 + 2] = i & 4 ? c[5] : c[2]; }
  const p = transformarPuntos(esquinas, o);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i * 3 + k]); max[k] = Math.max(max[k], p[i * 3 + k]); }
  const r = (v: number) => q(Math.max(-2000, Math.min(2000, v)), PASO.pos);
  return { bx0: r(min[0]), by0: r(min[1]), bz0: r(min[2]), bx1: r(max[0]), by1: r(max[1]), bz1: r(max[2]) };
}

/** H5: a thing the world is born with (planted once, see `sembrar`). Same fields `colocar` would give it; `modelo` is a library id. */
export type Sembrado = { modelo: string; nombre: string; x: number; y: number; z: number; ry?: number; escala?: number; forma?: readonly [number, number, number] };

/** B4: the ground the shared states ask for, as the sim reads it (`terrenoDelEstado`, sim/terreno-malla.ts): the espacio base first (B1: it is the
 * ground of everything, the nature is paint over it), else the nature's own relief, else flat 0. `clave` changes exactly when the sim's terrain key does. */
type Suelo = { clave: string; altura: (x: number, z: number) => number };
const entero = (v: unknown, min: number, max: number, def: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : def);
export function sueloDe(base: Msg | undefined, nat: Msg | undefined): Suelo {
  if (base && base.activa !== false) {
    const s = entero(base.semilla, 0, 2147483647, SEMILLA_BASE_DEFECTO);
    return { clave: `b${s}`, altura: (x, z) => alturaBase(s, x, z) };
  }
  if (nat && nat.activa !== false) {
    const s = entero(nat.semilla, 0, 2147483647, 1234), tamano = entero(nat.tamano, 100, 400, 200), plaza = entero(nat.plaza, 4, 40, 12), estanque = nat.estanque !== false;
    return { clave: `n${s}|${tamano}|${plaza}|${estanque ? 1 : 0}`, altura: (x, z) => alturaEn(s, x, z, { tamano, plaza, sinEstanque: !estanque }) };
  }
  return { clave: "plano", altura: () => 0 };
}

/** `modelos` only for tests; the real list is biblioteca.json. `sembrar` (H5, R-1: any world piece may ask for it): things planted ONCE, the first
 * time this world's objects start empty; after that the mark `sembrado` (in the store) says it was done, so a world that already had things of
 * its own, or whose builder deleted the planted one, never gets it back. They are ordinary things (move, delete, undo, rename all work). */
export const crearObjetos = (modelos: Modelo[] = biblioteca.modelos, sembrar: readonly Sembrado[] = [], alRestaurar: readonly Sembrado[] = [], /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma: string = IDIOMA_OBJETOS) => serverPart(objetos, (api) => {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoObjetos(idioma, clave, vars);
  const enBiblioteca = new Map(modelos.map((m) => [m.modelo, m]));
  const pilas = new Map<string, Cambio[]>();
  const rehechos = new Map<string, Cambio[]>(); // M22: what each builder undid, ready to redo; a new change of theirs empties it
  // B4: each thing remembers its height ABOVE the ground (`s:<id>` in the store, never sent to pages), so when the ground changes it keeps that
  // height over the new one instead of its absolute y (floating or buried). A thing saved before this has none: it reads as 0 = sits on the ground.
  const sueloAhora = () => sueloDe(api.estadoDe("espacio-base").get("mundo"), api.estadoDe("naturaleza").get("mundo"));
  /** Save a thing's entry and how high it stands over the ground it is on now. */
  const guardar = (id: string, o: Msg) => {
    api.state.set(id, o);
    api.store.set(`s:${id}`, q(Number(o.y) - sueloAhora().altura(Number(o.x), Number(o.z)), PASO.pos));
  };
  // IA4 (build by talking): while an inhabitant AI holds an `encargo`, everything it does is checked with the PERSON's permission (and its own),
  // signed by the person and put on the person's undo stack (the AI's own identity only goes in `via`, so the AI can undo what it placed
  // for them and nothing else). Fail closed: an encargo that ran out refuses, it never falls back to the AI acting on its own.
  const encargos = new Map<number, Encargo>();
  const escalonDe = new Map<number, number>(); // AI entity → its habitante@1 escalón (roles' event «ia»; an outside agent has none)
  const efectivo = (from: number) => encargos.get(from)?.por ?? from;
  const quien = (from: number) => api.who(efectivo(from))?.id ?? `e${efectivo(from)}`;
  const viaDe = (from: number): string | undefined => (encargos.has(from) ? api.who(from)?.id ?? `e${from}` : undefined);
  const dia = () => new Date().toISOString().slice(0, 10);
  const cupoUsado = (persona: string): number => { const c = api.store.get(`e:${persona}`) as { dia: string; n: number } | undefined; return c && c.dia === dia() ? c.n : 0; };
  const personaValida = (ia: number, por: number): boolean => {
    const w = api.who(por), a = api.position(ia), b = api.position(por);
    return !!w && !w.id.startsWith("ia-") && !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) <= ENCARGO_DISTANCIA_M;
  };
  const rechazar = (from: number, motivo: string) => { api.emit("rechazado", { motivo }, { to: from }); return false; };
  // T1: besides telling the author (`hecho`, to its page), say who did what to the server's own listeners (`hizo`, scope «server»:
  // features/misiones counts a builder's steps with it). `mueve`/`gira`/`escala` say what a `mover` really changed, `oculto` what an `ajustar` left.
  const hecho = (from: number, id: string, accion: string, extra: { mueve?: boolean; gira?: boolean; escala?: boolean; oculto?: boolean } = {}) => {
    api.emit("hecho", { id, accion }, { to: from });
    api.emit("hizo", { quien: from, id, accion, mueve: extra.mueve === true, gira: extra.gira === true, escala: extra.escala === true, oculto: extra.oculto === true }, "server");
  };
  const puede = (from: number) => {
    const e = encargos.get(from);
    if (!e) return api.puede(from, "construir") || rechazar(from, tx("cerrado"));
    if (api.tick() > e.hasta) return rechazar(from, tx("encargo_caducado"));
    if (!personaValida(from, e.por)) { encargos.delete(from); return rechazar(from, tx("persona_ausente")); }
    if (!api.puede(from, "construir")) return rechazar(from, tx("cerrado"));
    return api.puede(e.por, "construir") || rechazar(from, tx("persona_no_puede"));
  };
  /** IA4: a thing added for a person counts against that person's daily cap (checked before, counted after). */
  const cupoLibre = (from: number): boolean => {
    const e = encargos.get(from);
    return !e || cupoUsado(quien(from)) < e.tope || rechazar(from, tx("tope_dia", { max: e.tope }));
  };
  const cupoGastado = (from: number) => { const e = encargos.get(from); if (e) api.store.set(`e:${quien(from)}`, { dia: dia(), n: cupoUsado(quien(from)) + 1 }); };
  const objeto = (from: number, id: unknown) => {
    const o = api.state.get(String(id));
    if (!o) rechazar(from, tx("no_hay_objeto", { id: String(id) }));
    return o;
  };
  const apuntar = (from: number, item: Item, opts: { mover?: boolean; lote?: string } = {}) => {
    rehechos.delete(quien(from)); // M22: a new change ends what could be redone
    const pila = pilas.get(quien(from)) ?? [];
    const ultimo = pila[pila.length - 1], ahora = api.tick();
    // M22c: a group action (move/delete/pin several at once) tags every message with the same `lote`; while the
    // tag is fresh (within a second) they all land on the one entry that started it, so undo takes them back together.
    // Lote4: a thing sent again with the same tag (the primary of a group drag sends every 125 ms) keeps its FIRST
    // `antes`, so one undo takes it back to before the whole drag, not to the previous step of the drag.
    if (opts.lote && ultimo?.lote === opts.lote && ahora - ultimo.tick <= TICK_HZ) {
      if (!ultimo.items.some((it) => it.id === item.id)) ultimo.items.push(item);
      ultimo.tick = ahora; return;
    }
    // a drag sends many moves: within a second they are one change (undo goes back to before the drag)
    if (opts.mover && !opts.lote && ultimo?.mover && !ultimo.lote && ultimo.items.length === 1 && ultimo.items[0].id === item.id && ahora - ultimo.tick <= TICK_HZ) { ultimo.tick = ahora; return; }
    pila.push({ items: [item], tick: ahora, mover: opts.mover, lote: opts.lote, via: viaDe(from) });
    if (pila.length > DESHACER_MAX) pila.shift();
    pilas.set(quien(from), pila);
  };
  const autorDe = (id: string) => api.store.get(`a:${id}`) as Autor | undefined;
  const firmar = (from: number, id: string) => {
    const w = api.who(efectivo(from));
    api.store.set(`a:${id}`, { autor: w?.id ?? null, nombre: w?.nombre ?? null, cuando: new Date().toISOString() } satisfies Autor);
  };
  const nuevoId = () => {
    const n = Number(api.store.get("siguiente") ?? 1);
    api.store.set("siguiente", n + 1);
    return `o${n.toString(36)}`;
  };
  /** U10: a thing after a change of place, with its world box redone when it is solid (its own box is in the store). */
  const conCaja = (id: string, o: Msg): Msg => {
    const c = api.store.get(`c:${id}`) as Caja | undefined;
    return o.solido && c ? { ...o, ...cajaEnMundo(o, c) } : o;
  };
  const caben = (from: number) => api.state.keys().length < OBJETOS_MAX || rechazar(from, tx("zona_llena", { max: OBJETOS_MAX }));
  /** SOL1: a change that leaves more solid things than the simulation honours is NOT refused (the thing lands, as always) but the builder is told:
   * the ones beyond SOLIDOS_TOPE (in key order) stop nobody. Counts the same way the simulation does (a box with width and depth). */
  const avisarSolidos = (from: number) => {
    let n = 0;
    for (const k of api.state.keys()) { const o = api.state.get(k); if (o && o.solido === true && Number(o.bx1) > Number(o.bx0) && Number(o.bz1) > Number(o.bz0)) n++; }
    if (n > SOLIDOS_TOPE) api.emit("aviso", { motivo: tx("solidos_tope", { n: n - SOLIDOS_TOPE, max: SOLIDOS_TOPE }) }, { to: from });
  };
  /** J18b story 6: the brush's caps, decided here (a page that skips its own checks gets nowhere). A stroke costs `points × 16` triangles; one person
   * holds at most TRAZOS.porConstructor live strokes (counted by who signed them, so deleting or undoing one gives the place back), and the whole world
   * at most TRAZOS.triangulosMundo. A stroke whose file is gone counts as a full one. `modelo` is the sha256 of the .trazo being placed or copied. */
  const trazoCabe = (from: number, puntos: number) => {
    const mio = api.who(efectivo(from))?.id ?? null;
    let suyos = 0, triangulos = puntos * TRAZOS.triangulosPorPunto;
    for (const k of api.state.keys()) {
      const o = api.state.get(k);
      if (!o || o.tipo !== "trazo") continue;
      triangulos += (api.trazoPuntos(String(o.modelo)) ?? TRAZOS.puntosMax) * TRAZOS.triangulosPorPunto;
      if (((api.store.get(`a:${k}`) as Autor | undefined)?.autor ?? null) === mio) suyos++;
    }
    if (suyos >= TRAZOS.porConstructor) return rechazar(from, tx("trazos_tuyos", { max: TRAZOS.porConstructor }));
    if (triangulos > TRAZOS.triangulosMundo) return rechazar(from, tx("trazos_mundo"));
    return true;
  };
  const sinNombre = (from: number, nombre: string, decorado: boolean) => !decorado && !nombre && !rechazar(from, tx("sin_nombre"));

  // M6 (objetos v6): a thing saved before `colision` existed reads as `caja` when it was solid; written once so what
  // is saved says it too (the page and the simulation keep reading `solido`).
  for (const k of api.state.keys()) {
    const o = api.state.get(k);
    if (o && o.solido === true && colisionDe(o) !== String(o.colision)) api.state.set(k, { ...o, colision: colisionDe(o) });
  }

  /** Plant things as ordinary objects (H5 at birth, H8 `restaurar`). */
  const plantar = (lista: readonly Sembrado[]) => {
    for (const t of lista) {
      const m = modelos.find((x) => x.id === t.modelo);
      if (!m) { api.log(`[objetos] sembrar: «${t.modelo}» no está en la biblioteca (no pongo nada)`); continue; }
      const s = q(t.escala ?? 1, PASO.escala), f = t.forma ?? [1, 1, 1], id = nuevoId();
      guardar(id, {
        modelo: m.modelo, x: q(t.x, PASO.pos), y: q(t.y, PASO.pos), z: q(t.z, PASO.pos), rx: 0, ry: girado(t.ry ?? 0), rz: 0, sx: q(s * f[0], PASO.escala), sy: q(s * f[1], PASO.escala), sz: q(s * f[2], PASO.escala),
        nombre: t.nombre, decorado: false, fijado: false, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, solido: false, colision: "ninguna",
      });
      api.log(`[objetos] sembrado «${t.nombre}» (${id})`);
    }
  };
  if (sembrar.length > 0 && !api.store.get("sembrado")) {
    api.store.set("sembrado", true);
    if (api.state.keys().length === 0) plantar(sembrar);
  }

  const avisar = (e: number) => { api.emit("permiso", { construir: api.puede(e, "construir") }, { to: e }); };
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; }); // H3: a role given or taken
  // D-041 (the cable): a receiver `muestra` / `oculta` names one of our things by id or by exact name; the world's own
  // file asked for it, so no builder permission is checked. `oculto` = not drawn while playing (seen while building).
  api.listen("disparadores", "accion", (m) => {
    if (m.accion !== "muestra" && m.accion !== "oculta") return false;
    const ref = String(m.objeto ?? ""), id = api.state.get(ref) ? ref : api.state.keys().find((k) => String(api.state.get(k)?.nombre ?? "") === ref);
    const o = id ? api.state.get(id) : undefined;
    if (!id || !o) {
      const pnj = api.estadoDe("pnj"); // a person of the adventure answers its own `muestra` / `oculta` (features/misiones): say nothing then
      if (pnj.get(ref) || pnj.keys().some((k) => String(pnj.get(k)?.nombre ?? "") === ref)) return false;
      api.log(`[objetos] el cable pide ${m.accion} «${ref.slice(0, 60)}» y no hay tal objeto`); return true;
    }
    const oculto = m.accion === "oculta";
    if (o.oculto !== oculto) api.state.set(id, { ...o, oculto });
    return true;
  });

  // habitante@1 `apariencia.objeto`: an AI that takes the place of a planted thing («Moñoni 1») leaves ONE body in the world. While it is
  // connected the thing (and its «<name> boca» companion, how espaciobase plants a moñoni's smile) is `oculto`, like the cable's `oculta`;
  // when the AI leaves, or a fresh pass says it no longer replaces it, the thing shows again. Only what THIS code hid is shown again, and
  // the ids are kept in the store (`ocultosIA`) so a restart with nobody connected never leaves a thing hidden for good.
  const ocultosPor = new Map<string, Set<number>>(), objetoDe = new Map<number, string>(); // thing id → AIs hiding it; AI entity → the name it replaces
  const guardarOcultos = () => api.store.set("ocultosIA", [...ocultosPor.keys()]);
  for (const id of (api.store.get("ocultosIA") as string[] | undefined) ?? []) { const o = api.state.get(id); if (o && o.oculto === true) api.state.set(id, { ...o, oculto: false }); }
  api.store.set("ocultosIA", []);
  const devolver = (entity: number) => {
    if (!objetoDe.delete(entity)) return;
    for (const [id, quienes] of [...ocultosPor]) {
      if (!quienes.delete(entity) || quienes.size > 0) continue;
      ocultosPor.delete(id);
      const o = api.state.get(id);
      if (o && o.oculto === true) api.state.set(id, { ...o, oculto: false });
    }
    guardarOcultos();
  };
  const sustituir = (entity: number, nombre: string) => {
    if (objetoDe.get(entity) === nombre) return;
    devolver(entity);
    if (!nombre) return;
    const ids = api.state.keys().filter((k) => { const n = String(api.state.get(k)?.nombre ?? ""); return n === nombre || n === `${nombre} boca`; });
    if (ids.length === 0) { api.log(`[objetos] una IA pide sustituir «${nombre.slice(0, 60)}» y no hay tal objeto plantado`); return; }
    objetoDe.set(entity, nombre);
    for (const id of ids) {
      const o = api.state.get(id);
      if (!o || (o.oculto === true && !ocultosPor.has(id))) continue; // already hidden by somebody else: not ours to show again
      (ocultosPor.get(id) ?? ocultosPor.set(id, new Set()).get(id)!).add(entity);
      if (o.oculto !== true) api.state.set(id, { ...o, oculto: true });
    }
    guardarOcultos();
  };
  api.listen("roles", "ia", (m) => { escalonDe.set(Number(m.quien), typeof m.escalon === "number" ? m.escalon : -1); sustituir(Number(m.quien), String(m.cuerpoObjeto ?? "")); });
  api.onLeave((entity) => { devolver(entity); escalonDe.delete(entity); encargos.delete(entity); for (const e of encargos.values()) if (e.por === entity) e.hasta = -1; }); // the person left: their request is over (it stays closed, never falls back to the AI alone)

  // IA4: start (por ≥ 0) or end (por = -1) an inhabitant AI's request to build for a person. Every refusal leaves the AI with NO encargo (fail
  // closed). The AI must be an inhabitant that builds (escalón 4, said by roles' event «ia»; an outside agent or a person never is), both it and
  // the person must be allowed to build, the person must be a connected person with an identity within ENCARGO_DISTANCIA_M, and their daily cap not spent.
  api.on("encargo", (from, m) => {
    encargos.delete(from);
    const por = Number(m.por);
    if (por < 0) return void api.emit("hecho", { id: "", accion: "encargo" }, { to: from });
    if ((escalonDe.get(from) ?? -1) < 4) return void rechazar(from, tx("encargo_no_habitante"));
    const tope = Math.min(ENCARGO_TOPE_MAX, Math.max(0, Math.floor(Number(m.tope))));
    if (tope < 1 || por === from) return void rechazar(from, tx("encargo_no_habitante"));
    if (!personaValida(from, por)) return void rechazar(from, tx("persona_ausente"));
    if (!api.puede(from, "construir")) return void rechazar(from, tx("cerrado"));
    if (!api.puede(por, "construir")) return void rechazar(from, tx("persona_no_puede"));
    const persona = api.who(por)!.id;
    if (cupoUsado(persona) >= tope) return void rechazar(from, tx("tope_dia", { max: tope }));
    encargos.set(from, { por, hasta: api.tick() + ENCARGO_TICKS, tope });
    api.emit("hecho", { id: "", accion: "encargo" }, { to: from });
  });

  api.on("colocar", (from, m) => {
    if (!puede(from) || !caben(from) || !cupoLibre(from)) return;
    const modelo = String(m.modelo), nombre = String(m.nombre).trim(), decorado = m.decorado === true;
    const tipo = (TIPOS as readonly string[]).includes(String(m.tipo)) ? String(m.tipo) as Tipo : "modelo", ext = String(m.ext || "glb").toLowerCase();
    if (!EXTENSIONES[tipo].includes(ext)) return void rechazar(from, tx("extension", { tipo, lista: EXTENSIONES[tipo].map((e) => `.${e}`).join(", "), ext }));
    if (!(tipo === "modelo" && enBiblioteca.has(modelo)) && !api.activo(modelo, ext)) return void rechazar(from, tipo === "modelo" ? tx("modelo_no") : tx("fichero_no", { ext }));
    if (sinNombre(from, nombre, decorado)) return;
    if (tipo === "trazo" && !trazoCabe(from, api.trazoPuntos(modelo) ?? TRAZOS.puntosMax)) return;
    const id = nuevoId();
    guardar(id, {
      modelo, x: q(m.x, PASO.pos), y: q(m.y, PASO.pos), z: q(m.z, PASO.pos), rx: 0, ry: girado(Number(m.ry)), rz: 0,
      sx: tipo === "sonido" ? 3 : 1, sy: tipo === "sonido" ? 3 : 1, sz: tipo === "sonido" ? 3 : 1, nombre, decorado, fijado: false, animar: true,
      tipo, ext, oculto: false, volumen: 1, solido: false, colision: "ninguna",
    });
    firmar(from, id);
    apuntar(from, { id, antes: null });
    cupoGastado(from);
    hecho(from, id, "colocar");
  });

  /** Put thing `id` (already looked up as `o`) where `m` says, with the scale `sy` on its own height. */
  const colocarEnSitio = (from: number, id: string, o: Msg, m: Msg, sy: unknown, opts: { mover?: boolean; lote?: string }) => {
    apuntar(from, { id, antes: o }, opts);
    const nuevo = conCaja(id, {
      ...o, x: q(m.x, PASO.pos), y: q(m.y, PASO.pos), z: q(m.z, PASO.pos),
      rx: girado(Number(m.rx)), ry: girado(Number(m.ry)), rz: girado(Number(m.rz)),
      sx: q(m.sx, PASO.escala), sy: q(sy, PASO.escala), sz: q(m.sz, PASO.escala),
    });
    guardar(id, nuevo);
    const cambia = (...k: string[]) => k.some((c) => Number(o[c]) !== Number(nuevo[c]));
    hecho(from, id, "mover", { mueve: cambia("x", "y", "z"), gira: cambia("rx", "ry", "rz"), escala: cambia("sx", "sy", "sz") });
  };

  api.on("mover", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_mover"));
    colocarEnSitio(from, id, o, m, m.sy, { mover: true, lote: String(m.lote || "") });
  });

  // moverCon (R-1: a piece any world may use): a thing and its companion (a creature's mouth, a wing) move in ONE message,
  // so a driver (a session that moves a bolita) pays one slot of the per-player rate for both, not two. The companion takes the
  // same place, turn and scale except its own height scale (`syCon`); both are one undo step.
  api.on("moverCon", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id), idCon = String(m.con);
    if (!o) return;
    if (idCon === id) return void rechazar(from, tx("companero_propio"));
    const c = objeto(from, idCon);
    if (!c) return;
    if (o.fijado || c.fijado) return void rechazar(from, tx("fijado_mover"));
    const lote = String(m.lote || "") || `c${id}`.slice(0, 16);
    colocarEnSitio(from, id, o, m, m.sy, { mover: true, lote });
    colocarEnSitio(from, idCon, c, m, m.syCon, { mover: true, lote });
  });

  api.on("girar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_girar"));
    apuntar(from, { id, antes: o });
    api.state.set(id, conCaja(id, { ...o, ry: girado(Number(o.ry) + Number(m.grados)) }));
    hecho(from, id, "girar", { gira: true });
  });

  api.on("duplicar", (from, m) => {
    if (!puede(from) || !caben(from) || !cupoLibre(from)) return;
    const o = objeto(from, m.id);
    if (!o) return;
    if (o.tipo === "trazo" && !trazoCabe(from, api.trazoPuntos(String(o.modelo)) ?? TRAZOS.puntosMax)) return;
    const id = nuevoId(), c = api.store.get(`c:${String(m.id)}`), v = api.store.get(`v:${String(m.id)}`);
    if (c) api.store.set(`c:${id}`, c);
    if (v) api.store.set(`v:${id}`, v); // U12: a copied hole keeps its card
    guardar(id, conCaja(id, { ...o, x: q(Math.min(2000, Number(o.x) + 1), PASO.pos), fijado: false }));
    firmar(from, id);
    apuntar(from, { id, antes: null });
    cupoGastado(from);
    hecho(from, id, "duplicar");
    if (o.solido === true) avisarSolidos(from);
  });

  // H8 (R-1): «restaurar el mundo» — everything built goes, and what the world is born with (`alRestaurar`: the espacio base's logo and moñoni) is planted again.
  // Whoever may build; nothing is kept (not even what is «fijado»), and nobody can undo it (the undo piles are emptied: they would bring the old things back).
  api.on("reiniciar", (from) => {
    if (!puede(from)) return;
    const n = api.state.keys().length;
    for (const k of [...api.state.keys()]) { api.state.delete(k); api.store.delete(`a:${k}`); api.store.delete(`c:${k}`); api.store.delete(`s:${k}`); api.store.delete(`v:${k}`); }
    pilas.clear(); rehechos.clear();
    api.store.set("sembrado", true);
    plantar(alRestaurar);
    api.log(`[objetos] restaurado por la entidad ${from}: ${n} quitados, ${alRestaurar.length} sembrados`);
    hecho(from, "", "reiniciar");
  });

  // J18b: «does a stroke of this many points fit?» — asked by the page BEFORE it uploads the file, so a refused stroke leaves nothing in /a/.
  // Same rule as `colocar` (trazoCabe); the answer is only a courtesy, `colocar` still decides.
  api.on("cupo", (from, m) => {
    if (!puede(from)) return;
    const puntos = Math.max(1, Math.min(TRAZOS.puntosMax, Math.round(Number(m.puntos)) || TRAZOS.puntosMax));
    if (trazoCabe(from, puntos)) api.emit("cabe", { puntos }, { to: from });
  });

  api.on("borrar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_borrar"));
    apuntar(from, { id, antes: o, autor: autorDe(id) }, { lote: String(m.lote || "") });
    api.state.delete(id);
    api.store.delete(`a:${id}`); api.store.delete(`s:${id}`);
    hecho(from, id, "borrar");
  });

  api.on("fijar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    apuntar(from, { id, antes: o }, { lote: String(m.lote || "") });
    api.state.set(id, { ...o, fijado: m.fijado === true });
    hecho(from, id, "fijar");
  });

  api.on("nombrar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id), nombre = String(m.nombre).trim(), decorado = m.decorado === true;
    if (!o || sinNombre(from, nombre, decorado)) return;
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, nombre, decorado });
    hecho(from, id, "nombrar");
  });

  // U10: hidden (spheres of sound), volume, and solid: the page measures the model's own box and sends it with solido.
  // M6: `colision` says how (ninguna, caja, malla); a page from before sends only `solido: true`, which is `caja`.
  api.on("ajustar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    const colision: Colision = m.colision === "malla" ? "malla" : m.colision === "caja" || m.solido === true ? "caja" : "ninguna";
    const solido = colision !== "ninguna";
    if (solido && o.tipo === "sonido") return void rechazar(from, tx("sonido_solido"));
    if (solido && o.tipo === "trazo") return void rechazar(from, tx("trazo_solido"));
    if (colision === "malla" && o.tipo !== "modelo") return void rechazar(from, tx("malla_solo_modelo"));
    if (solido) {
      const c: Caja = [m.bx0, m.by0, m.bz0, m.bx1, m.by1, m.bz1].map((v) => q(v, PASO.pos)) as Caja;
      if (c[3] - c[0] > 0.01 && c[4] - c[1] > 0.01 && c[5] - c[2] > 0.01) api.store.set(`c:${id}`, c);
      else if (!api.store.get(`c:${id}`)) return void rechazar(from, tx("falta_caja"));
    }
    const enlace = String(m.enlace ?? "").trim(), motivo = motivoEnlace(enlace, idioma);
    if (motivo) return void rechazar(from, motivo);
    apuntar(from, { id, antes: o });
    const alcance = ["burbuja", "zona", "todos"].includes(String(m.alcance)) ? String(m.alcance) : "burbuja";
    const grupo = ["musica", "efectos", "ambiente"].includes(String(m.grupo)) ? String(m.grupo) : "auto"; // H5: a page from before sends none = auto
    const n = { ...o, oculto: m.oculto === true, volumen: q(Math.max(0, Math.min(1, Number(m.volumen))), 0.01), solido, colision, alcance, grupo, radio: q(Math.max(0.5, Math.min(200, Number(m.radio) || 8)), 0.1), enlace };
    api.state.set(id, solido ? conCaja(id, n) : { ...n, bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
    hecho(from, id, "ajustar", { oculto: n.oculto });
    if (solido) avisarSolidos(from);
  });

  // ---- U12: holes ----
  const noEsHueco = (from: number, o: Msg, id: string) => rechazar(from, tx("no_es_hueco", { nombre: String(o.nombre || id) }));
  api.on("hueco", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (o.fijado) return void rechazar(from, tx("fijado_hueco"));
    const ancho = q(m.ancho, PASO.pos), alto = q(m.alto, PASO.pos);
    if (ancho === 0 && alto === 0) { // no longer a hole: it keeps the picture it shows now
      if (!esHueco(o)) return void noEsHueco(from, o, id);
      apuntar(from, { id, antes: o });
      api.state.set(id, { ...o, huecoAncho: 0, huecoAlto: 0, huecoLleno: false });
      api.store.delete(`v:${id}`);
      return void hecho(from, id, "hueco");
    }
    if (o.tipo !== "imagen") return void rechazar(from, tx("hueco_imagen"));
    if (ancho < HUECO_MIN_M || alto < HUECO_MIN_M) return void rechazar(from, tx("hueco_minimo", { min: idioma === "en" ? String(HUECO_MIN_M) : String(HUECO_MIN_M).replace(".", ",") }));
    // the picture it shows now is its card, unless it is already a hole (then the card stays the one it had)
    if (!esHueco(o) || !api.store.get(`v:${id}`)) api.store.set(`v:${id}`, { modelo: String(o.modelo), ext: String(o.ext), sx: Number(o.sx), sy: Number(o.sy), sz: Number(o.sz), nombre: String(o.nombre), decorado: o.decorado === true } satisfies Cartel);
    apuntar(from, { id, antes: o });
    api.state.set(id, { ...o, huecoAncho: ancho, huecoAlto: alto, huecoLleno: esHueco(o) && o.huecoLleno === true });
    hecho(from, id, "hueco");
  });

  /** The one way a work gets into a hole (a builder's `rellenar` and a scene's `mapa` both come here). Returns the new entry, or why not. */
  const llenado = (o: Msg, id: string, modeloIn: unknown, extIn: unknown, nombreIn: unknown): { ok: true; nuevo: Msg } | { ok: false; motivo: string } => {
    const modelo = String(modeloIn), ext = String(extIn).toLowerCase(), nombre = String(nombreIn ?? "").trim();
    if (!EXTENSIONES.imagen.includes(ext)) return { ok: false, motivo: tx("en_hueco", { lista: EXTENSIONES.imagen.map((e) => `.${e}`).join(", "), ext }) };
    if (!api.activo(modelo, ext)) return { ok: false, motivo: tx("imagen_no_subida", { ext }) };
    const px = api.medidas(modelo, ext);
    if (!px) return { ok: false, motivo: tx("sin_pixeles") };
    if (px.ancho > HUECO_PX_MAX || px.alto > HUECO_PX_MAX) return { ok: false, motivo: tx("imagen_grande", { ancho: px.ancho, alto: px.alto, max: HUECO_PX_MAX }) };
    const s = encajar(Number(o.huecoAncho), Number(o.huecoAlto), px.ancho, px.alto);
    if (s < ESCALA_MIN) return { ok: false, motivo: tx("imagen_alargada", { ancho: px.ancho, alto: px.alto, cm: Math.round(ESCALA_MIN * 100) }) };
    return { ok: true, nuevo: conCaja(id, { ...o, modelo, ext, sx: s, sy: s, sz: s, huecoLleno: true, ...(nombre ? { nombre, decorado: false } : {}) }) };
  };
  api.on("rellenar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    if (!esHueco(o)) return void noEsHueco(from, o, id);
    const r = llenado(o, id, m.modelo, m.ext, m.nombre);
    if (!r.ok) return void rechazar(from, r.motivo);
    apuntar(from, { id, antes: o });
    api.state.set(id, r.nuevo);
    hecho(from, id, "rellenar");
  });
  // Lote 8 (mesa): a Director's scene brings a map for the table. The world's own file asked for it (the director already checked who may
  // direct), so no builder permission is read — the same as the cable's `muestra` — but it is the same piece a builder uses (`llenado`/vaciar), only
  // into a hole a builder made, and it touches nothing else. `hueco` = id or exact name; empty = the zone's only hole. No undo step: nobody built it.
  api.listen("director", "mapa", (m) => {
    const ref = String(m.hueco ?? "").trim();
    const huecos = api.state.keys().filter((k) => esHueco(api.state.get(k)));
    const id = ref ? (api.state.get(ref) && esHueco(api.state.get(ref)) ? ref : huecos.find((k) => String(api.state.get(k)?.nombre ?? "") === ref)) : huecos.length === 1 ? huecos[0] : undefined;
    const o = id ? api.state.get(id) : undefined;
    if (!id || !o) { api.log(`[objetos] la escena trae un mapa y ${ref ? `no hay hueco «${ref.slice(0, 60)}»` : huecos.length === 0 ? "no hay ningún hueco" : `hay ${huecos.length} huecos (la escena dice cuál con "hueco")`}`); return true; }
    if (!m.modelo) { // "obra": "" → empty it
      const v = api.store.get(`v:${id}`) as Cartel | undefined;
      if (v && o.huecoLleno === true) api.state.set(id, conCaja(id, { ...o, modelo: v.modelo, ext: v.ext, sx: v.sx, sy: v.sy, sz: v.sz, nombre: v.nombre, decorado: v.decorado, huecoLleno: false }));
      return true;
    }
    const r = llenado(o, id, m.modelo, m.ext, m.titulo);
    if (!r.ok) { api.log(`[objetos] el mapa de la escena no se pone en «${id}»: ${r.motivo}`); return true; }
    api.state.set(id, r.nuevo);
    return true;
  });

  api.on("vaciar", (from, m) => {
    if (!puede(from)) return;
    const o = objeto(from, m.id), id = String(m.id);
    if (!o) return;
    const v = api.store.get(`v:${id}`) as Cartel | undefined;
    if (!esHueco(o) || !v) return void noEsHueco(from, o, id);
    if (o.huecoLleno !== true) return void rechazar(from, tx("hueco_vacio"));
    apuntar(from, { id, antes: o });
    api.state.set(id, conCaja(id, { ...o, modelo: v.modelo, ext: v.ext, sx: v.sx, sy: v.sy, sz: v.sz, nombre: v.nombre, decorado: v.decorado, huecoLleno: false }));
    hecho(from, id, "vaciar");
  });

  // B4: put every thing back on the ground that is there now, at the height over it it keeps (`s:<id>`, 0 if it has none). Pinned things too: the
  // ground moved under them. Returns how many moved. The `antes` of the undo stacks are left alone (undo re-reads the height over the ground then).
  const asentarTodo = () => {
    const suelo = sueloAhora();
    let n = 0;
    for (const id of api.state.keys()) {
      const o = api.state.get(id);
      if (!o) continue;
      const sobre = Number(api.store.get(`s:${id}`) ?? 0), y = q(suelo.altura(Number(o.x), Number(o.z)) + (Number.isFinite(sobre) ? sobre : 0), PASO.pos);
      if (y === o.y) continue;
      api.state.set(id, conCaja(id, { ...o, y }));
      n++;
    }
    return n;
  };
  api.on("asentar", (from) => {
    if (!puede(from)) return;
    const n = asentarTodo();
    api.log(`[objetos] asentados por la entidad ${from}: ${n} movidos`);
    hecho(from, "", "asentar");
  });
  // ... and by itself when the ground changes (the base switched on or off, another seed, the nature on or off). The key is kept in the store, so a
  // world whose files changed while the server was down settles at start too; with no key saved yet (first run, older store) it only records it.
  api.onTick(() => {
    const clave = sueloAhora().clave, antes = api.store.get("suelo");
    if (clave === antes) return;
    api.store.set("suelo", clave);
    if (antes === undefined) return;
    const n = asentarTodo();
    api.log(`[objetos] el suelo cambió (${String(antes)} → ${clave}): ${n} objeto(s) asentados`);
  });

  // M22: undo and redo put a thing back as it was (or take it away) and leave the opposite on the other stack.
  // A pinned thing stays put for them too, unless what is undone or redone is the pin itself (or its name). A pinned
  // hole's scale is its picture's fit, not a move: undoing a fill or an emptying is allowed (U12).
  const DONDE_CAMPOS = ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"], SITIO = DONDE_CAMPOS.slice(0, 6);
  const fijadoImpide = (ahora: Msg | undefined, destino: Msg | null) => !!ahora?.fijado && (destino === null || (esHueco(ahora) && esHueco(destino) ? SITIO : DONDE_CAMPOS).some((k) => ahora[k] !== destino[k]));
  const volver = (from: number, de: Map<string, Cambio[]>, a: Map<string, Cambio[]>, accion: "deshacer" | "rehacer") => {
    if (!puede(from)) return;
    const k = quien(from), pila = de.get(k), via = viaDe(from);
    // IA4: an AI acting for a person only takes back what IT placed for them, never the person's own work
    if (via !== undefined && pila && pila.length > 0 && pila[pila.length - 1].via !== via) return void rechazar(from, tx("nada_del_encargo"));
    const c = pila?.pop();
    if (!c) return void rechazar(from, tx(via !== undefined ? "nada_del_encargo" : accion === "deshacer" ? "nada_tuyo_deshacer" : "nada_tuyo_rehacer"));
    const ahoras = c.items.map((it) => api.state.get(it.id));
    for (let i = 0; i < c.items.length; i++) {
      if (fijadoImpide(ahoras[i], c.items[i].antes)) { pila!.push(c); return void rechazar(from, tx(accion === "deshacer" ? "fijado_deshacer" : "fijado_rehacer")); }
    }
    const otra = a.get(k) ?? [];
    // M22c: whole group goes back on the other stack as ONE entry too, so redo/undo keeps moving them together
    otra.push({ items: c.items.map((it, i) => ({ id: it.id, antes: ahoras[i] ?? null, autor: ahoras[i] ? autorDe(it.id) : undefined })), tick: api.tick(), lote: c.lote, via: c.via });
    if (otra.length > DESHACER_MAX) otra.shift();
    a.set(k, otra);
    for (const it of c.items) {
      if (it.antes === null) { api.state.delete(it.id); api.store.delete(`a:${it.id}`); }
      else { guardar(it.id, it.antes); if (it.autor) api.store.set(`a:${it.id}`, it.autor); }
      hecho(from, it.id, accion);
    }
  };
  api.on("deshacer", (from) => volver(from, pilas, rehechos, "deshacer"));
  api.on("rehacer", (from) => volver(from, rehechos, pilas, "rehacer"));
});

export default crearObjetos();
