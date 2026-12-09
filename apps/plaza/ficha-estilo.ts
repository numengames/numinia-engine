// Only here so the look of the sheet «Tú» (ficha.css) is a side chunk: ficha.ts asks for it when it is mounted.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for bolsa.css and cerrar.css)
import "./ficha.css";
