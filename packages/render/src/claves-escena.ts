// claves-escena (H12c): compile the environment BEFORE drawing it.
//
// three keys every lit material of the world by a few scene-wide facts (NodeManager.getCacheKey / getOutputCacheKey in r186):
// the tone mapping, the kind of fog node, whether an environment light exists (and its kind), whether the sun casts a shadow,
// the background. When the environment changes one of them (a sky first appears, the fog is switched on or off, the tone is
// swapped, the baked sky lights the world for the first time...) EVERY material of the world gets a new key, and the next
// drawn frame links all their programs inside the frame: on a GPU without KHR_parallel_shader_compile that blocks the page
// for 0.2-1.4 s (software GL) — the hitch the player sees when a world's environment changes.
//
// This file only DECIDES when that has happened: it reads the scene-wide facts, compares them with the last ones and, when a key
// changed (after the loading screen came down), calls `alCambiar` once with the names of what changed. The page answers with
// the same thing it does for a new light set (render/index.ts `luzCambiada`): link the world for the new state with compileAsync,
// off the frame, and keep the last picture on screen until it is ready (never longer than ESPERA_MAX_MS).
// Values that only move a uniform (a colour, a distance, an intensity, the sun's direction, a day cycle's bake) are NOT keys:
// they never call it, so a day cycle costs nothing here. No three import and no GPU: a test feeds it plain objects.

/** The scene-wide facts three keys a material by. Only kinds and on/off: never a colour or a number. */
export type ClavesEscena = {
  /** renderer.toneMapping (three's constant). */
  tono: number;
  /** scene.fog is a three Fog / FogExp2 ("fog"), a node ("nodo", the atmosphere's gradient) or none. */
  niebla: "fog" | "nodo" | "no";
  /** scene.environment: none, a cube map or a 2D (equirect / PMREM) texture: different nodes, different programs. */
  luzEntorno: "no" | "cubo" | "2d";
  /** The sun's shadow: none, switched off after use, or live (a light with a shadow is a different light node). */
  sombra: "no" | "parada" | "viva";
  /** scene.background: none, a colour or a texture (a texture background draws its own program). */
  fondo: "no" | "color" | "textura";
  /** Is a headset session drawing (an ArrayCamera of two eyes keys apart). */
  xr: boolean;
};

export const CLAVES_VACIAS: ClavesEscena = { tono: 0, niebla: "no", luzEntorno: "no", sombra: "no", fondo: "no", xr: false };

/** One line naming every key, for the log and the meter (a burst of late compiles with a new line = that state changed). */
export function firmaClaves(c: ClavesEscena): string {
  return `tono ${c.tono} · niebla ${c.niebla} · luz ${c.luzEntorno} · sombra ${c.sombra} · fondo ${c.fondo} · xr ${c.xr ? 1 : 0}`;
}

/** The names of the keys that differ (empty = the same state: nothing to link). */
export function clavesQueCambian(antes: ClavesEscena, ahora: ClavesEscena): string[] {
  const out: string[] = [];
  for (const k of Object.keys(CLAVES_VACIAS) as (keyof ClavesEscena)[]) if (antes[k] !== ahora[k]) out.push(`${k}: ${String(antes[k])} → ${String(ahora[k])}`);
  return out;
}

export type OpcionesVigilante = {
  /** Read the scene-wide facts as they are now (cheap: a few property reads). */
  leer: () => ClavesEscena;
  /** A key changed AFTER `listo()`: link the world for the new state now. `motivos` = what changed. */
  alCambiar: (motivos: string[]) => void;
  /** Has the loading screen come down? Before that the state is only followed (the loading work compiles for what it finds). */
  listo: () => boolean;
};

export function crearVigilanteClaves(o: OpcionesVigilante) {
  let ultimas: ClavesEscena = o.leer();
  let activo = true, revisiones = 0, avisos = 0, ultimoMotivo: string[] = [];
  return {
    /** Call it where the environment finished changing something (end of an apply, a file that arrived). Returns what changed. */
    revisar(): string[] {
      revisiones++;
      const ahora = o.leer();
      const cambios = clavesQueCambian(ultimas, ahora);
      if (!cambios.length) return [];
      ultimas = ahora;
      if (!activo || !o.listo()) return [];
      avisos++; ultimoMotivo = cambios;
      try { o.alCambiar(cambios); } catch (e) { console.warn("[claves-escena] al cambiar:", e); }
      return cambios;
    },
    /** For checks and the bench: switch the pre-linking off (the state is still followed) to measure the hitch it removes. */
    activar(si: boolean): void { activo = si; },
    estado() { return { activo, revisiones, avisos, ultimoMotivo: ultimoMotivo.slice(), firma: firmaClaves(ultimas) }; },
  };
}
export type VigilanteClaves = ReturnType<typeof crearVigilanteClaves>;
