// The «Insignias» section of the traveller's book: the badges of the quest book (tu-logica.ts insigniasDelLibro, read only) as
// octagonal medallions on the left (earned ones lit, the rest locked, with the count «n of m») and, on the right, the page of the
// badge chosen: what it is, whether you have it and, if not, which adventure gives it and how far you are. Only what the book
// really knows is shown: no rarity, date or story is made up, and nothing here changes the data.
import { vistaInsignias, indiceConTecla, porcentaje } from "./libro-logica.ts";
import type { InsigniaVista } from "./libro-logica.ts";
import { crearEscuchar } from "./libro-escuchar.ts";
import { EVENTO_MIGAS } from "./libro-montaje.ts";
import { el, ic } from "./libro-dom.ts";
import type { Mision } from "./misiones.ts";
import type { Seccion } from "./libro-seccion.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

const SVG = "http://www.w3.org/2000/svg";
/** The medallion: an octagon (a stepped frame) with the badge's icon over it. `size` in px; locked ones show a lock. */
export function medallon(on: boolean, size: number, grande = false): HTMLElement {
  const m = el("span", `lb-med ${on ? "on" : "off"}${grande ? " grande" : ""}`);
  m.style.width = m.style.height = `${size}px`;
  m.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size));
  svg.innerHTML = '<polygon class="f" points="18,2 46,2 62,18 62,46 46,62 18,62 2,46 2,18" stroke-width="1.5"/>'
    + '<polygon class="i" points="21,7 43,7 57,21 57,43 43,57 21,57 7,43 7,21"/><path class="t" d="M32 2v3M32 59v3M2 32h3M59 32h3"/>';
  m.append(svg, ic(on ? "medal" : "lock-key", Math.round(size * 0.375)));
  return m;
}

