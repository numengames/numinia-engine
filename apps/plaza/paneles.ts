// Panels of the page (J5: the big map and the player sheet): a dialog that opens and closes with its key and its
// button, one at a time, gives focus back where it was, and never takes a key typed in a text box.

/** Typing never moves you (J3's one rule for every key listener of the page). */
import { escribiendo } from "./escribiendo.ts";
import { perfil } from "./perfil-aparato.ts";
import { teclas, teclaLibre } from "./teclas.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { esMovil } from "../../packages/client/src/movil.ts"; // U24: a phone names no key
import { pintarCerrar } from "./cerrar.ts";
import { hacerArrastrable } from "./arrastrar.ts";
import { piezaDeId, vestirMarco } from "./marco-casa.ts";
export { escribiendo };

/** Say something politely to screen readers (the page's aria-live region, as the features' announcements do). */
const oyentes: Array<(texto: string) => void> = [];
/** Whoever shows notices to eyes (U3: the stack at the top) hears what is said to ears. */
export function alAnunciar(fn: (texto: string) => void): void { oyentes.push(fn); }
export function anunciar(texto: string): void {
  for (const fn of oyentes) try { fn(texto); } catch { /* a sighted twin never breaks the announcement */ }
  const box = document.getElementById("avisos");
  if (!box) return;
  const p = document.createElement("p"); p.textContent = texto; box.appendChild(p);
  while (box.childElementCount > 3) box.firstElementChild!.remove();
}

export type Dialogo = { dialog: HTMLDialogElement; cuerpo: HTMLElement; abrir(): void; cerrar(): void; alternar(): void; readonly abierto: boolean };
const todos: Dialogo[] = [];

/** A phone shows a panel as a sheet over the whole screen (modal); everywhere else a panel floats over the world: the
 * world beneath stays clickable and the panel moves by its title bar (arrastrar.ts). Decided by device class. */
const flotante = (): boolean => { try { return !esMovil(perfil().clase); } catch { return true; } };

/** A dialog with a title and a close button; `tecla` (e.g. "KeyM") and `boton` open and close it. Escape closes it.
 * Opening one closes the others. */
export function crearDialogo(o: { id: string; titulo: string | (() => string); tecla: string; /** keymap v1: the action of teclas.ts that opens it; the key in effect (Yours or Default) wins over `tecla` */ accion?: string; boton: HTMLButtonElement; alAbrir?: () => void; alCerrar?: () => void; noConstruyendo?: boolean }): Dialogo {
  const dialog = document.createElement("dialog");
  dialog.id = o.id; dialog.className = "panel-j5"; dialog.setAttribute("aria-labelledby", `${o.id}-titulo`);
  const cabeza = document.createElement("header");
  const h2 = document.createElement("h2"); h2.id = `${o.id}-titulo`; const titular = (): void => { h2.textContent = typeof o.titulo === "function" ? o.titulo() : o.titulo; }; titular(); if (typeof o.titulo === "function") alCambiarIdioma(titular);
  const cerrarB = document.createElement("button"); cerrarB.type = "button"; cerrarB.className = "cerrar";
  const letraDe = (): string => (o.accion ? teclas.etiqueta(o.accion) : o.tecla.replace(/^Key/, ""));
  const rotular = (): void => {
    const letra = letraDe();
    cerrarB.setAttribute("aria-keyshortcuts", letra ? `${letra} Escape` : "Escape"); // the look and the words: cerrar.ts (only the X, its name «Close» for screen readers and the tooltip)
    o.boton.setAttribute("aria-keyshortcuts", letra);
  };
  pintarCerrar(cerrarB, { tecla: letraDe });
  if (o.accion) teclas.alCambiar(rotular);
  alCambiarIdioma(rotular); rotular();
  cabeza.append(h2, cerrarB);
  const cuerpo = document.createElement("div"); cuerpo.className = "cuerpo";
  dialog.append(cabeza, cuerpo);
  vestirMarco(dialog, { pieza: piezaDeId(o.id) }); // the house frame (marco-casa.ts): every dialog of the page wears it
  document.body.appendChild(dialog);
  o.boton.setAttribute("aria-haspopup", "dialog"); o.boton.setAttribute("aria-controls", o.id);
  o.boton.setAttribute("aria-expanded", "false"); rotular();
  let volver: Element | null = null;
  const mover = hacerArrastrable(dialog, cabeza, `numinia.panel.${o.id}`, flotante);
  const d: Dialogo = {
    dialog, cuerpo,
    get abierto() { return dialog.open; },
    abrir() {
      if (dialog.open) return;
      for (const x of todos) if (x !== d) x.cerrar();
      volver = document.activeElement === o.boton && !porTeclado ? null : document.activeElement; // a mouse-clicked button keeps no focus (Space jumps)
      if (flotante()) { mover.recolocar(); dialog.show(); } else { mover.centrar(); dialog.showModal(); }
      o.boton.setAttribute("aria-expanded", "true");
      o.alAbrir?.();
    },
    cerrar() { if (dialog.open) dialog.close(); },
    alternar() { if (dialog.open) d.cerrar(); else d.abrir(); },
  };
  let porTeclado = true;
  dialog.addEventListener("close", () => {
    o.boton.setAttribute("aria-expanded", "false");
    o.alCerrar?.();
    if (volver instanceof HTMLElement && volver.isConnected) volver.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
    volver = null;
  });
  // touches, drags and wheels inside a panel belong to it: never the walking joystick nor the camera
  for (const t of ["pointerdown", "wheel"]) dialog.addEventListener(t, (e) => e.stopPropagation());
  cerrarB.addEventListener("click", () => d.cerrar());
  // a floating panel is not modal, so the browser does not close it on Escape: we do, unless a modal dialog sits on top
  // (it takes that Escape) or you are typing in a box outside the panel (that box's own Escape goes first)
  addEventListener("keydown", (e) => {
    if (e.code !== "Escape" || e.isComposing || !dialog.open || dialog.matches(":modal")) return;
    if (document.querySelector("dialog:modal")) return;
    if (dialog.querySelector("[data-esc-propio]")) return; // something inside holds a half-done action (the Bag's lifted object) and takes this Escape itself
    if (escribiendo(e) && !dialog.contains(e.target as Node)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    d.cerrar();
  }, { capture: true });
  o.boton.addEventListener("click", (e) => { porTeclado = e.detail === 0; d.alternar(); porTeclado = true; });
  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || !(o.accion ? teclas.es(e, o.accion) && teclaLibre(e) : e.code === o.tecla) || (o.noConstruyendo && document.body.classList.contains("construyendo"))) return; // noConstruyendo: the builder owns that letter while building
    e.preventDefault();
    d.alternar();
  });
  todos.push(d);
  return d;
}
