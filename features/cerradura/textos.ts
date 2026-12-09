// cerradura — the words a person READS from the lock's server (every refusal), in English (the fallback) and Spanish.
// Same convention as contadores/textos.ts: a catalogue of our own (features may not import the client's t()); the language is the
// WORLD's (`idioma` of its ficha.json). An omitted language is Spanish (what every refusal said before); an unknown language, or a
// key missing in one language, reads the English text, never an empty one. `{x}` is filled from `vars` in ONE pass. Pure; never throws.
export const IDIOMA_CERRADURA = "es";
export const TEXTOS_CERRADURA: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    no_construir: "You cannot build here: the world is closed to building (whoever runs it opens it).",
    no_hay: "There is no lock «{id}».",
    ya_abierta: "It is already open.",
    espera: "You have failed several times: wait a little before trying again.",
    codigo_forma: "The code is {min} to {max} digits.",
    codigo_forma_poner: "The code is {min} to {max} digits (0-9).",
    codigo_no: "That code is not it.",
    llave_no: "You do not have the key that opens this.",
    id_forma: "The id is 1 to 16 lowercase letters, digits or hyphens.",
    metodo_forma: "The method is {a} or {b}.",
    evento_forma: "evento: a name of 1 to 32 lowercase letters, digits or hyphens (what the wire hears; empty if you want it to trigger nothing).",
    llave_forma: "The key is 1 to 16 lowercase letters, digits or hyphens.",
    no_cabe: "That data does not fit in a lock.",
  },
  es: {
    no_construir: "No puedes construir aquí: el mundo está cerrado a construir (lo abre quien lo administra).",
    no_hay: "No hay ninguna cerradura «{id}».",
    ya_abierta: "Ya está abierta.",
    espera: "Has fallado varias veces: espera un poco antes de volver a probar.",
    codigo_forma: "El código es de {min} a {max} cifras.",
    codigo_forma_poner: "El código es de {min} a {max} cifras (0-9).",
    codigo_no: "Ese código no es.",
    llave_no: "No tienes la llave que abre esto.",
    id_forma: "El id es de 1 a 16 letras minúsculas, cifras o guiones.",
    metodo_forma: "El método es {a} o {b}.",
    evento_forma: "evento: un nombre de 1 a 32 letras minúsculas, cifras o guiones (lo que oye el cable; vacío si no quieres que dispare nada).",
    llave_forma: "La llave es de 1 a 16 letras minúsculas, cifras o guiones.",
    no_cabe: "Esos datos no caben en una cerradura.",
  },
};
/** The text for `clave` in `idioma` (fallback: English), with `{x}` filled from `vars`. Pure; never throws, never empty for a known key. */
export function textoCerradura(idioma: string | undefined, clave: string, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS_CERRADURA[idioma ?? IDIOMA_CERRADURA]?.[clave] ?? TEXTOS_CERRADURA.en[clave] ?? clave;
  return t.replace(/\{(\w+)\}/g, (_, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : `{${k}}`));
}
