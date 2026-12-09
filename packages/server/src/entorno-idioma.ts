// idiomas (R-1, second slice): the world's language reaches entorno/. A world's data files that carry words a person reads (the
// cable's name and prompt in disparadores.json, the names in sucesos.json…) are translated like the adventure's: the WHOLE file, as
//
//   aventura/idiomas/<lang>.entorno.<fichero>      e.g. idiomas/es.entorno.disparadores.json
//
// One idiomas/ folder per world (it already travels in the zip with aventura/), not a second one in entorno/: entorno/ only holds the
// pieces' own files, and the zip rule for it is «<name>.json, nothing else». The loader reads the translation INSTEAD of the English
// file when the world's `idioma` has one and it parses; otherwise the English file, so a half-translated world still loads.
// Saving: the pieces rewrite their file from what they hold (the translated words). With a translation active, the data goes to the
// translation as it is and to the English file with its English words put back (idiomas.ts palabrasDe), so neither file loses a line
// and a restart does not bring back an old list. The page's own buttons are not part of this.
import { AVENTURA_FICHERO_MAX } from "./aventura.ts";
import { IDIOMA_DEFECTO, idiomaDelMundo, leerTraduccion, palabrasDe, rutaTraducida } from "./idiomas.ts";
import { escribirMundo, leerMundo } from "./mundo.ts";

export const ENTORNO_CARPETA = "entorno";
export type Escribir = (fichero: string, datos: unknown, o?: { nuevo?: boolean }) => void;

/** The world's entorno/ reader and writer, in the world's language. `aventura` = the folder holding idiomas/ (null = no translations). */
export function entornoEnIdioma(entorno: string, aventura: string | null, log: (l: string) => void = console.log): { leer: (fichero: string) => unknown; escribir: Escribir } {
  const leerBase = leerMundo(entorno, log), escribirBase = escribirMundo(entorno, log), escribirTrad = aventura ? escribirMundo(aventura, log) : null;
  /** The translation of `fichero` in the world's language, parsed; null = none (English world, no file, too big, not JSON). */
  const traduccion = (fichero: string): { idioma: string; datos: unknown } | null => {
    const idioma = idiomaDelMundo(aventura);
    if (idioma === IDIOMA_DEFECTO) return null;
    const texto = leerTraduccion(aventura, idioma, `${ENTORNO_CARPETA}/${fichero}`, AVENTURA_FICHERO_MAX);
    if (texto === null) return null;
    try { return { idioma, datos: JSON.parse(texto) }; }
    catch (e) { log(`[idioma] ${rutaTraducida(idioma, `${ENTORNO_CARPETA}/${fichero}`)} no es JSON válido (${(e as Error).message}): uso el inglés`); return null; }
  };
  return {
    leer: (fichero) => traduccion(fichero)?.datos ?? leerBase(fichero),
    escribir: (fichero, datos, o = {}) => {
      const t = traduccion(fichero);
      if (!t || !escribirTrad) { escribirBase(fichero, datos, o); return; }
      escribirBase(fichero, palabrasDe(leerBase(fichero), datos), o);
      escribirTrad(rutaTraducida(t.idioma, `${ENTORNO_CARPETA}/${fichero}`), datos, { nuevo: false });
    },
  };
}
