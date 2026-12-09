---
"numinia-engine": minor
---

## 2026-12-01 10:43 · XR · the wrist menu also opens in AR; «Ir a VR» / «Ir a AR» / «Salir» in one place · hecho
- Qué: el reloj de muñeca y el menú de VR salen ahora también dentro de una sesión de AR con gafas (cualquiera de las dos muñecas, mismas teclas Y/B), con la misma pieza, sin menú nuevo. La cabecera dice «Salir de AR» e «Ir a VR» (en VR: «Salir de VR» e «Ir a AR»); «Ir a …» cierra la sesión y pide la otra en la misma pulsación (`xr-cambio.ts`); si el navegador la rechaza, queda pendiente y la página enseña un botón grande «Entrar en VR/AR». Una pulsación sobre el menú no coloca la plaza ni dispara un dardo. Sin gesto: `view.xr.cambiar("vr" | "ar" | "plano")`. En el móvil no cambia nada (sin muñeca).
- Pruebas: `test/xr-cambio.test.ts` (6) y la pierna `tools/e2e-piernas/menu-ar.mjs` (IWER: reloj en AR, menú, AR→VR, VR→AR, salir, cambiar sin gesto).
- Cambio: minor.
- Siguiente: probarlo en la Quest 3S de verdad (¿la Quest acepta pedir la otra sesión desde el `select` de «Ir a …»?).
