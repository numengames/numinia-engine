---
"numinia-engine": minor
---

## 2026-11-28 10:32 · dardos · en tu pared (AR) con gafas: mesa, dardo en la mano y tiro con el brazo; una diana remota de un jugador se juega en la pared · hecho
- Qué: (1) la pared (AR) solo sabía entrar en dianas de duelo; en una diana `remoto` sin `duelo` colgabas la diana y ningún dardo salía de la mano. Ahora `elegirSitioAR` también la toma (después de las de duelo), se juega como v1 sin panel de turnos, el cuarto dardo pide tirada nueva desde la pared y salir de la AR suelta la diana. (2) Con gafas, la pared ya no usa barra de fuerza: una mesita a tu derecha con tres dardos, el gatillo o el pellizco coge uno (se ve en la mano) y al soltarlo en pleno gesto sale con la velocidad de tu mano (cuentas de VR) en un arco con gravedad; un gesto flojo lo deja caer y vuelve a la mesa. El móvil sigue con la barra. (3) Todo aparato con XR dibuja con WebGL2: un Quest Browser nuevo trae `XRGPUBinding` y la página arrancaba en WebGPU, y la AR se cerraba a los 4 ms (medido en una Quest 3S por USB).
- Pruebas: `test/dardos-duelo-ar.test.ts` (elección de diana), `test/dardos-ar-tiro.test.ts` (lectura del gesto y arco) y la pierna `tools/e2e-piernas/dardos-ar-solo.mjs` (IWER, Quest 3, pared a 2,4 m: un dardo flojo que cae y cuatro tiros con el brazo, tirada de tres y una nueva); la pierna falla sin el arreglo.
- Cambio: minor.
- Siguiente: probarlo en la Quest 3S de verdad; afinar la altura de la mesa (hoy 75 cm bajo los ojos) y la forma de coger el dardo de la mesa con la mano.
