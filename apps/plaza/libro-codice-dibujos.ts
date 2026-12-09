// The codex plates' line drawings, 200 × 240, stroke = ink; every plate has the same double frame, a ruler and a figure number.
// The strings are built from constants and a number only (nothing from the world), so they may go in as markup.
import type { Dibujo } from "./libro-codice-datos.ts";

const P = (d: string, c = ""): string => `<path class="lb-codice-f ${c}" d="${d}"/>`;
const C = (x: number, y: number, r: number, c = "", extra = ""): string => `<circle class="lb-codice-f ${c}" cx="${x}" cy="${y}" r="${r}"${extra}/>`;
function radios(cx: number, cy: number, r1: number, r2: number, n: number): string { // n short rays between two radii
  let d = "";
  for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; d += `M${(cx + r1 * Math.cos(a)).toFixed(1)} ${(cy + r1 * Math.sin(a)).toFixed(1)}L${(cx + r2 * Math.cos(a)).toFixed(1)} ${(cy + r2 * Math.sin(a)).toFixed(1)}`; }
  return d;
}
function marco(n: number, dentro: string): string {
  let reg = "M46 190H154";
  for (let x = 46; x <= 154; x += 12) reg += `M${x} 190v-${x % 36 === 10 ? 6 : 3}`;
  return `<svg class="lb-codice-dib" viewBox="0 0 200 240" aria-hidden="true"><rect class="lb-codice-f lb-codice-f1" x="6" y="6" width="188" height="228" rx="6"/><rect class="lb-codice-f lb-codice-f3" x="12" y="12" width="176" height="216" rx="6"/>`
    + `${dentro}${P(reg, "lb-codice-f3")}<text class="lb-codice-num" x="100" y="206" text-anchor="middle">fig. ${n}</text></svg>`;
}
const DIBUJOS: Readonly<Record<Dibujo, (n: number) => string>> = {
  ojo: (n) => marco(n, P("M81 54H119L146 81V119L119 146H81L54 119V81Z", "lb-codice-f1") + C(100, 100, 34, "lb-codice-f1") + C(100, 100, 24) + P(radios(100, 100, 24, 34, 16), "lb-codice-f3")
    + '<circle cx="100" cy="100" r="10" fill="var(--lb-tinta)"/>' + P("M78 84A26 26 0 0 1 94 74", "lb-codice-f3") + P("M100 54V40M86 58l-6-12M114 58l6-12", "lb-codice-f3")),
  disco: (n) => {
    let hatch = "";
    for (let x = 64; x <= 94; x += 6) { const h = Math.sqrt(1600 - (x - 100) * (x - 100)) - 3; hatch += `M${x} ${(100 - h).toFixed(1)}V${(100 + h).toFixed(1)}`; }
    return marco(n, C(100, 100, 46, "lb-codice-f1") + C(100, 100, 40, "lb-codice-f3") + P(radios(100, 100, 40, 46, 36), "lb-codice-f3") + P(hatch, "lb-codice-f3") + P("M100 60V140", "lb-codice-f1") + P("M86 90 72 100 86 110M114 90 128 100 114 110", "lb-codice-f1"));
  },
  frasco: (n) => marco(n, '<rect class="lb-codice-f lb-codice-f1" x="80" y="42" width="40" height="18"/>' + P("M86 42V60M94 42V60M102 42V60M110 42V60", "lb-codice-f3")
    + '<path class="lb-codice-f lb-codice-f1" fill="var(--lb-papel2)" d="M76 60H124V74C142 80 144 90 144 100V160Q144 176 128 176H72Q56 176 56 160V100C56 90 58 80 76 74Z"/>'
    + '<path class="lb-codice-f lb-codice-f3" fill="rgba(20,17,15,.08)" d="M57 114q10-6 21 0t21 0t21 0t22 0V160Q144 176 128 176H72Q56 176 56 160Z"/>'
    + C(80, 140, 2.5, "lb-codice-f3") + C(112, 130, 2.5, "lb-codice-f3") + C(98, 156, 2.5, "lb-codice-f3") + C(120, 150, 2, "lb-codice-f3") + P("M66 92V150M70 168h12M110 168h14", "lb-codice-f3")),
  plaza: (n) => marco(n, C(100, 100, 50, "lb-codice-f1") + C(100, 100, 44, "lb-codice-f3", ' stroke-dasharray="3 4"') + C(100, 100, 12, "lb-codice-f1") + C(100, 100, 7) + '<circle cx="100" cy="100" r="2" fill="var(--lb-tinta)"/>'
    + P("M94 50V14M106 50V14M94 150V166M106 150V166M50 94H12M50 106H12M150 94H188M150 106H188", "lb-codice-f3") + P("M12 178q14-8 28 0t28 0t28 0t28 0t28 0t28 0", "lb-codice-f1")),
  polilla: (n) => {
    const mitad = '<path class="lb-codice-f lb-codice-f1" fill="var(--lb-papel2)" d="M2 94C20 60 62 50 84 64C90 82 70 104 2 108Z"/><path class="lb-codice-f lb-codice-f1" fill="var(--lb-papel2)" d="M2 108C30 108 54 122 56 144C40 156 14 140 2 120Z"/>'
      + P("M6 98 70 66M6 102 80 78M8 114 44 134", "lb-codice-f3") + '<circle class="lb-codice-f" cx="46" cy="86" r="6"/><circle cx="46" cy="86" r="2.5" fill="var(--lb-tinta)"/>' + P("M2 80C6 64 18 54 32 50", "lb-codice-f1");
    return marco(n, `<g transform="translate(100 0)">${mitad}</g><g transform="translate(100 0) scale(-1 1)">${mitad}</g>`
      + '<path class="lb-codice-f lb-codice-f1" fill="rgba(20,17,15,.25)" d="M100 78C94 90 94 130 100 146C106 130 106 90 100 78Z"/>' + C(100, 74, 5, "lb-codice-f1") + P("M100 52V69", "lb-codice-f1") + '<circle cx="100" cy="50" r="2.5" fill="var(--lb-tinta)"/>');
  },
};
export const dibujo = (tipo: Dibujo, n: number): string => DIBUJOS[tipo](n);
