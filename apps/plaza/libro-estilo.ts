// Only here so the look of the traveller's book (libro.css) and its serif faces are a lazy chunk: libro-vista.ts asks for it, and under
// node (the tests) the import fails quietly. The faces are declared with the css (Alegreya is only used inside the book).
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for evaluacion.css, interactuar.css and foto.css)
import "./libro.css";
