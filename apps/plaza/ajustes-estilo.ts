// Only here so the look of the inside of «Ajustes» (ajustes.css) is loaded by Vite as its own chunk, after the first frame;
// menu-ajustes-ui.ts asks for it, and under node (the tests) the import fails quietly.
import "./ajustes.css";
