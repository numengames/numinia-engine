// multitud (A4, part 1): the far people of the plaza drawn BAKED — one instanced draw call for all of them, the walk
// read from a vertex-animation texture (crowd.ts) — instead of one capsule each. Lazy: index.ts imports this file
// only when the policy (multitud-politica.ts) says enough people are not full avatars, so a quiet plaza never pays
// for the model, the bake or the shader. Who is baked is decided elsewhere; this file draws what it is handed.
//
// Contract:
//  - `pedir()` starts the load (once); `lista()` is true when the bake is done. Until then (and if the load fails) the
//    page keeps every far person as a capsule: nobody disappears.
//  - `dibujar(ids, otros, ahora)` writes one instance per id (position, facing from the way they walk, standing
//    still when they do not move). `mostrar()` / `ocultar()` bracket the frame (the group is invisible otherwise, so
//    picking, the map and the footprints never see it, like lotes.ts).
import * as THREE from "three/webgpu";
import { bakeVat, createVatCrowd } from "./crowd.ts";
import type { Bake, Gltf } from "./crowd.ts";
import { nuevaMarcha, seguir } from "./avatares-politica.ts";
import type { Marcha } from "./avatares-politica.ts";

/** Frames per second of the baked walk (far figures: a lower rate halves the texture, the eye does not tell at 30 m). */
export const BAKE_FPS = 15;
/** Below this speed (m/s) a baked figure stands still instead of walking on the spot. */
const ANDA_MS = 0.3;
/** A person's height from the capsule's centre to the feet (index.ts places the capsule at y + 0.85). */
const CENTRO_M = 0.85;

export type EstadoMultitud = "dormida" | "cargando" | "lista" | "fallo";
export type StatsMultitud = { estado: EstadoMultitud; dibujados: number; capacidad: number; cargaMs: number; horneadoMs: number; bytes: number; triangulos: number };

export function crearMultitud(o: { padre: THREE.Object3D; cargar: () => Promise<Gltf>; capacidad: number; clip?: string }) {
  const raiz = new THREE.Group();
  raiz.name = "persona:multitud"; raiz.visible = false; // «persona…»: the census (medidor-vivo.ts) counts it with the people
  o.padre.add(raiz);
  let estado: EstadoMultitud = "dormida";
  let crowd: ReturnType<typeof createVatCrowd> | null = null, bake: Bake | null = null;
  let cargaMs = 0, dibujados = 0, antes = -1;
  const marchas = new Map<number, Marcha>();
  return {
    /** Start loading the model and baking it. Safe to call every frame; does the work once. */
    pedir(): void {
      if (estado !== "dormida") return;
      estado = "cargando";
      const t0 = performance.now();
      o.cargar().then((gltf) => new Promise<void>((fin) => setTimeout(() => { // the bake is one synchronous slice: never in the same task as the download
        bake = bakeVat(gltf, o.clip ?? "Walking", BAKE_FPS);
        crowd = createVatCrowd(bake, o.capacidad);
        crowd.mesh.castShadow = false; crowd.mesh.receiveShadow = false;
        crowd.usar(0);
        raiz.add(crowd.mesh);
        cargaMs = Math.round(performance.now() - t0);
        estado = "lista"; fin();
      }, 0))).catch((e: unknown) => { estado = "fallo"; console.warn(`[multitud] no se pudo preparar la multitud horneada: ${(e as Error)?.message ?? e}`); });
    },
    lista: (): boolean => estado === "lista",
    estado: (): EstadoMultitud => estado,
    /** Write one instance per person in `ids` (a capsule's place is where the person is: x, z, and y + 0.85). */
    dibujar(ids: ReadonlySet<number>, otros: ReadonlyMap<number, THREE.Object3D>, ahora: number): void {
      if (!crowd) return;
      const dt = antes < 0 ? 0 : Math.min(0.25, (ahora - antes) / 1000); antes = ahora;
      let n = 0;
      for (const id of ids) {
        const m = otros.get(id);
        if (!m || n >= o.capacidad) continue;
        let k = marchas.get(id);
        if (!k) { k = nuevaMarcha(); marchas.set(id, k); }
        seguir(k, m.position.x, m.position.z, dt);
        crowd.set(n++, m.position.x, m.position.z, k.rumbo, (id * 0.618034) % 1, m.position.y - CENTRO_M, k.velocidad > ANDA_MS ? 1 : 0);
      }
      if (marchas.size > n + 32) for (const id of marchas.keys()) if (!ids.has(id)) marchas.delete(id); // who is no longer baked
      dibujados = n;
      crowd.usar(n);
      crowd.commit(ahora / 1000);
    },
    /** The group is visible only while the frame is drawn (index.ts brackets it). */
    mostrar(): void { raiz.visible = dibujados > 0; },
    ocultar(): void { raiz.visible = false; },
    stats(): StatsMultitud { return { estado, dibujados, capacidad: o.capacidad, cargaMs, horneadoMs: bake?.ms ?? 0, bytes: bake?.bytes ?? 0, triangulos: bake?.tris ?? 0 }; },
  };
}
export type Multitud = ReturnType<typeof crearMultitud>;
