// movedores — server part (v1, D-043). The server owns every ride: each tick it advances the moving ones by
// 1/20 s, writes the shared state (x, y, z, rx, ry, rz interpolated with `lerpPose`) only every PUBLICA_CADA_TICKS
// ticks — so the pose travels 5 times a second while moving, not twenty — and only to who is inside the movedor's
// zone (state set WITH `at`: J9 area of interest). A page never moves a thing on its own: between two published
// poses it keeps drawing the last one (the client interpolates nothing extra; good enough at 5 Hz for a platform
// or a door). `vaiven` waits `espera` seconds, then rides to the other side, forever, with no order needed.
// `interruptor` only moves on an `activa` intent (the same reach rule a door's `usar` uses, `api.within`).
// `paso` adds one fixed step (metres and/or degrees) per order, riding there over `duracion`, so a gear or a clock hand
// accumulates: after n orders it rests at A + n·step (angles wrapped to ±180°; `ciclo` sends it back to A every so many
// steps). With `espera` > 0 it orders itself every `espera` seconds. Orders mid-ride are refused, like an interruptor's.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { envolver, lerpPose, movedores, PASOS_MAX, poseDe, poseDePaso, PUBLICA_CADA_TICKS, TICK_HZ } from "./feature.ts";
import type { Lado, MovedorFichero } from "./feature.ts";

type Vivo = { f: MovedorFichero; lado: Lado; marcha: boolean; haciaB: boolean; /** a side ordered while it was riding the other way: it goes there on arrival */ pendiente: Lado | null; t: number; esperaRestante: number; ticksDesdePublicado: number; n: number; mandado: boolean };

