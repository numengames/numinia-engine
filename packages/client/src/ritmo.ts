// The person's «Pace» setting (controles.ritmo) on a flat screen: how fast the full stick (keys, touch stick, gamepad)
// takes you, as one of four paces of THIS world (its walk `andar` and run `correr`, m/s): stroll = half the walk,
// normal = the walk (the default: exactly as without the setting), jog = half way to the run, run = the run. Running
// (Shift, the touch stick's edge) is always the world's run. Any of them is asked for as a push no longer than 1 and,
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
