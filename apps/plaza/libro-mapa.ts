// «Mapa», a section of the traveller's book: the world's map drawn inside the page. The drawing, the picks, «Marcar destino», «Ir» and
// «Ir de golpe» are the big map's own (mapa.ts lends its canvas and its detail card, see `prestar`); this file adds the list of layers.
// This is THE map of the plaza: M and the minimap open the book on this page (there is no second map window); a trip closes the book.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { t as tr } from "../../packages/client/src/idioma.ts";
import { armazon, el, etiqueta, fila } from "./libro-base.ts";
import { mapaLibro } from "./libro-contexto.ts";
import type { Seccion } from "./libro-seccion.ts";
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css and foto.css)
import "./libro-mapa.css";

/** An icon per layer of the map (the list's own order comes from the map); an unknown layer gets the pin. */
const ICONO_CAPA: Readonly<Record<string, string>> = {
  misiones: "scroll", zonas: "map-pin", portales: "compass", pantallas: "desktop", info: "question", agenda: "bell", gente: "users",
  personajes: "user", agentes: "robot", otros: "dots-three", decorativos: "sparkle", objetos: "cube", asientos: "user",
};

export const seccionMapa: Seccion = {
  id: "mapa",
  titulo: () => tx("Map", "Mapa"),
  icono: "map-trifold",
  montar(cuerpo) {
    const { raiz, izq, pag } = armazon(cuerpo, "mapa");
    const capas = el("div", "lb-mapa-capas");
    const detalle = el("div", "lb-mapa-detalle");
    const lista = el("div", "lb-mapa-lista"); // the places, searchable: what the drawing shows, as text (the map lends its list)
    const lienzo = el("div", "lb-mapa-lienzo");
    izq.append(detalle, el("div", "lb-grupo"), capas, el("div", "lb-grupo"), lista);
    pag.append(lienzo);
    const m = mapaLibro();
    if (!m) { // a page without the map (a test page): say it, draw nothing
      capas.append(el("p", "lb-vacio", tx("The map is not available here.", "El mapa no está disponible aquí.")));
      return {};
    }
    const prestamo = m.prestar(lienzo, detalle, lista);
    let firma = "";
    function pintarCapas(): void {
      const g = prestamo.grupos();
      const f = JSON.stringify(g) + tx("en", "es");
      if (f === firma) return;
      firma = f;
      capas.replaceChildren(etiqueta(tx("What the map shows", "Qué muestra el mapa")));
      if (!g.length) { capas.append(el("p", "lb-vacio", tx("Nothing to show yet.", "Aún no hay nada que mostrar."))); return; }
      for (const x of g) {
        const nombre = tr(`mapa.capa.${x.id}`);
        const b = fila({ icono: ICONO_CAPA[x.id] ?? "map-pin", nombre, sub: x.activa ? tx("shown", "se ve") : tx("hidden", "oculto"), marca: String(x.total), actual: x.activa, datos: { capa: x.id } });
        b.setAttribute("aria-pressed", String(x.activa)); b.removeAttribute("aria-current");
        b.classList.toggle("lb-mapa-apagada", !x.activa);
        capas.append(b);
      }
    }
    capas.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-capa]"); if (!b) return;
      m.capas.poner(b.dataset.capa!, b.getAttribute("aria-pressed") !== "true");
      firma = ""; pintarCapas();
      capas.querySelector<HTMLElement>(`[data-capa="${b.dataset.capa}"]`)?.focus();
    });
    pintarCapas();
    const reloj = setInterval(pintarCapas, 1500); // markers come and go: keep the counts true without anything else listening
    const baja = alCambiarIdioma(() => { firma = ""; pintarCapas(); });
    void raiz;
    return { refrescar: () => { firma = ""; pintarCapas(); }, desmontar: () => { clearInterval(reloj); baja(); prestamo.soltar(); } };
  },
};
