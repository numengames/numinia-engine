# The wrist menu in AR, and changing between the flat page, AR and VR

One watch and one menu serve both immersive sessions (2026-12-01). There is no second menu.

- **Where it lives.** `packages/render/src/muneca.ts` (watch), `menu-invocado.ts` (panel), `vr.ts` (owner). In an AR session on a headset
  `vr.update` calls `actualizarAR()`: same wrist gesture, either wrist (`manoMenu`), same panel, same Y / B keys. On a phone (no tracked
  hands or controllers) it does nothing, and with the watch hidden and the menu closed it measures one wrist per frame, like VR.
- **A press on the menu is not the world's.** `ar.ts` asks `vr.apuntaAlMenu(lado)` on `selectstart`; if that hand's ray is on the watch or
  the panel, the press never places the plaza and never reaches a minigame (a dart does not fly because you pressed «Ir a VR»).
- **The header.** `Salir de VR` / `Salir de AR` (the session you are in) and `Ir a AR` / `Ir a VR` (the other one, only drawn when this
  device can enter it: `createVR({ otroXR })`). Names come from `textoSalir` / `textoCambiar` in `menu-vr.ts`; zone ids `ID_SALIR`, `ID_CAMBIAR`.
- **The change.** `xr-cambio.ts` (pure, tested in `test/xr-cambio.test.ts`): end the current session, wait until it is really over, request the
  other one in the same press. A browser may refuse the request (immersive sessions need a user activation; an XR `select` counts in Chromium,
  which keeps a transient activation for about 5 s). If refused, the change stays **pending** and the page shows a big flat button
  («Entrar en VR/AR», `main.ts`) whose click is the activation.
- **Without a gesture** (AGENTS.md, accessible path): `view.xr.cambiar("vr" | "ar" | "plano")`, `view.xr.pendiente`, `view.xr.reanudar()`
  (reachable as `__numinia.view.xr`); the page's own `#ar` / `#vr` buttons are unchanged.
- **Check.** `tools/e2e-piernas/menu-ar.mjs` (IWER, own ports 8851 / 5451): watch in AR, menu, header, AR→VR, VR→AR, «Salir de AR», and `view.xr.cambiar`.
