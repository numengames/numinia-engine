---
"numinia-engine": patch
---

## 2026-12-08 01:32 · e2e · Las comprobaciones de navegador encuentran el Chromium instalado · hecho
- Qué: `tools/e2e-chrome.mjs` (con sus tipos) resuelve el navegador de todas las comprobaciones y medidores: `CHROME` si está puesto; si no, la revisión más nueva de `chromium_headless_shell-*` (o `chromium-*` para el banco y los retratos) en `$PLAYWRIGHT_BROWSERS_PATH`, la caché compartida del laboratorio y `~/.cache/ms-playwright`; si no hay ninguna, un error que dice el comando exacto para instalar una. Los 95 scripts de `tools/` que fijaban una revisión (1243, 1234, 1248) o buscaban solo en una carpeta la usan ya; nadie tiene que pasar `CHROME=` a mano.
- Números: `test/e2e-chrome.test.ts` (10 pruebas, caché falsa): gana CHROME, revisión más nueva comparada como número, carpeta a medias se salta, empate entre cachés, las dos familias, el error con el comando; y una guarda que falla si un script vuelve a fijar un número de revisión. Sin tocar ningún tiempo de espera.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (herramientas de desarrollo y una prueba; el motor no cambia). Commit: rama `ola/e2efix`.
- Siguiente: ninguno.