const cortar = (t: string, max: number): string => {
  const s = String(t ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = ""; for (const ch of s) { if (enc.encode(out + ch).length > max - 3) break; out += ch; }
  return out + "…";
};

/** The pose a `paso` movedor shows when resting after `n` steps: angles wrapped, position as is. */
const reposo = (f: MovedorFichero, n: number) => { const p = poseDePaso(f, n); return { ...p, rx: envolver(p.rx), ry: envolver(p.ry), rz: envolver(p.rz) }; };
/** Steps counted after `n` + 1 (back to 0 when a `ciclo` is complete). */
const siguiente = (f: MovedorFichero, n: number) => (f.ciclo ? (n + 1) % f.ciclo : n + 1);
/** Why the next step cannot be taken (the pose would leave the ±2000 m the state can hold, or the count is full), or "". */
const sinSitio = (f: MovedorFichero, n: number): string => {
  if (f.ciclo) return "";
  const p = poseDePaso(f, n + 1);
  return n + 1 > PASOS_MAX || [p.x, p.y, p.z].some((c) => Math.abs(c) > 2000) ? `${f.nombre} ha llegado al final de su recorrido.` : "";
};

export const crearMovedores = (opts: { movedores?: MovedorFichero[] } = {}) => serverPart(movedores, (api: ServerApi) => {
  const vivos = new Map<string, Vivo>();

  const publicar = (v: Vivo, pose: ReturnType<typeof poseDe>, lado: "a" | "b" | "entre") => {
    const { f } = v;
    if (f.tipo === "paso") pose = { ...pose, rx: envolver(pose.rx), ry: envolver(pose.ry), rz: envolver(pose.rz) };
    const m: Msg = {
      nombre: f.nombre, modelo: f.modelo, tipo: f.tipo,
      ax: f.ax, ay: f.ay, az: f.az, arx: f.arx, ary: f.ary, arz: f.arz,
      bx: f.bx, by: f.by, bz: f.bz, brx: f.brx, bry: f.bry, brz: f.brz,
      sx: f.sx, sy: f.sy, sz: f.sz, duracion: f.duracion, espera: f.espera, radio: f.radio, evento: f.evento,
      px: f.px ?? 0, py: f.py ?? 0, pz: f.pz ?? 0, prx: f.prx ?? 0, pry: f.pry ?? 0, prz: f.prz ?? 0, ciclo: f.ciclo ?? 0, pasos: v.n,
      x: pose.x, y: pose.y, z: pose.z, rx: pose.rx, ry: pose.ry, rz: pose.rz, lado, marcha: v.marcha,
    };
    if (!api.state.set(f.id, m, { at: { x: pose.x, z: pose.z } })) api.log(`movedores: «${f.id}» no cabe en el esquema`);
  };

  for (const f of opts.movedores ?? []) {
    const v: Vivo = { f, lado: f.tipo === "paso" ? "a" : f.empiezaEn, marcha: false, haciaB: f.empiezaEn === "a", pendiente: null, t: 0, esperaRestante: f.espera, ticksDesdePublicado: 0, n: 0, mandado: false };
    vivos.set(f.id, v);
    publicar(v, f.tipo === "paso" ? reposo(f, 0) : poseDe(f, v.lado), v.lado);
  }
  if (vivos.size) api.log(`movedores: ${vivos.size} movedor(es) del mundo`);

  const rechazar = (e: number, motivo: string) => api.emit("rechazado", { motivo: cortar(motivo, 160) }, { to: e });

  const empezar = (v: Vivo, haciaB: boolean) => {
    v.marcha = true; v.haciaB = haciaB; v.t = 0; v.ticksDesdePublicado = 0;
    publicar(v, poseDe(v.f, haciaB ? "a" : "b"), "entre");
  };

  /** A `paso` movedor starts its next step: it rides from where it rests to one step further. `mandado` = someone or the cable ordered it. */
  const darPaso = (v: Vivo, mandado: boolean) => {
    v.marcha = true; v.t = 0; v.ticksDesdePublicado = 0; v.mandado = mandado;
    publicar(v, poseDePaso(v.f, v.n), "entre");
  };

  const llegadaPaso = (v: Vivo) => {
    v.marcha = false; v.t = 0; v.esperaRestante = v.f.espera; v.ticksDesdePublicado = 0;
    v.n = siguiente(v.f, v.n);
    v.lado = v.n === 0 ? "a" : "b";
    const p = reposo(v.f, v.n);
    publicar(v, p, v.lado);
    if (!v.mandado && !v.f.evento) return; // a clock that ticks by itself and tells nobody: nothing to announce every second
    api.emit("llegada", { id: v.f.id, nombre: v.f.nombre, lado: v.lado, evento: v.f.evento, paso: v.n, x: p.x, z: p.z }, { near: { x: p.x, z: p.z }, radius: Number(movedores.state?.radius ?? 64) });
  };

  const llegada = (v: Vivo) => {
    if (v.f.tipo === "paso") { llegadaPaso(v); return; }
    const ladoFinal: Lado = v.haciaB ? "b" : "a";
    v.marcha = false; v.lado = ladoFinal; v.t = 0; v.esperaRestante = v.f.espera; v.ticksDesdePublicado = 0;
    publicar(v, poseDe(v.f, ladoFinal), ladoFinal);
    const fin = poseDe(v.f, ladoFinal);
    api.emit("llegada", { id: v.f.id, nombre: v.f.nombre, lado: ladoFinal, evento: v.f.evento, x: fin.x, z: fin.z }, { near: { x: fin.x, z: fin.z }, radius: Number(movedores.state?.radius ?? 64) });
    // an explicit side asked for mid-ride (the cable's `lado`) is honoured now that it has stopped; if it already is there, nothing
    const quiere = v.pendiente; v.pendiente = null;
    if (quiere && quiere !== ladoFinal) empezar(v, ladoFinal === "a");
  };

  api.on("activa", (e, m) => {
    const id = String(m.id ?? ""), v = vivos.get(id);
    if (!v) { rechazar(e, `No hay ningún movedor «${cortar(id, 16)}».`); return; }
    if (v.f.tipo === "vaiven") { rechazar(e, `${v.f.nombre} se mueve solo (vaiven); no se activa.`); return; }
    if (v.marcha) { rechazar(e, `${v.f.nombre} ya se está moviendo.`); return; }
    if (!api.within(e, v.f.id)) { rechazar(e, `Acércate a ${v.f.nombre} para usarlo.`); return; }
    if (v.f.tipo === "paso") { const no = sinSitio(v.f, v.n); if (no) { rechazar(e, no); return; } darPaso(v, true); return; }
    empezar(v, v.lado === "a");
  });

  // D-041 h5: the cable's own receiver «mueve» — fires an interruptor movedor from a zone or button with no
  // distance check (the server decides, not the one who tripped the trigger). `objeto` carries the movedor's id,
  // same field disparadores already uses for muestra/oculta. Handled (true) once the id is ours, even if it
  // declines to move (already riding, or a vaiven that moves on its own): half the point of a receiver is saying
  // clearly why nothing happened, in the log, since there is no presser here to tell.
  api.listen("disparadores", "accion", (m) => {
    if (String(m.accion) !== "mueve") return false;
    const v = vivos.get(String(m.objeto));
    if (!v) return false;
    if (v.f.tipo === "vaiven") { api.log(`[movedores] mueve «${v.f.id}»: es vaiven, se mueve solo`); return true; }
    if (v.f.tipo === "interruptor") {
      // optional `lado` ("a" | "b"): go to THAT side and do nothing if it is already there (idempotent); absent: alternate as always
      const lado = m.lado === "a" || m.lado === "b" ? (m.lado as Lado) : null;
      if (lado) {
        if (v.marcha) {
          // riding: if it is already heading there, nothing to do; otherwise remember the last order and go on arrival
          const destino: Lado = v.haciaB ? "b" : "a";
          v.pendiente = lado === destino ? null : lado;
          api.log(`[movedores] mueve «${v.f.id}» al lado ${lado}: ${v.pendiente ? "se está moviendo; irá al llegar" : "ya va hacia allí"}`);
          return true;
        }
        if (v.lado === lado) { api.log(`[movedores] mueve «${v.f.id}» al lado ${lado}: ya está allí`); return true; }
        empezar(v, lado === "b");
        return true;
      }
    }
    if (v.marcha) { api.log(`[movedores] mueve «${v.f.id}»: ya se está moviendo`); return true; }
    if (v.f.tipo === "paso") { const no = sinSitio(v.f, v.n); if (no) { api.log(`[movedores] mueve «${v.f.id}»: ${no}`); return true; } darPaso(v, true); return true; }
    empezar(v, v.lado === "a");
    return true;
  });

  api.onTick(() => {
    for (const v of vivos.values()) {
      if (v.f.tipo === "paso" && !v.marcha && v.f.espera > 0) { // it orders itself every `espera` seconds (a clock hand)
        if (v.esperaRestante > 0) { v.esperaRestante -= 1 / TICK_HZ; continue; }
        if (sinSitio(v.f, v.n)) { v.esperaRestante = 1e9; continue; } // end of the road: stops ticking, keeps its last pose
        darPaso(v, false);
        continue;
      }
      if (v.f.tipo === "vaiven" && !v.marcha) {
        if (v.esperaRestante > 0) { v.esperaRestante -= 1 / TICK_HZ; continue; }
        empezar(v, v.lado === "a");
        continue;
      }
      if (!v.marcha) continue;
      v.t += 1 / TICK_HZ;
      if (v.t >= v.f.duracion) { llegada(v); continue; }
      if (++v.ticksDesdePublicado < PUBLICA_CADA_TICKS) continue;
      v.ticksDesdePublicado = 0;
      const pose = v.f.tipo === "paso"
        ? lerpPose(poseDePaso(v.f, v.n), poseDePaso(v.f, v.n + 1), v.t / v.f.duracion)
        : lerpPose(poseDe(v.f, v.haciaB ? "a" : "b"), poseDe(v.f, v.haciaB ? "b" : "a"), v.t / v.f.duracion);
      publicar(v, pose, "entre");
    }
  });
});

export default crearMovedores();
