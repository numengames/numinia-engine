// QA mode brings its own adventure: when the server runs in QA mode (MOTOR_QA=1), ANY world gets «QA tests» — a judge near where people
// appear and one step per test of the engine's QA checklist (the list is data: qa-pruebas.json). Answering «How did it go?» (Passes / Partly /
// Fails / Skip it) completes the step; the three verdicts carry `qa: { prueba, veredicto }` (features/misiones/formato.ts) and the page reports
// them to the session log, which keeps them only in QA mode. Outside QA mode nothing here runs. A world may bring files of the same names
// (misiones/qa-pruebas-movimiento.json, pnj/qa-juez-pista.json…): its own win. Docs: docs/extender/modo-qa.md.
import { readFileSync } from "node:fs";

type Textos = Record<"nombre" | "oficio" | "descripcion" | "titulo" | "desc" | "aceptada" | "completada" | "oferta" | "empieza" | "hecho" | "acepto" | "luego" | "repetir" | "ok" | "pregunta" | "pasa" | "en_parte" | "no_pasa" | "omitir", string>;
type Prueba = { clave: string; en: string; enAsk: string; es: string; esAsk: string };
type Juez = { id: string; mision: string; cerca: { x: number; z: number }; giro: number; en: Textos; es: Textos };
type Datos = { jueces: Juez[]; pruebas: (Prueba & { juez: string })[] };
type Fichero = { fichero: string; texto: string };

const DATOS: Datos = JSON.parse(readFileSync(new URL("./qa-pruebas.json", import.meta.url), "utf8"));
/** The test keys of the checklist, in order (the workshop's QA tab names the same keys). */
export const CLAVES_QA: readonly string[] = DATOS.pruebas.map((p) => p.clave);
/** The judges (people) and their adventures: a person holds at most 16 dialogue entries, so the checklist is split in two. */
export const JUECES_QA: readonly string[] = DATOS.jueces.map((j) => j.id), MISIONES_QA: readonly string[] = DATOS.jueces.map((j) => j.mision);

/** The adventure: a mision@1 and a pnj@1 per judge, in `idioma` (`es`, else English); the judges stand `cerca` of `centro` (where people appear). */
export function aventuraQA(idioma: string, centro: { x: number; z: number } = { x: 0, z: 0 }): { misiones: Fichero[]; pnj: Fichero[] } {
  const es = idioma === "es"; // the two languages the checklist is written in; any other world language reads it in English
  const misiones: Fichero[] = [], pnj: Fichero[] = [];
  for (const J of DATOS.jueces) {
    const T = es ? J.es : J.en, pruebas = DATOS.pruebas.filter((p) => p.juez === J.id);
    const dar = { tipo: "dar_mision", mision: J.mision }, despedir = { tipo: "despedir" }, avanzar = { tipo: "avanzar_paso", mision: J.mision };
    const mision = {
      formato: "mision@1", id: J.mision, titulo: T.titulo, descripcion: T.desc, requisitos: { misiones: [] },
      pasos: pruebas.map((p) => ({ id: p.clave, tipo: "habla_con", texto: es ? p.es : p.en, pnj: J.id })),
      recompensas: [], textos: { aceptada: T.aceptada, completada: T.completada }, repetible: true,
    };
    const nodos: Record<string, unknown> = {
      oferta: { texto: T.oferta, opciones: [{ texto: T.acepto, accion: dar, ir: "empieza" }, { texto: T.luego, accion: despedir }] },
      empieza: { texto: T.empieza, opciones: [{ texto: T.ok, accion: despedir }] },
      hecho: { texto: T.hecho, opciones: [{ texto: T.repetir, accion: dar, ir: "empieza" }, { texto: T.luego, accion: despedir }] },
    };
    for (const p of pruebas) {
      nodos[`prueba-${p.clave}`] = {
        texto: `${es ? p.es : p.en} ${T.pregunta} ${es ? p.esAsk : p.enAsk}`,
        opciones: [
          ...(["pasa", "en_parte", "no_pasa"] as const).map((veredicto) => ({ texto: T[veredicto], accion: avanzar, qa: { prueba: p.clave, veredicto } })),
          { texto: T.omitir, accion: avanzar },
        ],
      };
    }
    misiones.push({ fichero: `misiones/${J.mision}.json`, texto: JSON.stringify(mision) });
    pnj.push({ fichero: `pnj/${J.id}.json`, texto: JSON.stringify({
      formato: "pnj@1", id: J.id, nombre: T.nombre, oficio: T.oficio, descripcion: T.descripcion, apariencia: { escala: 1 },
      posicion: { x: centro.x + J.cerca.x, z: centro.z + J.cerca.z }, giro: J.giro, radio: 8,
      dialogo: {
        entradas: [
          ...pruebas.map((p) => ({ si: { mision: J.mision, estado: "activa", paso: p.clave }, nodo: `prueba-${p.clave}` })),
          { si: { mision: J.mision, estado: "hecha" }, nodo: "hecho" },
          { nodo: "oferta" },
        ],
        nodos,
      },
    }) });
  }
  return { misiones, pnj };
}

/** The adventure reader of a server: the world's files, plus QA mode's adventure when `qa` is on (the world's own file of the same name wins). */
export function conAventuraQA(lector: (carpeta: string) => Fichero[], o: { qa: boolean; idioma: string; centro?: { x: number; z: number } | null }): (carpeta: string) => Fichero[] {
  if (!o.qa) return lector;
  const mia = aventuraQA(o.idioma, o.centro ?? undefined);
  return (carpeta) => {
    const suyos = lector(carpeta);
    const mios = carpeta === "misiones" ? mia.misiones : carpeta === "pnj" ? mia.pnj : [];
    return [...suyos, ...mios.filter((m) => !suyos.some((s) => s.fichero === m.fichero))];
  };
}
