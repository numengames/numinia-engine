// Is the jump control still held? The page tells the sim on every tick it KNOWS the control is up (BTN_JUMP_RELEASED), so
// letting go early cuts the rise and holding jumps full height (sim 5). It only knows for a key or the on-screen button: a
// jump from VR, AR or a pad never says so (those controls give a single press), and flying never does.
// Pure state, no DOM: apps/plaza/main.ts feeds it the events and asks once per tick.

export type SaltoSostenido = {
  /** The jump key went down (`true`) or up (`false`). */
  tecla(abajo: boolean): void;
  /** The on-screen button went down or up (pointer events). */
  boton(abajo: boolean): void;
  /** A jump that came from somewhere that cannot be held (VR, AR, pad): forget what was held. */
  otro(): void;
  /** True on a tick where the control that made the jump is known to be up. */
  soltado(): boolean;
};

export function crearSaltoSostenido(): SaltoSostenido {
  let fuente: "ninguna" | "tecla" | "boton" = "ninguna", teclaAbajo = false, botonAbajo = false;
  return {
    tecla(abajo) { teclaAbajo = abajo; if (abajo) fuente = "tecla"; },
    boton(abajo) { botonAbajo = abajo; if (abajo) fuente = "boton"; },
    otro() { fuente = "ninguna"; },
    soltado() { return fuente === "tecla" ? !teclaAbajo : fuente === "boton" ? !botonAbajo : false; },
  };
}
