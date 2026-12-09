// The «Aventuras» section of the traveller's book: the quest book of misiones.ts in the look of the house book — a glass list on
// the left (active and done, each with its progress ring «n/m») and, on the right, the page of the adventure chosen, on paper:
// its story, its steps (done / now / locked, with the countdown of a step that waits and the heading to the one to do now),
// what it gives, «Follow» / «Abandon» and, inside the page, «Listen». The data and the actions are the same as before; this file
// only paints them (misiones.ts keeps the logic: the tracked line, the notes, the column of light, VR, announcements).
import { ESTADOS } from "./misiones.ts";
import { anilloDash, elegirAventura, firmaDe, indiceConTecla, porcentaje } from "./libro-logica.ts";
import type { AventuraVista, PasoVista, VistaAventuras } from "./libro-logica.ts";
import { crearEscuchar } from "./libro-escuchar.ts";
import { EVENTO_MIGAS } from "./libro-montaje.ts";
import { el, ic } from "./libro-dom.ts";
import type { Seccion } from "./libro-seccion.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";

/** Where the target of a step is, from you: its name, the distance and side in words, and the offset in metres (east, south). */
export type RumboVista = { nombre: string; texto: string; dx: number; dz: number };
export type DepsAventuras = {
  /** The quest book as the section shows it, now (libro-logica.ts vistaAventuras of the controller's book). */
  vista(): VistaAventuras;
  /** Follow this adventure (or stop following it): the controller's seguir, plus the column of light when following. */
  seguir(id: string, seguida: boolean): void;
  abandonar(id: string): void;
  /** Open the end card of a done adventure that has one (absent: the world has none). */
  verEvaluacion?(id: string): void;
  rumbo(id: string): RumboVista | null;
  /** What the page says when the book is empty (who to talk to, by device). */
  vacio(): string;
};

const SVG = "http://www.w3.org/2000/svg";
/** North-up radar: you in the middle, the target at its side and distance (nearer than 60 m = inside the ring). Line art only. */
function radar(): { svg: SVGSVGElement; poner(dx: number, dz: number): void } {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "lb-radar"); svg.setAttribute("viewBox", "0 0 72 64"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1"); svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<circle cx="36" cy="34" r="12" opacity=".45"/><circle cx="36" cy="34" r="22" opacity=".45"/><circle cx="36" cy="34" r="30" opacity=".3"/>'
    + '<path opacity=".35" d="M36 4v60M6 34h60"/><path d="M36 1.5v5" stroke-width="1.5"/><circle cx="36" cy="34" r="1.6" fill="currentColor" stroke="none"/>'
    + '<circle class="lb-radar-dot" cx="36" cy="34" r="5" opacity=".5"/><circle class="lb-radar-dot" cx="36" cy="34" r="2.4" fill="currentColor" stroke="none"/>';
  const puntos = [...svg.querySelectorAll(".lb-radar-dot")];
  return {
    svg,
    poner(dx, dz) {
      const d = Math.hypot(dx, dz) || 1, r = 8 + 22 * Math.min(1, d / 60);
      const x = (36 + (dx / d) * r).toFixed(1), y = (34 + (dz / d) * r).toFixed(1);
      for (const p of puntos) { p.setAttribute("cx", x); p.setAttribute("cy", y); }
    },
  };
}

function anillo(a: AventuraVista): HTMLElement {
  const { largo, relleno } = anilloDash(a.hechos, a.total), s = el("span", "lb-anillo");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" width="24" height="24"><circle class="lb-anillo-pista" cx="12" cy="12" r="9" stroke-width="2"/>'
    + `<circle class="lb-anillo-barra" cx="12" cy="12" r="9" stroke-width="2" stroke-linecap="round" stroke-dasharray="${relleno.toFixed(1)} ${largo.toFixed(1)}" transform="rotate(-90 12 12)"/>`
    + (a.total > 0 && a.hechos >= a.total ? '<path class="lb-anillo-barra" d="M8 12.4l2.7 2.6L16 9.6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' : "") + "</svg>";
  return s;
}

