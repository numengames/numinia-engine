---
"numinia-engine": minor
---

## 2026-12-05 13:30 · movil · Los temporizadores de repintado dejan de despertar el móvil con la página oculta · hecho
- Qué: nuevo `packages/client/src/cada-visible.ts` (`cadaVisible(fn, ms, { visible, activo })`): como `setInterval`, pero el temporizador se borra mientras `document.hidden` es verdadero (cero despertares) y al volver corre UNA vez y arranca de cero, sin ráfaga ni deriva. Doce temporizadores de puro repintado pasan a usarlo (objetivo, interactuar, contadores, dados, hud-personaje, gemelos, menu-barra, ficha-mundo, menu-ajustes-ui y tres de main.ts: acciones, pantalla completa y cámara). `ping` y `latido` de la sesión, la voz y los de XR siguen igual. Pierna nueva `tools/e2e-piernas/despertares.mjs` que cuenta callbacks por segundo, visible y oculto.
- Números (hoja oculta, 5 s, `tools/e2e-piernas/despertares.mjs`, Chromium sin cabeza): callbacks de temporizador por segundo con la pestaña oculta 157 → 128 (−29/s, los 12 repintados migrados callan; con la pestaña visible 153 → 153); el resto (sonido, rueda, voz, bucles de `main.ts`) sigue a propósito. La prueba falla en `main` y pasa en la rama. 8 pruebas de `test/cada-visible.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/hid1`.
- Siguiente: migrar el resto de los ~46 `setInterval` de la página que solo repintan (los de `movil.ts`, avatar y locomoción son de otras ramas) y los de render.
