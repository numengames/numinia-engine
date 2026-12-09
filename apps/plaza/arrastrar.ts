// arrastrar: a panel moves anywhere on the screen by its title bar, so it never covers what you want to see. The spot is
// kept per panel (localStorage) and comes back the next time it opens; a double click on the title bar puts it back in the
// middle. Buttons inside the bar keep working (a press on a button never starts a drag). At least `ASA` px of the panel
// always stays inside the window, so its title bar can be grabbed again after a resize.
//
//   dentroDeVentana(x, y, caja, ventana)   where a panel at (x, y) ends up once kept inside the window (pure, for tests)
//   hacerArrastrable(caja, asa, clave)     wires the drag; `recolocar()` puts the panel at its kept spot (call on open)
export const ASA = 48;

export function dentroDeVentana(x: number, y: number, caja: { w: number; h: number }, ventana: { w: number; h: number }): { x: number; y: number } {
  const minX = Math.min(0, ventana.w - caja.w), maxX = Math.max(0, ventana.w - Math.min(caja.w, ASA * 2));
  const maxY = Math.max(0, ventana.h - ASA);
  return { x: Math.round(Math.min(Math.max(x, minX), maxX)), y: Math.round(Math.min(Math.max(y, 0), maxY)) };
}

const guardado = (clave: string): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(localStorage.getItem(clave) ?? "null") as { x?: unknown; y?: unknown } | null;
    return v && typeof v.x === "number" && typeof v.y === "number" && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x, y: v.y } : null;
  } catch { return null; }
};

export function hacerArrastrable(caja: HTMLElement, asa: HTMLElement, clave: string, activo: () => boolean = () => true): { recolocar(): void; centrar(): void } {
  const poner = (x: number, y: number): void => {
    const p = dentroDeVentana(x, y, { w: caja.offsetWidth, h: caja.offsetHeight }, { w: innerWidth, h: innerHeight });
    caja.style.inset = `${p.y}px auto auto ${p.x}px`; caja.style.margin = "0"; caja.classList.add("movido");
  };
  const centrar = (): void => { caja.style.inset = ""; caja.style.margin = ""; caja.classList.remove("movido"); };
  asa.classList.add("asa-arrastre");
  let id = -1, dx = 0, dy = 0;
  asa.addEventListener("pointerdown", (e) => {
    if (!activo() || e.button !== 0 || (e.target as Element).closest?.("button, a, input, select, textarea")) return;
    const r = caja.getBoundingClientRect();
    id = e.pointerId; dx = e.clientX - r.left; dy = e.clientY - r.top;
    try { asa.setPointerCapture(id); } catch { /* an old browser: the drag still follows while the pointer stays on the bar */ }
    caja.classList.add("arrastrando");
    e.preventDefault();
  });
  asa.addEventListener("pointermove", (e) => { if (e.pointerId === id) poner(e.clientX - dx, e.clientY - dy); });
  const soltar = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    id = -1; caja.classList.remove("arrastrando");
    if (!caja.classList.contains("movido")) return;
    const r = caja.getBoundingClientRect();
    try { localStorage.setItem(clave, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch { /* private mode: it moves, it is not kept */ }
  };
  asa.addEventListener("pointerup", soltar); asa.addEventListener("pointercancel", soltar);
  asa.addEventListener("dblclick", (e) => {
    if (!activo() || (e.target as Element).closest?.("button, a, input, select, textarea")) return;
    centrar(); try { localStorage.removeItem(clave); } catch { /* nothing kept */ }
  });
  const recolocar = (): void => { const g = activo() ? guardado(clave) : null; if (g) poner(g.x, g.y); else centrar(); };
  addEventListener("resize", () => { if (caja.classList.contains("movido")) { const r = caja.getBoundingClientRect(); poner(r.left, r.top); } });
  return { recolocar, centrar };
}
