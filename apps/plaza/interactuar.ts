// J4 on the page: «E: hablar con Alma» for the nearest thing in reach (any feature whose card declares `interact`).
// E, a plain click on the thing (play mode; a drag orbits the camera) or the prompt itself (a real button, which is
// what touch screens tap) sends the declared intent. Never while the build panel is open, in build mode, while typing
// or while a conversation is open. The server checks the reach again (api.within): the page only offers.
// Convention for features: draw an interactive thing with view.place(`<feature>:<key>`) so a click on it is understood.
// U12: a page module may offer things whose use runs on the page first (`locales`: a hole opens the file picker, which a
// browser allows only inside the key press or the click), and claim a click on a thing drawn by its plain key (`pinchar`).
// ux2-gente: a plain click on no thing goes to `persona` (the card of whoever is under it: things and NPCs always win).
// J4 «mantener pulsado»: a thing whose card sets `hold` (seconds) is not used at once — E / the mobile button / the VR
// trigger must be HELD that long (a progress ring fills on the button, --progreso 0..1) before the intent is sent;
// letting go early, or the target changing, cancels with nothing sent. A thing without `hold` fires as before.
// P15: of the things in reach the prompt names the one the player LOOKS at (interactuar-mirada.ts: smallest angle to the camera's
// heading, nearest on a tie, nearest of all when none is ahead), the chosen thing wears a ring in the world (`view.marcar`), and the
// prompt is drawn big in the house amber with the key as a drawn key cap. It lasts exactly as long as the thing is in reach.
import { teclas } from "./teclas.ts";
import type { Object3D } from "three/webgpu";
type Res = { ok: true } | { ok: false; why: string };
export type Cerca = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; hold?: number; local?: () => Res;
  /** P15: where the thing is and what it is (features.reachable gives both); page-side offers without a place are never marked. */
  at?: { x: number; z: number; y?: number }; role?: string };
type Sesion = { entity: number; selfPosition(alpha: number): { x: number; y: number; z: number }; features: { reachable(x: number, z: number, y?: number): Cerca[]; use(feature: string, key: string): Res } };
type Vista = { renderer: { domElement: HTMLElement }; pickThing?(x: number, y: number): string | null; cam?: { modo?(): string; yaw?(): number };
  /** P15: ring over the offered thing (centre in metres, radius; `suelo`: lying on the floor), or null. */ marcar?(p: { x: number; y: number; z: number; r: number; suelo?: boolean } | null): void;
  /** P15: the model of a placed thing by its `<feature>:<key>` place (undefined = not loaded yet): the ring is sized and centred on it. */ cosa?(key: string): Object3D | undefined; vr?: { active: boolean } };

/** True while the person types in a text box: global keys must not fire (J3's one rule, apps/plaza/escribiendo.ts). */
import { escribiendo } from "./escribiendo.ts";
import { esTactil, perfil } from "./perfil-aparato.ts"; // U25: touch controls or not, one answer for the whole page
import { glifoDe, promptVisible } from "../../packages/client/src/movil.ts"; // U24: the glyph each device names (touch: none)
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
export { escribiendo };
/** Building: the build panel is open or the camera is in build mode (there clicks select things and digits are tools). */
export const construyendo = (view: Vista): boolean => !(document.getElementById("panel-construir")?.hidden ?? true) || view.cam?.modo?.() === "construir";
/** Pure: 0..1, how much of `holdS` seconds has elapsed between `desde` and `ahora` (both ms); no hold (0/undefined) = done at once. */
export const fraccionMantenida = (desde: number, ahora: number, holdS?: number): number => (!holdS ? 1 : Math.min(1, Math.max(0, (ahora - desde) / (holdS * 1000))));

