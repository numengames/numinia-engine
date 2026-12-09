// «Códice», a section of the traveller's book: the plates of what the world has shown you (libro-codice-datos.ts says how «discovered»
// is decided). A discovered plate has the name, the world's own description and what you can do with it; a veiled one is blurred
// and only says where to look. Everything that comes from the world goes in as text.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { armazon, el, etiqueta, fila, filete, ic } from "./libro-base.ts";
import { dibujo } from "./libro-codice-dibujos.ts";
import { CATEGORIAS, cuenta, descubrir, laminas, pista } from "./libro-codice-datos.ts";
import type { Lamina } from "./libro-codice-datos.ts";
import { guardarVistos, vistosCodice } from "./libro-codice-vigia.ts";
import { dondeEstoy, sesionLibro } from "./libro-contexto.ts";
import type { Seccion } from "./libro-seccion.ts";
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css and foto.css)
import "./libro-codice.css";

let elegida = "";

export const seccionCodice: Seccion = {
  id: "codice",
  titulo: () => tx("Codex", "Códice"),
  icono: "books",
  montar(cuerpo) {
    const { raiz, izq, pag } = armazon(cuerpo, "codice");
    let ls: Lamina[] = [];

    function lamina(l: Lamina): HTMLElement {
      const hoja = el("div", "lb-codice-lam");
      const fig = el("figure", "lb-codice-fig");
      const dib = el("div", "lb-codice-dibujo"); dib.innerHTML = dibujo(l.dibujo, l.n); // our own drawing, a number inside
      fig.append(dib, el("figcaption", "lb-codice-etq", l.visto ? l.nombre : tx("A plate not yet yours", "Una lámina que aún no es tuya")));
      const notas = el("div", "lb-codice-notas");
      if (l.visto) {
        notas.append(el("p", "lb-codice-relato", l.descripcion || tx("You have been here, but the world has nothing written about it.", "Has estado aquí, pero el mundo no dice nada más de ello.")));
        const dl = el("dl", "");
        dl.append(el("dt", "lb-etiqueta", tx("Where it is", "Dónde está")), el("dd", "lb-codice-donde", pista(l, dondeEstoy())));
        if (l.acciones.length) dl.append(el("dt", "lb-etiqueta", tx("What you can do", "Qué puedes hacer")), el("dd", "", l.acciones.join(" · ")));
        notas.append(dl);
      } else {
        notas.append(el("p", "lb-codice-relato", tx("You have not been near it yet. When you are, this page clears up.", "Aún no has estado cerca. Cuando lo estés, esta página se aclara.")));
        const dl = el("dl", ""); dl.append(el("dt", "lb-etiqueta", tx("A hint", "Una pista")), el("dd", "lb-codice-donde", pista(l, dondeEstoy()))); notas.append(dl);
      }
      hoja.append(fig, notas);
      return hoja;
    }

    function pagina(): void {
      pag.replaceChildren();
      const l = ls.find((x) => x.id === elegida);
      if (!l) { pag.append(el("p", "lb-vacio", tx("Pick a plate from the list.", "Elige una lámina de la lista."))); return; }
      const volver = el("button", "lb-volver"); volver.type = "button"; volver.append(ic("arrow-u-up-left", 16), el("span", "", tx("Back", "Volver")));
      volver.addEventListener("click", () => raiz.classList.remove("lb-leyendo"));
      const cat = CATEGORIAS.find((c) => c.id === l.cat)!;
      pag.append(volver, etiqueta(`${tx("Plate", "Lámina")} ${l.n} ${tx("of", "de")} ${ls.length} · ${cat.nombre()}`));
      const velada = !l.visto;
      const cont = el("div", velada ? "lb-codice-velada" : "lb-codice-abierta");
      const dentro = el("div", velada ? "lb-codice-borrosa" : "");
      if (velada) { dentro.setAttribute("inert", ""); dentro.setAttribute("aria-hidden", "true"); }
      dentro.append(el("h2", "lb-titulo", velada ? cat.nombre() : l.nombre), filete(), lamina(l));
      cont.append(dentro);
      if (velada) {
        const velo = el("div", "lb-codice-velo"); velo.setAttribute("role", "group"); velo.setAttribute("aria-label", tx("Veiled plate", "Lámina velada"));
        velo.append(ic("lock-key", 28), etiqueta(tx("Veiled plate", "Lámina velada")), el("p", "", tx("You cannot read it yet. Find it in the world and it clears up.", "Todavía no puedes leerla. Encuéntrala en el mundo y se aclarará.")),
          el("p", "lb-codice-donde", pista(l, dondeEstoy())));
        cont.append(velo);
      }
      pag.append(cont);
    }

    function listar(): void {
      const s = sesionLibro();
      const vistos = vistosCodice();
      const cartas = s?.features.cards() ?? [];
      if (descubrir(vistos, cartas, dondeEstoy())) guardarVistos(); // reading the book is also a look around
      ls = laminas(cartas, vistos);
      if (!ls.some((x) => x.id === elegida)) elegida = (ls.find((x) => x.visto) ?? ls[0])?.id ?? "";
      izq.replaceChildren();
      if (!ls.length) {
        izq.append(el("p", "lb-vacio", tx("This world has not declared anything to discover yet.", "Este mundo aún no ha declarado nada que descubrir.")));
        pagina(); return;
      }
      const c = cuenta(ls);
      izq.append(etiqueta(tx("What the world has shown you", "Lo que el mundo te ha enseñado")));
      const cu = el("div", "lb-codice-cuenta"); cu.append(el("span", "", tx("Plates discovered", "Láminas descubiertas")), el("span", "lb-codice-mono", `${c.vistas} ${tx("of", "de")} ${c.total}`));
      const med = el("div", "lb-codice-medidor"); med.setAttribute("role", "img"); med.setAttribute("aria-label", `${c.vistas} ${tx("of", "de")} ${c.total}`);
      const barra = el("i"); barra.style.width = `${c.total ? Math.round(100 * c.vistas / c.total) : 0}%`; med.append(barra);
      izq.append(cu, med);
      for (const cat of CATEGORIAS) {
        const de = ls.filter((x) => x.cat === cat.id); if (!de.length) continue;
        const cab = el("div", "lb-grupo"); cab.append(etiqueta(cat.nombre()), el("span", "lb-codice-mono lb-codice-cab-n", `${c.porCat[cat.id].vistas}/${de.length}`)); izq.append(cab);
        for (const l of de) {
          const f = fila({ icono: l.visto ? cat.icono : "lock-key", nombre: l.visto ? l.nombre : `${tx("Veiled plate", "Lámina velada")} ${l.n}`, sub: l.visto ? undefined : tx("Not discovered", "Sin descubrir"), marca: el("span", "lb-codice-mono", String(l.n).padStart(2, "0")), actual: l.id === elegida, datos: { l: l.id } });
          if (!l.visto) f.classList.add("lb-codice-vela");
          izq.append(f);
        }
      }
      pagina();
    }
    izq.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-l]"); if (!b) return;
      elegida = b.dataset.l!; raiz.classList.add("lb-leyendo");
      izq.querySelectorAll<HTMLElement>("[data-l]").forEach((x) => x.setAttribute("aria-current", String(x.dataset.l === elegida)));
      pagina();
    });
    listar();
    const baja = alCambiarIdioma(() => listar());
    return { refrescar: listar, desmontar: () => { baja(); } };
  },
};
