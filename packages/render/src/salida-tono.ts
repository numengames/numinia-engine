// salida-tono (H12c): the output pass for a new tone curve, linked before it is drawn.
// With a tone curve on, three draws the world into an internal frame buffer and then draws ONE full-screen quad that applies the tone
// mapping and the colour space to the canvas (Renderer._renderOutput, material «outputColorTransform»). Its program is keyed by
// `renderer.toneMapping`: change the curve and the next drawn frame links a new one — measured 1.7-2.2 s inside a frame on software GL
// with the load of a whole page (the biggest single stall of an environment change), and `compileAsync(scene)` never sees it because
// the quad is not in the scene. Here the same quad (same node, so the same program) is built for the NEW curve and handed to
// `compileAsync` ahead of the draw. Cheap: one quad, built once per curve; nothing runs unless the curve changed after loading.
import * as THREE from "three/webgpu";
import { texture, renderOutput } from "three/tsl";

export type OpcionesSalida = {
  renderer: THREE.WebGPURenderer;
  /** renderer.compileAsync keyed the way a frame is drawn (index.ts `compilarComoSeDibuja`). */
  compilar: (o: THREE.Object3D, cam: THREE.Camera) => Promise<unknown>;
};

export function crearSalidaDeTono(o: OpcionesSalida) {
  const { renderer } = o;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let fuente: THREE.RenderTarget | null = null;
  const hechas = new Set<string>();
  let preparadas = 0;
  const vivas: THREE.QuadMesh[] = [];
  return {
    /** Link the output pass for the tone curve and colour space the renderer has NOW. Resolves when linked (or at once if it already was). Never throws. */
    async preparar(): Promise<void> {
      const clave = `${renderer.toneMapping},${renderer.currentColorSpace}`;
      if (hechas.has(clave)) return;
      hechas.add(clave);
      try {
        fuente ??= new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType });
        const mat = new THREE.NodeMaterial();
        mat.name = "outputColorTransform";
        mat.fragmentNode = renderOutput(texture(fuente.texture), renderer.toneMapping, renderer.currentColorSpace);
        const quad = new THREE.QuadMesh(mat);
        vivas.push(quad); // kept: disposing it would release the linked program the real pass is about to share (three caches programs by code, with a use count)
        await o.compilar(quad, cam);
        preparadas++;
      } catch { hechas.delete(clave); /* best effort: it will link on its first draw */ }
    },
    /** For checks: how many curves were prepared ahead. */
    estado() { return { preparadas, curvas: [...hechas] }; },
  };
}