export function montarInteraccion(o: {
  session: Sesion; view: Vista; boton: HTMLButtonElement; ofrece: (feature: string, key: string) => boolean; ocupado: () => boolean;
  locales?: (x: number, z: number, y?: number) => Cerca[]; pinchar?: (key: string) => boolean;
  /** ux2-gente: a plain click that hit no thing may land on a person (their small card); true = claimed. */
  persona?: (clientX: number, clientY: number) => boolean;
}) {
  const tactil = esTactil();
  let actual: Cerca | null = null, ultimo: Res | null = null; let idiomaPintado = idiomaActivo();
  let manteniendo: { c: Cerca; desde: number } | null = null;
  const usar = (c: Cerca | null): Res => (ultimo = !c ? { ok: false, why: tx("nothing within reach", "no hay nada al alcance") } : c.local ? c.local() : o.session.features.use(c.feature, c.key));
  const libre = () => o.session.entity >= 0 && !construyendo(o.view) && !o.ocupado();
  const cancelarMantener = () => { if (!manteniendo) return; manteniendo = null; o.boton.classList.remove("manteniendo"); o.boton.style.removeProperty("--progreso"); };
  const empezarMantener = (c: Cerca) => { if (manteniendo?.c === c) return; manteniendo = { c, desde: performance.now() }; o.boton.classList.add("manteniendo"); o.boton.style.setProperty("--progreso", "0"); };
  // ticks the held progress and fires once it reaches 1 (also cancels if the target moved out of reach)
  setInterval(() => {
    if (!manteniendo) return;
    if (!actual || actual.feature !== manteniendo.c.feature || actual.key !== manteniendo.c.key) { cancelarMantener(); return; }
    const frac = fraccionMantenida(manteniendo.desde, performance.now(), manteniendo.c.hold);
    o.boton.style.setProperty("--progreso", String(frac));
    if (frac >= 1) { const c = manteniendo.c; cancelarMantener(); usar(c); }
  }, 40);
  // P15: the choice by gaze, the ring in the world and the look and words of the prompt (interactuar-mirada.ts, interactuar.css) are fetched
  // when the first thing comes within reach, not with the first frame (the start bundle has a cap): the prompt shows once they are in.
  let pieza: ReturnType<typeof import("./interactuar-pieza.ts").crearPieza> | undefined, pidiendo = false;
  const precargar = (): void => { pidiendo = true; void import("./interactuar-pieza.ts").then((m) => { pieza = m.crearPieza(o.view, o.boton, tactil); }, () => { pidiendo = false; }); };
  let pies = 0;
  const mirar = () => {
    let c: Cerca | null = null;
    if (libre()) {
      const p = o.session.selfPosition(1); // y: a person one floor up gets no prompt
      const de = o.session.features.reachable(p.x, p.z, p.y).filter((x) => o.ofrece(x.feature, x.key));
      const lista = [...de, ...(o.locales?.(p.x, p.z, p.y) ?? [])];
      if (lista.length && !pidiendo) precargar();
      c = pieza?.elegir(lista, p, actual) ?? null;
      pies = p.y;
    }
    const antes = actual;
    actual = c;
    pieza?.marcar(c, pies);
    const idiomaAhora = idiomaActivo(), mismoIdioma = idiomaAhora === idiomaPintado; idiomaPintado = idiomaAhora; // the prompt is written again when the language changes
    if (mismoIdioma && c?.feature === antes?.feature && c?.key === antes?.key && c?.prompt === antes?.prompt) return;
    if (!c) cancelarMantener();
    o.boton.hidden = !c;
    if (c) pieza?.pintar(promptVisible(c.prompt), glifoDe(perfil().clase, "interactuar"));
  };
  cadaVisible(mirar, 200);
  addEventListener("keydown", (e) => {
    if (!teclas.es(e, "usar") || e.repeat || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e) || !libre()) return;
    mirar();
    if (!actual) return;
    e.preventDefault();
    if (actual.hold) empezarMantener(actual); else usar(actual);
  });
  addEventListener("keyup", (e) => { if (teclas.es(e, "usar")) cancelarMantener(); });
  o.boton.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); if (actual?.hold) empezarMantener(actual); }); // a tap here is not a joystick touch
  o.boton.addEventListener("pointerup", () => { if (manteniendo) cancelarMantener(); });
  o.boton.addEventListener("pointerleave", () => cancelarMantener());
  o.boton.addEventListener("click", () => { if (actual?.hold) return; usar(actual); o.boton.blur(); });
  // a plain click on a thing in play mode: what is under the pointer, if its feature says it is used from close by
  const lienzo = o.view.renderer.domElement;
  let abajo: { x: number; y: number } | null = null;
  lienzo.addEventListener("pointerdown", (e) => { abajo = e.button === 0 ? { x: e.clientX, y: e.clientY } : null; });
  lienzo.addEventListener("pointerup", (e) => {
    const a = abajo;
    abajo = null;
    if (!a || e.button !== 0 || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 6 || !libre()) return;
    const k = o.view.pickThing?.(e.clientX, e.clientY), i = k ? k.indexOf(":") : -1;
    if (!k) { o.persona?.(e.clientX, e.clientY); return; }
    if (i < 1) { o.pinchar?.(k); return; } // a thing drawn by its plain key (objetos): a page module may claim it (U12)
    const feature = k.slice(0, i), key = k.slice(i + 1);
    if (o.ofrece(feature, key)) usar({ feature, key, intent: "", prompt: "", name: "", distance: 0 });
  });
  return {
    actual: () => actual, ultimo: () => ultimo, usar: () => usar(actual), mirar,
    // J4 VR: the trigger is a press-and-hold like E and the mobile button (xr.ts starts/cancels it on selectstart/selectend)
    mantener: { empezar: () => { if (actual?.hold) empezarMantener(actual); else if (actual) usar(actual); }, soltar: cancelarMantener },
  };
}
