// Only here so the look of the house frame (marco-casa.css) is loaded by Vite; marco-casa.ts asks for it, and under node
// (the tests) the import fails quietly.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for cerrar.css, interactuar.css and foto.css)
import "./marco-casa.css";
