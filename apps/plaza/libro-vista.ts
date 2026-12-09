// The traveller's book, put together: what misiones.ts loads (lazily, the first time the book is opened or a moment after the
// first frame) to paint inside #libro. It builds the five sections, hands the Adventures one the quest book and its actions
// through `DepsAventuras`, and gives misiones.ts three things to call: `pintar` (the book changed or the language did),
// `latido` (every 250 ms while open: countdowns and heading, in place) and `abrir` (every opening starts on Adventures).
// The frame (corners, fan, Esc + X) is not painted here: this file only fills the body.
import { crearAventuras } from "./libro-aventuras.ts";
import type { DepsAventuras } from "./libro-aventuras.ts";
import { vistaAventuras } from "./libro-logica.ts";
import { crearInsignias } from "./libro-insignias.ts";
import { montarSecciones } from "./libro-montaje.ts";
import type { Montaje } from "./libro-montaje.ts";
import type { Seccion } from "./libro-seccion.ts";
import type { Mision } from "./misiones.ts";
import "./libro-estilo.ts"; // the book's look (libro.css) travels with this chunk
import { seccionSaber } from "./libro-saber.ts";
import { seccionMapa } from "./libro-mapa.ts";
import { seccionCodice } from "./libro-codice.ts";

export type Vista = { abrir(seccion?: Seccion["id"]): void; pintar(): void; latido(): void; desmontar(): void };

/** `cuerpo`: where the book paints (the panel's body); `migas`: the header's breadcrumb; `panel`: #libro itself (it gets its fixed size). */
export function crearVista(o: { panel: HTMLElement; cuerpo: HTMLElement; migas: HTMLElement; ahoras: () => ReadonlySet<string>; aventuras: Omit<DepsAventuras, "vista">; libro: () => readonly Mision[] }): Vista {
  o.panel.classList.add("lb-caja");
  const av = crearAventuras({ ...o.aventuras, vista: () => vistaAventuras(o.libro(), o.ahoras()) });
  const secciones = [
    av.seccion,
    seccionSaber,
    seccionMapa,
    seccionCodice,
    crearInsignias(o.libro),
  ];
  const m: Montaje = montarSecciones(o.cuerpo, secciones, { migas: o.migas, inicial: "aventuras" });
  return {
    abrir: (seccion = "aventuras") => m.ir(seccion),
    pintar: () => m.refrescar(),
    latido: () => { if (m.actual() === "aventuras") av.latido(); },
    desmontar: () => m.desmontar(),
  };
}
