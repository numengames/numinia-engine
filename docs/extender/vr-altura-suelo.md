# Floor height in VR (J19)

A headset can report a floor that is not where the floor is: on one Quest 3S a standing player's eyes read 1.11 m, a floor
~0.5 m too high. The setting `controles.alturaPieVR` («Altura del suelo en VR»; centimetres, −60…60, step 1, default 0, VR only)
corrects it where the world is placed, so **eyes and hands move together**.

- How: when the session starts and every time the value changes, `packages/render/src/vr.ts` asks the session's own
  `local-floor` space for a shifted copy (`getOffsetReferenceSpace(new XRRigidTransform({ y: -m }))`) and hands it to three
  (`renderer.xr.setReferenceSpace`). A pose in the new space is the old pose minus the offset, so `y = −m` **raises** the view by `m`.
  The shifted space is always made from the unshifted floor, never stacked on a previous shift.
- 0 is today's code path: no shifted space is asked for and nothing is set. Going back to 0 live gives the session its own floor
  back (`setReferenceSpace(null)`); so does the session ending, so a correction never outlives its session.
- A browser without `getOffsetReferenceSpace`: the setting does nothing; nothing breaks.
- The pure part, `packages/render/src/vr-altura.ts`: `acotarOffsetCm` (whole centimetres in range; anything that is not a finite number is 0) and
  `transformDeOffset` (null for 0, else `{ y: −cm/100 }`: what goes into the `XRRigidTransform`).
- It is **not** «Altura en VR» (`controles.alturaVR`, −30…60 cm in steps of 10): that one moves the avatar's rig up and down (for playing
  seated); this one corrects the floor the headset reports. They add.
- Not in the in-VR menu rows (`xr-menu.ts` `AJUSTES_VR`): a 121-step slider is a poor fit for a ray pointer; it is in the settings menu (key O)
  and through `window.__numinia.ajustes.set("controles.alturaPieVR", 10)`.

Checks: `test/vr-altura.test.ts` (helper, setting as data, the view against a fake WebXR) and the IWER leg `tools/e2e-vr.mjs`
(10 cm raises the camera by 0.10 m, 0 brings it back).
