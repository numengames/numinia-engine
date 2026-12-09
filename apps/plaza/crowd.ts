// i18n-ok-file: dev-only measurement page, its HUD is in Spanish on purpose (never shown to players)
// Dev-only test page of the crowd (crowd.html, A1): N robots drawn "full" (real skinned models, one skeleton each) or
// "vat" (animation baked in a texture, ONE draw call for all) or "mix" (the first 20 full, the rest baked), with a HUD
// and an automatic measurement (warm-up + measured seconds) left in globalThis.__crowd.result.
// URL: n=50|200|1000|2000  modo=full|vat|mix  backend=webgl2|webgpu  calentar=2  medida=5 (see crowd-logica.ts).
// Frame times are wall-clock times between two drawn frames, CPU ms is the time of "move the robots + render()".
// Headless they come from a software renderer: the result says so (`software`), and they are not a GPU number.
import * as THREE from "three/webgpu";
import { loadModel, bakeVat, createVatCrowd, createFullCrowd, placement } from "../../packages/render/src/crowd.ts";
import { leerParametros, reparto, resumir, esSoftware, textoHud } from "./crowd-logica.ts";
import type { Medida } from "./crowd-logica.ts";

const params = leerParametros(location.search);
const hud = document.getElementById("hud")!;
const estado: { listo: boolean; error?: string } = { listo: false };
const errores: string[] = [];
const crowd: { estado: typeof estado; params: typeof params; errores: string[]; result: Medida | null } = { estado, params, errores, result: null };
(globalThis as unknown as { __crowd: typeof crowd }).__crowd = crowd;

// shader and pipeline errors reach the console (three logs them there): keep them, so a check can read them
const consolaError = console.error.bind(console);
console.error = (...a: unknown[]) => { errores.push(a.map(String).join(" ").slice(0, 400)); consolaError(...a); };
addEventListener("error", (e) => errores.push(String(e.message)));
addEventListener("unhandledrejection", (e) => errores.push(String(e.reason)));

async function iniciar(): Promise<void> {
  const { completos, horneados, recortado } = reparto(params.modo, params.n);
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: params.backend === "webgl2", powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  const be = renderer.backend as unknown as { isWebGPUBackend?: boolean; gl?: WebGL2RenderingContext };
  const backend = be.isWebGPUBackend ? "WebGPU" : "WebGL2";
  let gpu = backend;
  if (be.gl) { const e = be.gl.getExtension("WEBGL_debug_renderer_info"); gpu = String(be.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : be.gl.RENDERER)); }
  const software = esSoftware(gpu);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d3138);
  scene.add(new THREE.HemisphereLight(0xf9ebdc, 0x2f4a4f, 2.2));
  const sol = new THREE.DirectionalLight(0xffffff, 1.6);
  sol.position.set(6, 12, 4);
  scene.add(sol);
  const R = 1.2 * Math.sqrt(params.n + 4); // the outermost robot's ring (see placement())
  scene.add(new THREE.Mesh(new THREE.CircleGeometry(R + 6, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertNodeMaterial({ color: 0x3c5a55 })));
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 800);
  camera.position.set(0, R * 0.9 + 4, R * 1.15 + 7); // fixed: the same view in every mode, so only the cost changes
  camera.lookAt(0, 0.8, 0);

  const gltf = await loadModel(new URL("../../activos/robot/RobotExpressive.glb", import.meta.url).href);
  const bake = bakeVat(gltf, "Walking");
  const full = completos > 0 ? createFullCrowd(gltf, bake, completos) : null;
  const vat = horneados > 0 ? createVatCrowd(bake, horneados) : null;
  if (full) scene.add(full.group);
  if (vat) scene.add(vat.mesh);

  const cuadros: number[] = [], cpu: number[] = [];
  let ultimo = 0, calls = 0, tris = 0, t0 = -1, medidaFin = false, vistos = 0;
  const base = { modo: params.modo, pedidos: params.n, completos, horneados, recortado, backend, software };
  const pintar = (fps: number) => {
    hud.textContent = textoHud({ ...base, fps, cuadroMs: resumir(cuadros), cpuMs: resumir(cpu), drawCalls: calls, triangulos: tris }, [...params.avisos, ...(errores.length ? [`${errores.length} error(es) en la consola`] : [])]);
  };

  renderer.setAnimationLoop((ahora: number) => {
    if (t0 < 0) t0 = ahora;
    const t = (ahora - t0) / 1000;
    const a = performance.now();
    for (let i = 0; i < completos; i++) { const p = placement(i, t); full!.set(i, p.x, p.z, p.yaw, p.phase, t); }
    if (vat) { for (let j = 0; j < horneados; j++) { const p = placement(completos + j, t); vat.set(j, p.x, p.z, p.yaw, p.phase); } vat.commit(t); }
    renderer.render(scene, camera);
    const b = performance.now();
    calls = renderer.info.render.drawCalls; tris = renderer.info.render.triangles;
    if (t >= params.calentar && !medidaFin) {
      if (ultimo > 0) cuadros.push(ahora - ultimo);
      cpu.push(b - a);
      if (t >= params.calentar + params.medida) {
        medidaFin = true;
        const cu = resumir(cuadros);
        crowd.result = {
          ...base, gpu, fps: cu && cu.media > 0 ? 1000 / cu.media : 0, cuadroMs: cu, cpuMs: resumir(cpu), drawCalls: calls, triangulos: tris,
          nota: software ? "software renderer, not a GPU number" : "renderer not recognised as software (a masked renderer string cannot be told apart): a GPU number only on real hardware",
        };
        pintar(crowd.result.fps);
      }
    }
    ultimo = ahora;
    if (++vistos % 15 === 0 && !medidaFin) pintar(cuadros.length ? 1000 / (cuadros.reduce((x, y) => x + y, 0) / cuadros.length) : 0);
  });
  estado.listo = true;
}

iniciar().catch((e) => { estado.error = String((e as Error)?.stack ?? e); errores.push(estado.error); hud.textContent = `error: ${estado.error}`; });
