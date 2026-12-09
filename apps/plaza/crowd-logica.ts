// i18n-ok-file: dev-only measurement page, its HUD is in Spanish on purpose (never shown to players)
// Crowd test page (crowd.html): the parts that are plain numbers and text, so they can be tested without a browser.
// URL: crowd.html?n=1000&modo=vat   (modo = full | vat | mix; n = number of robots; backend=webgl2|webgpu; calentar=2&medida=5 seconds)
//  - full: every robot is a real skinned model with its own skeleton (the near-avatar path); capped at FULL_MAX.
//  - vat:  every robot is one instance of a single baked draw call.
//  - mix:  the first MIX_FULL robots are full, the rest are baked (what the plaza does with near and far people).

export type Modo = "full" | "vat" | "mix";
export const MODOS: readonly Modo[] = ["full", "vat", "mix"];
export const TAMANOS: readonly number[] = [50, 200, 1000, 2000]; // the sizes the page is meant to be compared at
export const FULL_MAX = 200; // more skinned robots than this only measures the CPU melting
export const MIX_FULL = 20;
export const N_MAX = 5000;

export type Params = {
  n: number; // robots requested, clamped to 1..N_MAX
  modo: Modo;
  backend: "auto" | "webgl2" | "webgpu";
  calentar: number; // seconds of warm-up before measuring
  medida: number; // seconds measured
  avisos: string[]; // what was corrected, to show on the HUD
};

const num = (v: string | null, def: number, min: number, max: number): number => {
  if (v === null || v.trim() === "") return def;
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : def;
};

export function leerParametros(search: string): Params {
  const q = new URLSearchParams(search);
  const avisos: string[] = [];
  const modoPedido = q.get("modo");
  let modo: Modo = "vat";
  if (modoPedido !== null) {
    if ((MODOS as readonly string[]).includes(modoPedido)) modo = modoPedido as Modo;
    else avisos.push(`modo «${modoPedido}» no existe (hay: ${MODOS.join(", ")}); se usa vat`);
  }
  const pedido = Math.round(num(q.get("n"), 200, 1, N_MAX));
  if (q.get("n") !== null && Number(q.get("n")) !== pedido) avisos.push(`n=${q.get("n")} se queda en ${pedido} (1–${N_MAX})`);
  const be = q.get("backend");
  return {
    n: pedido,
    modo,
    backend: be === "webgl2" || be === "webgpu" ? be : "auto",
    calentar: num(q.get("calentar"), 2, 0, 60),
    medida: num(q.get("medida"), 5, 0.5, 120),
    avisos,
  };
}

/** How many robots of each kind are really drawn (full ones are capped, the cap is reported, never silent). */
export function reparto(modo: Modo, n: number): { completos: number; horneados: number; recortado: boolean } {
  if (modo === "vat") return { completos: 0, horneados: n, recortado: false };
  if (modo === "full") { const c = Math.min(n, FULL_MAX); return { completos: c, horneados: 0, recortado: c < n }; }
  const c = Math.min(n, MIX_FULL);
  return { completos: c, horneados: n - c, recortado: false };
}

export type Resumen = { n: number; media: number; p50: number; p95: number; p99: number; min: number; max: number };

export function resumir(xs: readonly number[]): Resumen | null {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const at = (p: number) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))];
  return { n: v.length, media: v.reduce((a, b) => a + b, 0) / v.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), min: v[0], max: v[v.length - 1] };
}

/** True when the GL renderer string names a CPU rasteriser: the frame times are then NOT a GPU number. */
export const esSoftware = (render: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(render);

export type Medida = {
  modo: Modo; pedidos: number; completos: number; horneados: number; recortado: boolean;
  backend: string; gpu: string; software: boolean;
  fps: number; cuadroMs: Resumen | null; cpuMs: Resumen | null; drawCalls: number; triangulos: number;
  nota: string;
};

const f1 = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? "–" : x.toFixed(1));

/** The HUD text, in Spanish (the page is for people looking at a number to decide). */
export function textoHud(m: { modo: Modo; pedidos: number; completos: number; horneados: number; recortado: boolean; backend: string; software: boolean; fps: number; cuadroMs: Resumen | null; cpuMs: Resumen | null; drawCalls: number; triangulos: number }, avisos: readonly string[] = []): string {
  const l = [
    `multitud · modo ${m.modo} · ${m.pedidos} robots pedidos`,
    `dibujados: ${m.completos} completos + ${m.horneados} horneados${m.recortado ? ` (los completos se recortan a ${FULL_MAX})` : ""}`,
    `${f1(m.fps)} fps · cuadro p50 ${f1(m.cuadroMs?.p50)} ms · p99 ${f1(m.cuadroMs?.p99)} ms`,
    `CPU (actualizar + dibujar) p50 ${f1(m.cpuMs?.p50)} ms · p99 ${f1(m.cpuMs?.p99)} ms`,
    `${m.drawCalls} draw calls · ${m.triangulos} triángulos · ${m.backend}`,
  ];
  if (m.software) l.push("render por software: no es una cifra de GPU");
  for (const a of avisos) l.push(`aviso: ${a}`);
  return l.join("\n");
}
