// The traveller's book (key J): the pure decisions behind its sections — what the Adventures list and page show, the
// ring of each adventure, which row is selected, the badges with how far each one is, arrow-key movement on the section
// rail, and whether this device can read a page aloud. No DOM: test/libro-logica.test.ts reads it; libro-aventuras.ts,
// libro-insignias.ts and libro-montaje.ts paint what this decides. The data is the quest book of misiones.ts, read only.
import { estadoPaso, recompensasDe, segundosDe } from "./misiones.ts";
import type { EstadoPaso, Mision } from "./misiones.ts";
import { insigniasDelLibro } from "./tu-logica.ts";

export type PasoVista = { n: number; texto: string; estado: EstadoPaso; donde: string; falta: number };
export type AventuraVista = {
  id: string; titulo: string; descripcion: string; estado: "activa" | "hecha"; seguida: boolean;
  hechos: number; total: number; pasos: PasoVista[]; recompensas: { tipo: "insignia" | "objeto"; nombre: string }[]; evaluacion: boolean;
};
export type VistaAventuras = { activas: AventuraVista[]; hechas: AventuraVista[]; camino: { hechos: number; total: number } };

/** The quest book as the Adventures section shows it: active ones (the followed one first), done ones, and how many steps you
 * have walked in all. `ahoras` is ahorasDe(objetivos()); `ahora` is this page's clock (segundosDe). */
export function vistaAventuras(libro: readonly Mision[], ahoras: ReadonlySet<string>, ahora = performance.now()): VistaAventuras {
  const una = (m: Mision): AventuraVista => {
    const pasos = m.lista.map((s): PasoVista => {
      const estado = estadoPaso(m, s, ahoras);
      return { n: s.n, texto: s.texto, estado, donde: estado === "ahora" ? s.donde : "", falta: estado === "bloqueado" ? segundosDe(s, ahora) : 0 };
    });
    const hechos = pasos.filter((p) => p.estado === "hecho").length;
    return { id: m.id, titulo: m.titulo, descripcion: m.descripcion, estado: m.estado, seguida: m.seguida, hechos, total: pasos.length, pasos, recompensas: recompensasDe(m.recompensa ?? ""), evaluacion: !!m.evaluacion };
  };
  const todas = libro.map(una), activas = todas.filter((a) => a.estado === "activa"), hechas = todas.filter((a) => a.estado === "hecha");
  return {
    activas: [...activas.filter((a) => a.seguida), ...activas.filter((a) => !a.seguida)], hechas,
    camino: { hechos: todas.reduce((s, a) => s + a.hechos, 0), total: todas.reduce((s, a) => s + a.total, 0) },
  };
}

/** What a repaint compares: the same string = nothing to draw again (the 250 ms clock never rebuilds a page for nothing). */
export const firmaDe = (v: unknown): string => JSON.stringify(v);

/** The selected adventure: the one you had if it is still there, else the one you follow, else the first active, else the
 * first done one; "" when the book is empty. */
export function elegirAventura(v: VistaAventuras, previa: string): string {
  const todas = [...v.activas, ...v.hechas];
  if (previa && todas.some((a) => a.id === previa)) return previa;
  return (v.activas.find((a) => a.seguida) ?? v.activas[0] ?? v.hechas[0])?.id ?? "";
}

/** The dash lengths of a progress ring of radius `r`: `relleno` of `largo` is drawn (the number is always written next to it). */
export function anilloDash(hechos: number, total: number, r = 9): { largo: number; relleno: number } {
  const largo = 2 * Math.PI * r, f = total > 0 ? Math.min(1, Math.max(0, hechos / total)) : 0;
  return { largo, relleno: largo * f };
}
export const porcentaje = (hechos: number, total: number): number => (total > 0 ? Math.round((100 * Math.min(hechos, total)) / total) : 0);

/** Arrow keys on a list of `n` tabs or rows, `i` the one in focus: Up/Left go back, Down/Right go forward (both ends wrap),
 * Home/End jump. The index to move to, or -1 when the key means nothing here. */
export function indiceConTecla(n: number, i: number, tecla: string): number {
  if (n <= 0 || i < 0 || i >= n) return -1;
  if (tecla === "ArrowDown" || tecla === "ArrowRight") return (i + 1) % n;
  if (tecla === "ArrowUp" || tecla === "ArrowLeft") return (i - 1 + n) % n;
  if (tecla === "Home") return 0;
  if (tecla === "End") return n - 1;
  return -1;
}

export type InsigniaVista = { nombre: string; mision: string; conseguida: boolean; progreso: { hechos: number; total: number } | null };
/** The badges of the quest book (tu-logica.ts, read only), each with how far its adventure is when it is still active. */
export function vistaInsignias(libro: readonly Mision[]): InsigniaVista[] {
  return insigniasDelLibro(libro).map((i) => {
    const m = i.conseguida ? undefined : libro.find((x) => x.titulo === i.mision && x.estado === "activa");
    return { ...i, progreso: m ? { hechos: m.lista.filter((s) => s.hecho).length, total: m.lista.length } : null };
  });
}

export type EstadoVoz = { ok: true; voz: { lang: string } } | { ok: false; motivo: "sin-api" | "sin-voces" | "sin-idioma" };
/** Whether a page can be read aloud here: the device must have speech synthesis, at least one voice and one for the page's
 * language (reading Spanish with an English voice is noise, not help). `voces` = speechSynthesis.getVoices() (null = no API). */
export function estadoVoz(voces: readonly { lang: string }[] | null, idioma: string): EstadoVoz {
  if (!voces) return { ok: false, motivo: "sin-api" };
  if (!voces.length) return { ok: false, motivo: "sin-voces" };
  const base = idioma.toLowerCase().slice(0, 2), voz = voces.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base));
  return voz ? { ok: true, voz } : { ok: false, motivo: "sin-idioma" };
}
