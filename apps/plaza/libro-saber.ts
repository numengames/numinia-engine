// «Saber hacer», a section of the traveller's book: what you can do in THIS world, by family, and how (key, button, near it, ask an agent).
// The data is libro-saber-datos.ts (the key table + the catalog of the pieces the server runs); this file only draws it.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { ACCIONES, nombreTecla, teclas } from "./teclas.ts";
import { armazon, el, etiqueta, fila, filete, ic } from "./libro-base.ts";
import { funcionesLibro, sesionLibro } from "./libro-contexto.ts";
import { construirSaber, porFamilia, vias } from "./libro-saber-datos.ts";
import type { Saber, Via } from "./libro-saber-datos.ts";
import type { Seccion } from "./libro-seccion.ts";
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css and foto.css)
import "./libro-saber.css";

let elegido = ""; // kept while the page lives: leaving the section and coming back finds the same page

/** What this person can do here, read now. */
export function saberAhora(): Saber[] {
  const s = sesionLibro();
  const f = funcionesLibro();
  return construirSaber({
    acciones: ACCIONES, etiqueta: (id) => teclas.etiqueta(id), catalogo: s?.features.catalog ?? null,
    botones: s?.features.actions() ?? [], apagada: (id) => f[id] === false, nombreTecla,
  });
}

function textoVia(v: Via): { icono: string; nodo: (p: HTMLElement) => void } {
  switch (v.tipo) {
    case "tecla": return { icono: "keyboard", nodo: (p) => { p.append(el("span", "", tx("Press ", "Pulsa ")), el("kbd", "lb-tecla", v.texto)); } };
    case "boton": return { icono: "hand-pointing", nodo: (p) => { p.append(el("span", "", tx("Tap its button: ", "Toca su botón: ")), el("strong", "", v.texto)); } };
    case "cerca": return { icono: "crosshair", nodo: (p) => { p.append(el("span", "", tx("Near it: ", "Cerca de ello: ")), el("strong", "", v.texto)); } };
    case "agente": return { icono: "robot", nodo: (p) => { p.append(el("span", "", tx("Ask your agent: ", "Pídeselo a tu agente: ")), el("q", "", v.texto)); } };
  }
}

export const seccionSaber: Seccion = {
  id: "saber",
  titulo: () => tx("Know-how", "Saber hacer"),
  icono: "lightning",
  montar(cuerpo) {
    const { raiz, izq, pag } = armazon(cuerpo, "saber");
    let lista: Saber[] = [];

    function pagina(): void {
      pag.replaceChildren();
      const s = lista.find((x) => x.id === elegido);
      if (!s) { pag.append(el("p", "lb-vacio", tx("Pick something from the list to see how it is done.", "Elige algo de la lista para ver cómo se hace."))); return; }
      const volver = el("button", "lb-volver"); volver.type = "button"; volver.append(ic("arrow-u-up-left", 16), el("span", "", tx("Back", "Volver")));
      volver.addEventListener("click", () => raiz.classList.remove("lb-leyendo"));
      const fam = porFamilia([s])[0]?.familia;
      pag.append(volver, etiqueta(`${fam?.nombre() ?? ""} · ${s.origen === "tecla" ? tx("keys", "teclas") : tx("of this world", "de este mundo")}`));
      pag.append(el("h2", "lb-titulo", s.nombre), filete(), el("p", "lb-p lb-saber-lead", s.que));
      const v = vias(s);
      pag.append(el("div", "lb-grupo"), etiqueta(tx("How it is done", "Cómo se hace")));
      if (!v.length) pag.append(el("p", "lb-nota", tx("It has no key: it is done from a menu or by asking an agent.", "No tiene tecla: se hace desde un menú o pidiéndoselo a un agente.")));
      const ul = el("ul", "lb-saber-vias");
      for (const x of v) { const t = textoVia(x); const li = el("li", `lb-saber-via lb-saber-via-${x.tipo}`); li.append(ic(t.icono, 16)); const sp = el("span", "lb-saber-via-t"); t.nodo(sp); li.append(sp); ul.append(li); }
      pag.append(ul);
    }

    function listar(): void {
      lista = saberAhora();
      if (!lista.some((x) => x.id === elegido)) elegido = lista[0]?.id ?? "";
      izq.replaceChildren();
      if (!lista.length) { izq.append(el("p", "lb-vacio", tx("Nothing to learn here yet.", "Aún no hay nada que aprender aquí."))); pagina(); return; }
      for (const g of porFamilia(lista)) {
        const cab = el("div", "lb-grupo"); cab.append(etiqueta(g.familia.nombre())); izq.append(cab);
        for (const s of g.items) {
          const marca = s.teclas.length ? s.teclas.slice(0, 2).join(" · ") : el("span", "lb-tecla lb-saber-nokey", "—");
          const f = fila({ icono: s.icono, nombre: s.nombre, sub: s.origen === "pieza" ? tx("of this world", "de este mundo") : undefined, marca, actual: s.id === elegido, datos: { sel: s.id } });
          if (!s.teclas.length) f.querySelector(".lb-saber-nokey")?.setAttribute("aria-label", tx("No key", "Sin tecla"));
          izq.append(f);
        }
      }
      pagina();
    }
    izq.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sel]"); if (!b) return;
      elegido = b.dataset.sel!; raiz.classList.add("lb-leyendo");
      izq.querySelectorAll<HTMLElement>("[data-sel]").forEach((x) => x.setAttribute("aria-current", String(x.dataset.sel === elegido)));
      pagina();
    });
    listar();
    const baja = alCambiarIdioma(() => listar());
    return { refrescar: listar, desmontar: () => { baja(); } };
  },
};
