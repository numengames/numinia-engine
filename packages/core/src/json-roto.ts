// json-roto — says why a `JSON.parse` failed in the words of whoever edits the file: the engine's own message (it already
// carries line and column) plus the usual cause (a comma before a closing bracket, single quotes, an unfinished file).
// Pure, never throws.

/** The message of a failed `JSON.parse(texto)` followed by «; pista: …» when the cause is a common slip. */
export function explicarJson(texto: string, e: unknown): string {
  const m = String((e as Error)?.message ?? e), pos = Number(/position (\d+)/.exec(m)?.[1] ?? NaN);
  const antes = Number.isFinite(pos) ? texto.slice(0, pos).trimEnd() : "";
  const pista = !texto.trim() ? "el fichero está vacío: escribe al menos { }"
    : /end of JSON/i.test(m) ? "el fichero acaba antes de tiempo: falta cerrar una llave }, un corchete ] o unas comillas"
    : (/double-quoted property name/.test(m) && antes.endsWith(",")) || (/Unexpected token '[}\]]'/.test(m) && /,\s*[}\]]/.test(texto)) ? "sobra la coma antes de } o ]: quita la última coma de la lista"
    : Number.isFinite(pos) && texto[pos] === "'" ? "JSON pide comillas dobles \"…\", no simples '…'"
    : /Unexpected token '(u|N)/.test(m) ? "JSON no admite undefined ni NaN: usa null o quita la clave"
    : /after property name/.test(m) ? "falta el signo « : » entre la clave y su valor"
    : /after property value|after array element/.test(m) ? "falta una coma entre dos valores"
    : "";
  return pista ? `${m}; pista: ${pista}` : m;
}
