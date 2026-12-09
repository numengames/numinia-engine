// Only here so the look of the inside of «Ajustes» (ajustes.css) is loaded by Vite as its own chunk, after the first frame;
// menu-ajustes-ui.ts asks for it, and under node (the tests) the import fails quietly.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for gente-estilo.ts)
import "./ajustes.css";
