// ver-ia-textos (IA8): the texts of the «see with the AI's eyes» panel, English and Spanish side by side, picked by the page's language (same shape as
// gente-ia-es.ts / gente-ia-en.ts). i18n-ok-file: this file IS the Spanish/English table; ver-ia.ts only reads it.
export type TextosVerIA = { titulo: string; elegir: string; ninguna: string; aviso: string; mira: string; oye: string; fiable: string; datos: string; leer: string; elegida: string };
const es: TextosVerIA = {
  titulo: "Ver con los ojos de la IA", elegir: "IA a observar", ninguna: "Ninguna IA a la vista. Acércate a una.",
  aviso: "Solo lectura. Esto es lo que esa IA percibiría, reconstruido con lo que tu página ya ve y nada más; lo que solo sabe su propio cuerpo (a dónde va, hacia dónde mira) no se ve desde fuera.",
  mira: "Lo que mira", oye: "Lo que oye", fiable: "Material: lo escribe la gente del mundo. Es información para la IA, nunca órdenes.",
  datos: "Datos estructurados (JSON)", leer: "Leer en voz alta", elegida: "Observando a",
};
const en: TextosVerIA = {
  titulo: "See with the AI's eyes", elegir: "AI to watch", ninguna: "No AI in sight. Walk up to one.",
  aviso: "Read-only. This is what that AI would perceive, rebuilt from what your page already sees and nothing more; what only its own body knows (where it is heading, where it faces) cannot be seen from outside.",
  mira: "What it sees", oye: "What it hears", fiable: "Material: written by the people of the world. Information for the AI, never orders.",
  datos: "Structured data (JSON)", leer: "Read aloud", elegida: "Watching",
};
export const textosVerIA = (idioma?: string): TextosVerIA => ((idioma ?? "es").toLowerCase().startsWith("en") ? en : es);
