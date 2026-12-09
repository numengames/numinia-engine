// J2b: the page and the server speak different wire formats (the server was updated, or the page is an old cached copy).
// Pure: compares the number the server sent at the end of WELCOME with the page's own. Nothing here touches the DOM;
// the page draws the notice (apps/plaza/formato-distinto.ts) and the session stops before joining (index.ts).
import { WIRE_FORMAT } from "../../net/src/index.ts";

export type FormatoDistinto = { servidor: number; pagina: number; /** who is ahead: the world was updated, or this page is the newer one */ adelantado: "servidor" | "pagina" };

/** null when both speak the same format; otherwise who is ahead. A server from before J2 sends no number: it reads as 0. */
export function formatoDistinto(servidor: number, pagina: number = WIRE_FORMAT): FormatoDistinto | null {
  if (servidor === pagina) return null;
  return { servidor, pagina, adelantado: servidor > pagina ? "servidor" : "pagina" };
}