const leerEstado = (p: PasoVista): string => {
  const d = ESTADOS[p.estado], donde = p.donde ? ` (${p.donde})` : "", falta = p.falta ? tx(` (opens in ${p.falta} s)`, ` (se abre en ${p.falta} s)`) : "";
  return `${d.dice}: ${p.texto}${donde}${falta}`;
};
const sufijoEspera = (p: PasoVista): string => (p.falta ? tx(`opens in ${p.falta} s`, `se abre en ${p.falta} s`) : "");

/** A signature of what the PAGE draws, without the countdown seconds (those change in place, see `latido`). */
const firmaPagina = (a: AventuraVista | undefined, confirma: boolean, vacio: string): string =>
  firmaDe([idiomaActivo(), confirma, vacio, a && { ...a, pasos: a.pasos.map((p) => ({ ...p, falta: p.falta > 0 })) }]);

export function crearAventuras(d: DepsAventuras): { seccion: Seccion; latido(): void } {
  // what the person chose stays when they leave the section and come back
  let sel = "", confirma = false;
  let activo: { latido(): void } | null = null;

  const seccion: Seccion = {
    id: "aventuras", icono: "scroll", titulo: () => tx("Adventures", "Aventuras"),
    montar(cuerpo) {
      const dos = el("div", "lb-dos lb-av"), izq = el("div", "lb-izq lb-desliza"), der = el("article", "lb-der lb-papel"), pag = el("div", "lb-pag lb-desliza");
      der.append(pag); dos.append(izq, der); cuerpo.append(dos);
      let firmaL = "", firmaP = "", pasosVivos: { li: HTMLElement; paso: PasoVista; cuenta: HTMLElement | null }[] = [];
      let rumboVivo: { id: string; quien: HTMLElement; dato: HTMLElement; radar: ReturnType<typeof radar> } | null = null;
      const lector = crearEscuchar(der, () => [pag.querySelector<HTMLElement>(".lb-av-titulo"), pag.querySelector<HTMLElement>(".lb-relato"), ...pag.querySelectorAll<HTMLElement>(".lb-paso .texto")].filter((x): x is HTMLElement => !!x));

      const conFoco = (raiz: HTMLElement): string | null => { const a = document.activeElement as HTMLElement | null; return a && raiz.contains(a) ? (a.dataset.foco ?? "") : null; };
      const devolverFoco = (raiz: HTMLElement, clave: string | null): void => { if (clave) raiz.querySelectorAll<HTMLElement>("[data-foco]").forEach((e) => { if (e.dataset.foco === clave) e.focus({ preventScroll: true }); }); };

      function pintarLista(v: VistaAventuras): void {
        const todas = [...v.activas, ...v.hechas];
        const f = firmaDe([idiomaActivo(), sel, v.camino, todas.map((a) => [a.id, a.titulo, a.estado, a.seguida, a.hechos, a.total, a.pasos.find((p) => p.estado === "ahora")?.texto ?? ""])]);
        if (f === firmaL) return;
        firmaL = f;
        const foco = conFoco(izq), y = izq.scrollTop, partes: HTMLElement[] = [];
        if (!todas.length) partes.push(el("p", "lb-vacio-lista", tx("No adventures yet.", "Aún no tienes aventuras.")));
        const grupo = (rotulo: string, lista: AventuraVista[]): void => {
          if (!lista.length) return;
          const h = el("h3", "lb-grupo"); h.append(el("span", "lb-etiqueta", `${rotulo} · ${lista.length}`));
          const ul = el("ul", "lb-lista");
          for (const a of lista) {
            const li = el("li"), b = el("button", "lb-fila");
            b.type = "button"; b.dataset.foco = `fila:${a.id}`; b.dataset.id = a.id; b.dataset.estado = a.estado;
            if (a.id === sel) b.setAttribute("aria-current", "true");
            const proximo = a.pasos.find((p) => p.estado === "ahora")?.texto ?? "";
            const sub = el("small");
            if (a.estado === "hecha") sub.textContent = tx("Done", "Hecha");
            else if (a.seguida) sub.append(ic("push-pin", 14), tx("You follow it", "La sigues"));
            else sub.textContent = proximo;
            const t = el("span", "lb-fila-t"); t.append(el("span", "lb-fila-nombre", a.titulo), sub);
            b.append(anillo(a), t, el("span", "lb-cuenta", `${a.hechos}/${a.total}`));
            b.setAttribute("aria-label", a.estado === "hecha" ? tx(`Done: ${a.titulo}`, `Hecha: ${a.titulo}`) : tx(`${a.titulo}, ${a.hechos} of ${a.total} steps${a.seguida ? ", you follow it" : ""}`, `${a.titulo}, ${a.hechos} de ${a.total} pasos${a.seguida ? ", la sigues" : ""}`));
            li.append(b); ul.append(li);
          }
          partes.push(h, ul);
        };
        grupo(tx("Active", "Activas"), v.activas);
        grupo(tx("Done", "Hechas"), v.hechas);
        if (v.camino.total > 0) {
          const texto = tx(`${v.camino.hechos} of ${v.camino.total} steps`, `${v.camino.hechos} de ${v.camino.total} pasos`), c = el("div", "lb-camino");
          const esc = document.createElementNS(SVG, "svg");
          esc.setAttribute("class", "lb-escalera"); esc.setAttribute("viewBox", "0 0 96 20"); esc.setAttribute("preserveAspectRatio", "none"); esc.setAttribute("fill", "none"); esc.setAttribute("stroke", "currentColor"); esc.setAttribute("stroke-width", "1"); esc.setAttribute("aria-hidden", "true");
          esc.innerHTML = '<path d="M0 18h24v-6h24V6h24V1h24"/><path d="M0 14h20v-6h24V2h24"/>';
          const linea = el("div", "lb-camino-linea"); linea.append(el("span", "lb-etiqueta", tx("Your road", "Tu camino")), el("span", "lb-mono", texto));
          const medidor = el("div", "lb-medidor"), barra = el("i");
          medidor.setAttribute("role", "img"); medidor.setAttribute("aria-label", texto); barra.style.width = `${porcentaje(v.camino.hechos, v.camino.total)}%`; medidor.append(barra);
          c.append(esc, linea, medidor); partes.push(c);
        }
        izq.replaceChildren(...partes);
        izq.scrollTop = y;
        devolverFoco(izq, foco);
      }

      function pintarPagina(v: VistaAventuras, arriba: boolean): void {
        const a = [...v.activas, ...v.hechas].find((x) => x.id === sel), vacio = d.vacio();
        const f = firmaPagina(a, confirma, a ? "" : vacio);
        if (f === firmaP) return;
        firmaP = f;
        const foco = conFoco(pag), y = pag.scrollTop;
        pasosVivos = []; rumboVivo = null;
        if (!a) {
          lector.caja.remove();
          const caja = el("div", "lb-vacio"); caja.append(ic("scroll", 48, "lb-vacio-icono"), el("p", "lb-vacio-t", vacio));
          pag.replaceChildren(caja);
          cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: "" }));
          return;
        }
        const hecha = a.estado === "hecha", enCamino = Math.min(a.hechos + 1, a.total);
        const volver = el("button", "lb-btn lb-silencioso lb-volver"); volver.type = "button"; volver.append(ic("caret-left", 16), tx("Back", "Volver"));
        volver.addEventListener("click", () => { dos.classList.remove("lb-leyendo"); izq.querySelector<HTMLElement>("[aria-current=true]")?.focus(); });
        const cab = el("header", "lb-av-cab"), quien = el("div");
        quien.append(el("p", "lb-etiqueta", hecha ? tx("Adventure done", "Aventura hecha") : tx(`Adventure · step ${enCamino} of ${a.total}`, `Aventura · paso ${enCamino} de ${a.total}`)), el("h2", "lb-capitular lb-av-titulo", a.titulo));
        cab.append(quien);
        if (hecha) { const s = el("div", "lb-sello"), b = el("b"); b.append(ic("check", 16), tx("DONE", "HECHA")); s.append(b); cab.append(s); }
        else if (a.seguida) { const c = el("span", "lb-chip"); c.append(ic("push-pin", 16), tx("You follow it", "La sigues")); cab.append(c); }
        const filete = el("div", "lb-filete"); filete.setAttribute("aria-hidden", "true");
        const barra = el("div", "lb-av-barra"); barra.append(lector.caja);
        if (!hecha) {
          const sg = el("button", a.seguida ? "lb-btn lb-fantasma lb-av-seguir" : "lb-btn lb-primario lb-av-seguir"); sg.type = "button"; sg.dataset.foco = "seguir";
          sg.append(ic(a.seguida ? "push-pin-slash" : "push-pin", 16), a.seguida ? tx("Stop following", "Dejar de seguir") : tx("Follow this adventure", "Seguir esta aventura"));
          sg.addEventListener("click", () => d.seguir(a.id, a.seguida));
          barra.append(sg);
        }
        const partes: HTMLElement[] = [volver, cab, filete, barra];
        if (a.descripcion) partes.push(el("p", "lb-relato", a.descripcion));
        const h3 = (t: string): HTMLElement => { const h = el("h3", "lb-grupo"); h.append(el("span", "lb-etiqueta lb-etiqueta-ok", t)); return h; };
        partes.push(h3(hecha ? tx("What you did", "Lo que hiciste") : tx("What you have to do", "Lo que tienes que hacer")));
        const ol = el("ol", "lb-pasos");
        let rumboPuesto = false;
        for (const p of a.pasos) {
          const li = el("li", "lb-paso"), marca = el("span", "lb-marca");
          li.dataset.estado = p.estado; li.setAttribute("aria-label", leerEstado(p));
          marca.setAttribute("aria-hidden", "true");
          if (p.estado === "hecho") marca.append(ic("check", 16)); else if (p.estado === "bloqueado") marca.append(ic("lock-key", 16));
          const dentro = el("div"), fila = el("div", "lb-paso-fila"), estado = el("span", "lb-estado", ESTADOS[p.estado].dice);
          estado.setAttribute("aria-hidden", "true");
          fila.append(el("span", "solo-lector", `${ESTADOS[p.estado].dice}: `), el("span", "texto lb-paso-t", p.texto), estado);
          dentro.append(fila);
          let cuenta: HTMLElement | null = null;
          if (p.donde) { const n = el("p", "lb-nota"); n.append(el("span", "solo-lector", " ("), p.donde, el("span", "solo-lector", ")")); dentro.append(n); }
          if (p.falta) { cuenta = el("p", "lb-nota lb-espera", sufijoEspera(p)); cuenta.setAttribute("aria-hidden", "true"); dentro.append(cuenta); }
          if (p.estado === "ahora" && !rumboPuesto) {
            const r = d.rumbo(a.id);
            if (r) {
              rumboPuesto = true;
              const rd = radar(), caja = el("div", "lb-rumbo"), texto = el("div"), nombre = el("p", "lb-rumbo-quien", r.nombre), dato = el("span", "lb-rumbo-dato", r.texto);
              texto.append(el("span", "lb-etiqueta", tx("Heading", "Rumbo")), nombre, dato);
              rd.poner(r.dx, r.dz); caja.append(rd.svg, texto); dentro.append(caja);
              rumboVivo = { id: a.id, quien: nombre, dato, radar: rd };
            }
          }
          li.append(marca, dentro); ol.append(li); pasosVivos.push({ li, paso: p, cuenta });
        }
        partes.push(ol);
        if (a.recompensas.length) {
          partes.push(h3(hecha ? tx("What you received", "Lo que recibiste") : tx("What you will receive", "Lo que recibirás")));
          const g = el("div", "lb-premios");
          for (const r of a.recompensas) {
            const premio = el("div", "lb-premio"), caja = el("span", r.tipo === "insignia" ? "lb-premio-caja lb-ins" : "lb-premio-caja"), t = el("div"), pie = el("small");
            caja.append(ic(r.tipo === "insignia" ? "shield-check" : "package", 24));
            if (hecha) pie.append(ic("check", 14));
            pie.append(`${hecha ? tx("Received · ", "Recibido · ") : ""}${r.tipo === "insignia" ? tx("Badge", "Insignia") : tx("Item", "Objeto")}`);
            t.append(el("b", "", r.nombre), pie); premio.append(caja, t); g.append(premio);
          }
          partes.push(g);
        }
        if (!hecha) {
          const fin = el("div", "lb-av-fin");
          if (confirma) {
            const no = el("button", "lb-btn lb-fantasma", tx("Better not", "Mejor no")), si = el("button", "lb-btn lb-destructivo");
            no.type = "button"; si.type = "button"; no.dataset.foco = "no"; si.dataset.foco = "si"; si.append(ic("prohibit", 16), tx("Yes, abandon", "Sí, abandonar"));
            no.addEventListener("click", () => { confirma = false; refrescar(false); });
            si.addEventListener("click", () => { confirma = false; d.abandonar(a.id); });
            fin.append(el("p", "", tx("You will lose what you have done in this adventure.", "Perderás lo que llevas de esta aventura.")), no, si);
          } else {
            const dejar = el("button", "lb-btn lb-destructivo"); dejar.type = "button"; dejar.dataset.foco = "dejar"; dejar.append(ic("prohibit", 16), tx("Abandon", "Abandonar"));
            dejar.addEventListener("click", () => { confirma = true; refrescar(false); devolverFoco(pag, "no"); pag.scrollTop = pag.scrollHeight; });
            fin.append(dejar);
          }
          partes.push(fin);
        } else if (a.evaluacion && d.verEvaluacion) {
          const fin = el("div", "lb-av-fin"), ver = el("button", "lb-btn lb-fantasma ver-evaluacion", tx("View evaluation", "Ver evaluación"));
          ver.type = "button"; ver.setAttribute("aria-label", tx(`View evaluation: ${a.titulo}`, `Ver evaluación: ${a.titulo}`)); // the visible words come first (WCAG label in name)
          ver.addEventListener("click", () => d.verEvaluacion?.(a.id)); fin.append(ver); partes.push(fin);
        }
        pag.replaceChildren(...partes);
        pag.scrollTop = arriba ? 0 : y;
        devolverFoco(pag, foco);
        cuerpo.dispatchEvent(new CustomEvent(EVENTO_MIGAS, { detail: a.titulo }));
      }

      function refrescar(arriba = false): void {
        const v = d.vista();
        sel = elegirAventura(v, sel);
        if (!sel) confirma = false;
        pintarLista(v); pintarPagina(v, arriba);
      }
      /** Every 250 ms while open: the countdown seconds and the heading change in place, nothing is rebuilt for them. */
      function latido(): void {
        refrescar(); // redraws only what changed (signatures); the seconds and the heading below are touched in place
        const v = d.vista(), a = [...v.activas, ...v.hechas].find((x) => x.id === sel);
        if (a) a.pasos.forEach((p, k) => {
          const vivo = pasosVivos[k];
          if (!vivo?.cuenta) return;
          const t = sufijoEspera(p);
          if (vivo.cuenta.textContent !== t) { vivo.cuenta.textContent = t; vivo.li.setAttribute("aria-label", leerEstado(p)); }
        });
        const r = rumboVivo && d.rumbo(rumboVivo.id);
        if (rumboVivo && r) {
          if (rumboVivo.dato.textContent !== r.texto) { rumboVivo.dato.textContent = r.texto; rumboVivo.radar.poner(r.dx, r.dz); }
          if (rumboVivo.quien.textContent !== r.nombre) rumboVivo.quien.textContent = r.nombre;
        }
      }

      izq.addEventListener("click", (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
        if (!b || !b.dataset.id) return;
        if (b.dataset.id !== sel) { sel = b.dataset.id; confirma = false; lector.parar(); }
        dos.classList.add("lb-leyendo");
        firmaL = ""; refrescar(true); // the page is shown from its top; the row keeps its focus through data-foco
        pag.scrollTop = 0;
      });
      izq.addEventListener("keydown", (e) => { // arrows walk the rows and choose as they go
        const filas = [...izq.querySelectorAll<HTMLElement>("[data-id]")], i = filas.indexOf(document.activeElement as HTMLElement);
        const j = indiceConTecla(filas.length, i, e.key);
        if (j < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        sel = filas[j].dataset.id ?? sel; confirma = false; lector.parar(); firmaL = "";
        const clave = filas[j].dataset.foco ?? "";
        refrescar(true); devolverFoco(izq, clave);
      });
      refrescar(true);
      activo = { latido };
      return {
        refrescar: () => { lector.refrescar(); firmaL = ""; firmaP = ""; refrescar(); },
        desmontar: () => { lector.desmontar(); activo = null; },
      };
    },
  };
  return { seccion, latido: () => activo?.latido() };
}
