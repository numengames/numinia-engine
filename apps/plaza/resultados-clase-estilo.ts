// H2: only here so the look of the class results panel (resultados-clase.css) is a lazy chunk: resultados-clase.ts asks for it when the panel is first opened.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for evaluacion.css)
import "./resultados-clase.css";
