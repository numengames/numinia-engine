// The hologram behind your figure on the sheet «Tú» (ficha.ts): a light beam with faint scan lines, a fan of rays, a stepped plinth and one
// leader line from each equipment slot to the figure (254 x 206 units). Static drawing: no work per frame. The line-art figure
// is the fallback when your avatar has no render (tu-logica.ts retratoDe). Every string here is a constant of this file, so the
// result is safe for innerHTML (nothing of anyone's goes in).

/** The four slots of the kit (one weapon, three relics): side of the figure, row from the top, and the point the leader line ends on. */
export const HUECOS_HOLO = [
  { id: "arma", forma: "arma", idx: 0, lado: "i", fila: 0, a: [101, 96] },
  { id: "reliquia-1", forma: "reliquia", idx: 0, lado: "i", fila: 1, a: [116, 166] },
  { id: "reliquia-2", forma: "reliquia", idx: 1, lado: "d", fila: 0, a: [136, 62] },
  { id: "reliquia-3", forma: "reliquia", idx: 2, lado: "d", fila: 1, a: [154, 96] },
] as const;
export type HuecoHolo = (typeof HUECOS_HOLO)[number];

const oct = (cx: number, cy: number, r: number): string => Array.from({ length: 8 }, (_, k) => { const a = (22.5 + 45 * k) * Math.PI / 180; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
const SCAN = (() => { let d = ""; for (let y = 10; y < 170; y += 4) { const f = (170 - y) / 162; d += `M${(83 - 61 * f).toFixed(1)} ${y}H${(171 + 61 * f).toFixed(1)}`; } return d; })();
const FIGURA = `<g class="fi-fig-cuerpo"><polygon class="fi-capa" points="105,52 149,52 166,132 88,132"/><path class="fi-capa" d="M116 54 108 130M138 54 146 130"/>`
  + `<polygon class="fi-trazo" points="${oct(127, 26, 12)}"/><path class="fi-trazo" d="M123 38v8M131 38v8"/>`
  + `<polygon class="fi-trazo" points="107,50 147,50 143,96 111,96"/><path class="fi-trazo" d="M115 62 127 72 139 62M118 70 127 78 136 70"/>`
  + `<path class="fi-trazo" d="M107 50 98 74 101 96M147 50 156 74 153 96M111 96 113 168H123L127 104 131 168H141L143 96"/></g>`;
const PLINTO = `<path class="fi-plinto" d="M83 170H171V176H83Z"/><path class="fi-fil" d="M87 173H167"/><path class="fi-plinto" d="M63 176H191V190H63Z"/><path class="fi-fil" d="M67 179H187"/>`
  + `<path class="fi-plinto" d="M33 190H221L227 196V206H27V196Z"/>`;

/** `llenos`: the ids of the slots that hold something (their line is solid); `sel`: the slot picked, or "". */
export function dibujoHolo(llenos: ReadonlySet<string>, sel: string): string {
  const lider = HUECOS_HOLO.map((h) => {
    const y = 24 + 70 * h.fila, izq = h.lado === "i", x0 = izq ? 0 : 254, xm = izq ? (h.fila === 0 ? 100 : 72) : (h.fila === 0 ? 196 : 204), on = llenos.has(h.id);
    return `<path class="fi-l${on ? " on" : ""}${h.id === sel ? " sel" : ""}" d="M${x0} ${y}H${xm}L${h.a[0]} ${h.a[1]}"/><circle class="fi-pt${on ? " on" : ""}" cx="${h.a[0]}" cy="${h.a[1]}" r="2"/>`;
  }).join("");
  return `<svg class="fi-fig" viewBox="0 0 254 206" overflow="visible" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">`
    + `<polygon class="fi-haz" points="83,170 171,170 232,8 22,8"/><path class="fi-scan" d="${SCAN}"/>`
    + `<path class="fi-rayo" d="M127 170V6M127 170 66 8M127 170 188 8M127 170 22 52M127 170 232 52"/>${lider}${FIGURA}${PLINTO}</svg>`;
}
