---
"numinia-engine": minor
---

## 2026-12-04 19:38 · carga · La pantalla de carga gemela: el nombre del mundo y su portada, en el primer cuadro · hecho
- Qué: la pantalla de carga de la luna lleva, bajo «Cargando», el nombre del mundo (`.c-nombre`, Georgia 20 px) y, detrás de todo, la portada del mundo a pantalla completa, desenfocada y oscurecida (`.c-fondo`). Es el mismo cuadro que una web puede pintar antes de saltar al mundo en la misma pestaña, así que el ojo no ve el salto. Sin nombre la línea se oculta; sin portada queda el color liso de siempre. La malla del espacio base (`eb`) y el movimiento reducido no cambian; el tema blanco y negro oculta la portada.
- Cómo: el servidor de la página escribe el nombre (escapado) y la portada (ruta del propio servidor o https, solo caracteres seguros para CSS) en `index.html` al servirlo, junto a un `preload` y un `<style id="carga-gemela">`; así ambos están en el primer pintado, antes de cualquier script. Un mundo con imagen de carga propia (ficha `carga`) la conserva y no recibe la portada. `main.ts` rellena el nombre si la página llegó sin él.
- Números: `test/carga-gemela.test.ts` (escapado, URLs, respaldo, bytes servidos y ETag).
- Cambio: minor.
- Siguiente: probarlo en móvil y en gafas.
