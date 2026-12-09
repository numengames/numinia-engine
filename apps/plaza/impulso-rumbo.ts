// Which way a dash goes: the way the body was last pushed (the stick's world axes of the latest tick that had any), or, if
// the person has not moved yet, straight ahead of the camera. Pure state, no DOM: apps/plaza/main.ts feeds it every tick
// and the dash feature asks for it when the key or the button is pressed. The page only names a direction; the server decides.
import { haciaMundo } from "../../packages/render/src/camara-orbita.ts";

export type Rumbo = { ejes(mx: number, mz: number): void; dar(yawCamara: number): readonly [number, number] };

export function crearRumbo(): Rumbo {
  let ultimo: readonly [number, number] | null = null;
  return {
    ejes(mx, mz) { if (mx !== 0 || mz !== 0) ultimo = [mx, mz]; },
    dar(yawCamara) {
      if (ultimo) return ultimo;
      const [x, z] = haciaMundo(0, -1, yawCamara); // «W»: where the camera looks
      return [Math.round(x * 127), Math.round(z * 127)];
    },
  };
}
