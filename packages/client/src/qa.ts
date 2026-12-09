// qa (QA1, decision D-130): the one switch of QA mode. The SERVER allows it (/status says `qa: true`: started in QA mode locally, a pass
// for a remote world comes later); only then does the page list the setting «QA mode» (`qa.activa`, which needs the capability
// `qaPermitida`) and read `?qa=` in the address. A server that says no (or does not answer) leaves everything as it was: the setting is
// not listed, `?qa=` is ignored (and said so), and no report carries a QA mark.
//   ?qa=movimiento,graficos   the lenses to look through     ?qa  (or ?qa=todas | ?qa=all)   every lens
// A lens that is not known is ignored and reported (`__numinia.qa.ignoradas`). Pure: no DOM, no network; the page passes in what it read.
// What a QA session carries: `qa: "movimiento,graficos"` on its `entrada` and `pulso` reports (see packages/server/src/sesiones.ts);
// a normal session writes byte-identical reports. Agents read `window.__numinia.qa` = { permitida, activa, lentes, ignoradas }.

/** The lenses a QA session can look through, in the order the plan lists them. The words are the ones in the address. */
export const LENTES_QA = ["movimiento", "graficos", "consumo", "interfaz", "accesibilidad", "red", "funcionamiento"] as const;
export type LenteQA = (typeof LENTES_QA)[number];

/** Does the server's /status allow QA mode? Only a literal `true`: a missing field, a string or a failed fetch is no. */
export function qaPermitida(status: unknown): boolean {
  return typeof status === "object" && status !== null && (status as { qa?: unknown }).qa === true;
}

export type LentesPedidas = {
  /** The address has a `qa` key (even empty). */
  pedida: boolean;
  /** Known lenses asked for, in the order of LENTES_QA, no repeats. «?qa» alone or «?qa=todas» asks for every one. */
  lentes: LenteQA[];
  /** Words in `?qa=` that are not a lens (lowercase, cut at 24 characters, at most 8): said back, never applied. */
  ignoradas: string[];
};

/** `?qa=…` of an address (`location.search`). Never throws. «?qa=0|no|false|off» is the same as no `qa` key. */
export function lentesDeUrl(search: string | undefined): LentesPedidas {
  const nada: LentesPedidas = { pedida: false, lentes: [], ignoradas: [] };
  let valor: string | null;
  try { valor = new URLSearchParams(search ?? "").get("qa"); } catch { return nada; }
  if (valor === null) return nada;
  const palabras = valor.toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (palabras.length === 1 && ["0", "no", "false", "off"].includes(palabras[0]!)) return nada;
  if (!palabras.length || palabras.some((p) => p === "todas" || p === "all" || p === "1" || p === "si" || p === "true")) {
    return { pedida: true, lentes: [...LENTES_QA], ignoradas: palabras.filter((p) => !["todas", "all", "1", "si", "true"].includes(p) && !(LENTES_QA as readonly string[]).includes(p)).slice(0, 8).map((p) => p.slice(0, 24)) };
  }
  const conocidas = new Set<string>(), ignoradas: string[] = [];
  for (const p of palabras) {
    if ((LENTES_QA as readonly string[]).includes(p)) conocidas.add(p);
    else if (ignoradas.length < 8 && !ignoradas.includes(p.slice(0, 24))) ignoradas.push(p.slice(0, 24));
  }
  return { pedida: true, lentes: LENTES_QA.filter((l) => conocidas.has(l)), ignoradas };
}

export type EstadoQA = {
  /** The server allows QA mode. */
  permitida: boolean;
  /** QA mode is on in this page: allowed AND (the setting is on OR the address asked for it). */
  activa: boolean;
  /** The lenses looked through now; empty when QA is not active. */
  lentes: LenteQA[];
  /** Lenses in `?qa=` that do not exist. */
  ignoradas: string[];
  /** The address asked for QA but the server does not allow it (so it was ignored). */
  pedidaSinPermiso: boolean;
};

/** Everything the page and the agents need to know, from what was read: the server's answer, the address, the setting. */
export function estadoQA(a: { status?: unknown; search?: string; ajuste?: boolean }): EstadoQA {
  const permitida = qaPermitida(a.status);
  const u = lentesDeUrl(a.search);
  if (!permitida) return { permitida: false, activa: false, lentes: [], ignoradas: u.ignoradas, pedidaSinPermiso: u.pedida };
  const activa = u.pedida || a.ajuste === true;
  return { permitida: true, activa, lentes: activa ? (u.lentes.length ? u.lentes : [...LENTES_QA]) : [], ignoradas: u.ignoradas, pedidaSinPermiso: false };
}

/** The mark a report carries: `{ qa: "movimiento,graficos" }` in a QA session, `{}` otherwise (spread it: a normal report stays byte-identical). */
export function marcaQA(e: Pick<EstadoQA, "activa" | "lentes">): { qa?: string } {
  return e.activa && e.lentes.length ? { qa: e.lentes.join(",") } : {};
}
