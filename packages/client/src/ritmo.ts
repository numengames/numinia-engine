// The person's «Pace» setting (controles.ritmo) on a flat screen: how fast the full stick (keys, touch stick, gamepad)
// takes you, as one of four paces of THIS world (its walk `andar` and run `correr`, m/s): stroll = half the walk,
// normal = the walk (the default: exactly as without the setting), jog = half way to the run, run = «Always run». Running
// (Shift, the touch stick's edge) is always the world's run, except under «Always run», where Shift is the way to walk (`ritmoConTecla`). Any of them is asked for as a push no longer than 1 and,
// above the walk, the run flag: the server already allows every speed up to the run, so nobody can go faster with it.
// Pure numbers: no DOM, no view.

export const RITMOS = ["pasear", "normal", "trotar", "correr"] as const;
export type Ritmo = (typeof RITMOS)[number];

/** m/s of a full push at pace `ritmo` in a world that walks at `andar` and runs at `correr`. */
export function ritmoMs(ritmo: string, andar: number, correr: number): number {
  if (ritmo === "pasear") return andar / 2;
  if (ritmo === "trotar") return (andar + correr) / 2;
  if (ritmo === "correr") return correr;
  return andar;
}

export type Empuje = { mx: number; mz: number; correr: boolean };

/** What the Run key (Shift, or the gamepad's left-stick latch) does under the person's pace: with «Always run» (`correr`) it turns round, held it WALKS (the
 * world's walk, a full push); with any other pace it is the run, as ever. Returns the pace to use and whether to run. */
export function ritmoConTecla(ritmo: string, tecla: boolean): { ritmo: string; corriendo: boolean } {
  return ritmo === "correr" && tecla ? { ritmo: "normal", corriendo: false } : { ritmo, corriendo: tecla };
}

/** The push (`mx`, `mz` in -1..1, length ≤ 1) and the run flag the sim needs to move along (`x`, `z`) at the person's
 * pace. `x`, `z`: the raw push (keys may give √2 on a diagonal: its length counts as 1); `corriendo`: Shift held or the
 * touch stick at its edge. */
export function empujeRitmo(x: number, z: number, ritmo: string, corriendo: boolean, andar: number, correr: number): Empuje {
  const m = Math.hypot(x, z);
  if (!(m > 0) || !(andar > 0) || !(correr > 0)) return { mx: 0, mz: 0, correr: false };
  const largo = Math.min(1, m), ux = x / m, uz = z / m;
  if (corriendo) return { mx: ux * largo, mz: uz * largo, correr: true }; // as without the setting: the run flag
  const objetivo = Math.min(correr, largo * ritmoMs(ritmo, andar, correr));
  if (objetivo <= andar) { const k = objetivo / andar; return { mx: ux * k, mz: uz * k, correr: false }; }
  const k = objetivo / correr;
  return { mx: ux * k, mz: uz * k, correr: true };
}

/** The touch stick's curve. `muerta`: the push below which nothing moves (a resting thumb); `andar`: the push at which the pace is reached
 * (past it the stick is already «walking at full speed»); `correr`: the push at which the run is reached (the edge of the stick). */
export const PALANCA = { muerta: 0.1, andar: 0.7, correr: 0.95 } as const;
const suave = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** The speed (m/s) the touch stick asks for at push `d` (0..1): nothing in the dead zone, then in proportion up to the person's pace `ritmo`
 * (m/s) at `PALANCA.andar`, then a smooth ramp to the run (`correr`) at `PALANCA.correr`: no step between walking and running. */
export function velocidadPalanca(d: number, ritmo: number, correr: number): number {
  if (!(d > PALANCA.muerta)) return 0;
  const hasta = Math.min(1, (d - PALANCA.muerta) / (PALANCA.andar - PALANCA.muerta));
  let v = ritmo * hasta;
  if (d > PALANCA.andar && correr > ritmo) v += (correr - ritmo) * suave((d - PALANCA.andar) / (PALANCA.correr - PALANCA.andar));
  return v;
}

/** Like `empujeRitmo`, for the touch stick: the push and run flag for the speed `velocidadPalanca` gives at the stick's push. */
export function empujePalanca(x: number, z: number, ritmo: string, andar: number, correr: number): Empuje {
  const m = Math.hypot(x, z);
  if (!(m > 0) || !(andar > 0) || !(correr > 0)) return { mx: 0, mz: 0, correr: false };
  const v = velocidadPalanca(Math.min(1, m), ritmoMs(ritmo, andar, correr), correr), ux = x / m, uz = z / m;
  if (v <= 0) return { mx: 0, mz: 0, correr: false };
  if (v <= andar) { const k = v / andar; return { mx: ux * k, mz: uz * k, correr: false }; }
  const k = Math.min(1, v / correr);
  return { mx: ux * k, mz: uz * k, correr: true };
}
