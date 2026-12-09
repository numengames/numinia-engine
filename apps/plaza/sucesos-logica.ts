// sucesos — what the plaza's event card says (Y48b). Pure: no page, no clock, no randomness, so a test can read every sentence.
// The server decides everything (features/sucesos); this only chooses WHICH event the card shows and turns its numbers into
// words. Names and sentences come from the world's file (untrusted text): the card sets them with textContent, never as HTML.
import type { Suceso } from "../../features/sucesos/client.ts";
import { tx } from "../../packages/feature/src/idioma.ts";

/** Which event the card shows: the one running, else the one announced, else (only for who may launch) a sleeping one; ties go to the lowest id. null = no card. */
export function elegir(lista: readonly Suceso[], puedeLanzar: boolean): Suceso | null {
  const orden = (fase: Suceso["fase"]) => (fase === "curso" ? 0 : fase === "anunciado" ? 1 : 2);
  const candidatos = lista.filter((s) => s.fase !== "dormido" || puedeLanzar).sort((a, b) => orden(a.fase) - orden(b.fase) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return candidatos[0] ?? null;
}

const personas = (n: number) => (n === 1 ? tx("1 person", "1 persona") : tx(`${n} people`, `${n} personas`));

export type Lineas = {
  titulo: string;
  /** What is going on, in one sentence. */
  estado: string;
  /** 0..100 whole percent while it runs (announced = 0); null when asleep (no bar). */
  porcentaje: number | null;
  /** How many people help (only while it runs). */
  ayudan: string;
  /** Whether «Launch» makes sense (asleep). */
  lanzable: boolean;
};

/** The lines of the card for one event. `progreso` is per thousand (0..1000) as the server publishes it. */
export function lineas(s: Suceso): Lineas {
  const pct = Math.max(0, Math.min(100, Math.floor(s.progreso / 10)));
  if (s.fase === "anunciado") return { titulo: s.nombre, estado: tx(`Starts in ${s.quedan} s`, `Empieza en ${s.quedan} s`), porcentaje: 0, ayudan: tx("Stand in its zone to speed it up.", "Ponte en su zona y lo aceleras."), lanzable: false };
  if (s.fase === "curso") return { titulo: s.nombre, estado: tx(`Running: ${pct} %`, `En marcha: ${pct} %`), porcentaje: pct, ayudan: s.ayudan ? tx(`${personas(s.ayudan)} helping`, `${personas(s.ayudan)} ayudando`) : tx("Moving on its own, nobody there", "Avanza solo, sin nadie"), lanzable: false };
  return { titulo: s.nombre, estado: tx("Nothing is happening now", "Ahora no pasa nada"), porcentaje: null, ayudan: "", lanzable: true };
}