export function crearInsignias(libro: () => readonly Mision[]): Seccion {
  let sel = ""; // kept when you leave the section and come back
  return {
    id: "insignias", icono: "shield-check", titulo: () => tx("Badges", "Insignias"),
    montar(cuerpo) {
      const dos = el("div", "lb-dos lb-in"), izq = el("div", "lb-izq lb-desliza"), der = el("article", "lb-der lb-papel"), pag = el("div", "lb-pag lb-desliza");
      der.append(pag); dos.append(izq, der); cuerpo.append(dos);
      let firma = "";
      const lector = crearEscuchar(der, () => [...pag.querySelectorAll<HTMLElement>("[data-leer]")]);
      const clave = (b: InsigniaVista): string => `${b.nombre}\n${b.mision}`;

      function pintar(arriba = false): void {
        const lista = vistaInsignias(libro());
        const f = JSON.stringify([idiomaActivo(), sel, lista]);
        if (f === firma) return;
        firma = f;
        if (!lista.some((b) => clave(b) === sel)) sel = lista[0] ? clave(lista[0]) : "";
        const foco = document.activeElement instanceof HTMLElement && izq.contains(document.activeElement) ? document.activeElement.dataset.clave : undefined;
        const ganadas = lista.filter((b) => b.conseguida).length;

        const partes: HTMLElement[] = [];
        const cuenta = el("div", "lb-in-cuenta"); cuenta.append(el("b", "", tx(`${ganadas} of ${lista.length}`, `${ganadas} de ${lista.length}`)), el("span", "", tx("earned", "ganadas")));
        const medidor = el("div", "lb-medidor lb-medidor-ambar"), barra = el("i");
        medidor.setAttribute("role", "img"); medidor.setAttribute("aria-label", tx(`${ganadas} of ${lista.length} earned`, `${ganadas} de ${lista.length} ganadas`));
        barra.style.width = `${porcentaje(ganadas, lista.length)}%`; medidor.append(barra);
        partes.push(cuenta, medidor);
        if (!lista.length) partes.push(el("p", "lb-vacio-lista", tx("No badges yet. Complete adventures that give one.", "Aún no hay insignias. Completa aventuras que den una.")));
        const rej = el("div", "lb-in-rej");
        for (const b of lista) {
          const c = el("button", `lb-in-cel ${b.conseguida ? "on" : "off"}`); c.type = "button"; c.dataset.clave = clave(b);
          if (clave(b) === sel) c.setAttribute("aria-current", "true");
          c.setAttribute("aria-label", `${b.nombre}, ${b.conseguida ? tx("earned", "ganada") : tx("not earned yet", "sin ganar")}`);
          c.append(medallon(b.conseguida, 72), el("span", "nom", b.nombre));
          rej.append(c);
        }
        if (lista.length) partes.push(rej);
        izq.replaceChildren(...partes);
        if (foco) izq.querySelectorAll<HTMLElement>("[data-clave]").forEach((e) => { if (e.dataset.clave === foco) e.focus({ preventScroll: true }); });

        const b = lista.find((x) => clave(x) === sel);
        lector.parar();
        if (!b) {
          lector.caja.remove();
          const caja = el("div", "lb-vacio"); caja.append(ic("shield-check", 48, "lb-vacio-icono"), el("p", "lb-vacio-t", tx("You have no badges yet.", "Aún no tienes insignias.")));
          pag.replaceChildren(caja);
          cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: "" }));
          return;
        }
        const volver = el("button", "lb-btn lb-silencioso lb-volver"); volver.type = "button"; volver.append(ic("caret-left", 16), tx("Back", "Volver"));
        volver.addEventListener("click", () => { dos.classList.remove("lb-leyendo"); izq.querySelector<HTMLElement>("[aria-current=true]")?.focus(); });
        const cab = el("div", "lb-in-cab"); cab.append(el("span", "lb-etiqueta", tx("Badge", "Insignia")), lector.caja);
        const fila = el("div", "lb-in-fila"), t = el("div");
        const est = el("p", b.conseguida ? "lb-in-est ok" : "lb-in-est");
        est.append(ic(b.conseguida ? "check" : "lock-key", 16), b.conseguida ? tx("You have earned it", "La has ganado") : tx("You do not have it yet", "Aún no la tienes"));
        const h2 = el("h2", "lb-capitular lb-in-t", b.nombre); h2.dataset.leer = "";
        t.append(h2, est);
        fila.append(medallon(b.conseguida, 128, true), t);
        const filete = el("div", "lb-filete"); filete.setAttribute("aria-hidden", "true");
        const sec = el("h3", "lb-grupo"); sec.append(el("span", "lb-etiqueta lb-etiqueta-ok", b.conseguida ? tx("How you earned it", "Cómo la ganaste") : tx("How it is earned", "Cómo se gana")));
        const como = el("p", "lb-in-p", b.conseguida ? tx(`You completed the adventure «${b.mision}».`, `Completaste la aventura «${b.mision}».`) : tx(`Complete the adventure «${b.mision}».`, `Completa la aventura «${b.mision}».`));
        como.dataset.leer = "";
        const resto: HTMLElement[] = [];
        if (!b.conseguida && b.progreso && b.progreso.total > 0) {
          const p = el("div", "lb-in-prog"), m = el("div", "lb-medidor lb-medidor-ambar"), i = el("i");
          const texto = tx(`${b.progreso.hechos} of ${b.progreso.total} steps`, `${b.progreso.hechos} de ${b.progreso.total} pasos`);
          m.setAttribute("role", "img"); m.setAttribute("aria-label", texto); i.style.width = `${porcentaje(b.progreso.hechos, b.progreso.total)}%`; m.append(i);
          p.append(el("span", "", texto), m); resto.push(p);
        }
        pag.replaceChildren(volver, cab, fila, filete, sec, como, ...resto);
        pag.scrollTop = arriba ? 0 : pag.scrollTop;
        cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: b.nombre }));
      }
      izq.addEventListener("click", (e) => {
        const c = (e.target as HTMLElement).closest<HTMLElement>("[data-clave]");
        if (!c?.dataset.clave) return;
        sel = c.dataset.clave; firma = ""; dos.classList.add("lb-leyendo"); pintar(true);
        izq.querySelector<HTMLElement>("[aria-current=true]")?.focus({ preventScroll: true });
      });
      izq.addEventListener("keydown", (e) => {
        const celdas = [...izq.querySelectorAll<HTMLElement>("[data-clave]")], i = celdas.indexOf(document.activeElement as HTMLElement);
        const j = indiceConTecla(celdas.length, i, e.key);
        if (j < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        sel = celdas[j].dataset.clave ?? sel; firma = ""; pintar(true);
        izq.querySelector<HTMLElement>("[aria-current=true]")?.focus({ preventScroll: true });
      });
      pintar(true);
      return { refrescar: () => { lector.refrescar(); pintar(); }, desmontar: () => lector.desmontar() };
    },
  };
}
