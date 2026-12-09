// Only here so the look of the «Gente» panel (gente.css) is loaded by Vite as its own chunk, after the first frame; gente.ts
// asks for it, and under node (the tests) the import fails quietly.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css and interactuar.css)
import "./gente.css";
