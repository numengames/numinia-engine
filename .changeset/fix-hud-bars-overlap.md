---
"numinia-engine": patch
---

## 2026-12-04 19:56 · interfaz · las barras del HUD ya no se pisan · hecho
- Qué: la barra de acciones (ahora 7 botones: con Impulso pasa a dos filas) crecía por debajo de la pantalla porque su caja era de alto fijo; las barras apiladas sobre ella (habilidades, acción contextual) usaban separaciones escritas a mano. Ahora cada marco dice detrás de quién se apila (`tras`) y la página mide su alto real (`--sitio-*`); entre 900 y 1299 px la pila va a la derecha para no chocar con el chat; el aviso y el objetivo no pisan la tarjeta del personaje. En el móvil, botón de Impulso propio (56 px) sobre «Saltar». Arreglados además tres CSS que no se aplicaban (un comentario `//` dentro de la plantilla se tragaba la primera regla del panel de avatares, de la pieza de soltar y del tema blanco y negro; un selector roto en `movil.css`). Prueba nueva `test/hud-estatico.test.ts`, solapes a 3 tamaños en `test/marcos.test.ts` y la herramienta `tools/hud-solapes.mjs` (navegador, fuera de las puertas).
- Cambio: patch.
- Siguiente: ver «docs/extender/hud-marcos-apilados.md».
