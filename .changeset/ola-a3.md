---
"numinia-engine": patch
---

## 2026-12-08 02:58 · crowd · Normales horneadas en la textura de animación de la multitud (A3) · hecho
- Qué: las figuras horneadas de la multitud (VAT, `packages/render/src/crowd.ts`) se iluminaban con las normales de la pose de reposo: al girar o mover un brazo la luz no cambiaba. Ahora el horneado guarda una normal por vértice y por fotograma, deformada por el esqueleto igual que la posición, empaquetada (octaedro, 12+12 bits) en la `w` del texel de posición que antes valía 1 (`vat-normals.ts`); el sombreador la lee junto a la posición, la mezcla entre dos fotogramas, la gira con el rumbo de la figura y se la da a la luz (`normalNode`).
- Números: memoria de la textura sin cambios (robot: 7.214 vértices × 29 fotogramas = 3,63 MiB; una segunda textura float serían 7,25 MiB, una de 8 bits 4,53 MiB); cero lecturas de textura más; error angular del empaquetado < 0,1°; una llamada de dibujo para toda la multitud. Comprobado en un navegador sin pantalla (WebGL2): el sombreador compila sin errores y un robot girado 90° ya no queda a oscuras.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/a3`.
- Siguiente: la página de multitud (A1) usará este módulo; los pesos de morfos no mueven normales (anotado).
