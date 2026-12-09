// Only here so the look of the avatar chooser (avatar.css) is a side chunk: avatar.ts asks for it when it is mounted.
// @ts-expect-error CSS side-effect import: Vite handles it (no type declaration, as for ficha.css and bolsa.css)
import "./avatar.css";
