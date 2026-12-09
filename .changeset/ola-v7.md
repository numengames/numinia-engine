---
"numinia-engine": minor
---

## 2026-12-05 19:40 · accesibilidad · V7: modo sentado en VR y un solo limitador de destellos por pantalla · hecho
- Qué: (1) «Modo sentado en VR» (`controles.sentadoVR`, apagado por defecto, solo con VR, también en el menú de VR): mide la altura de la cabeza sobre el suelo durante 30 fotogramas (mediana), sube la vista hasta unos ojos de pie de 1,6 m (tope 0,6 m) y lo hace con suavidad (0,5 m/s); sin suelo no sube nada; «Altura en VR» se suma encima. (2) El limitador de destellos (≤ 3 por segundo) pasa a ser uno por pantalla (`destellosDePantalla()`): el destello del golpe de `lucha` y el flash blanco de la foto lo piden, así que juntos no pasan de 3. (3) El botón sí/no del menú de VR ya se pinta como botón (antes salía con − y +). Ya estaban antes: «menos movimiento» y «alto contraste» desde el sistema antes del primer cuadro, y el limitador puro.
- Números: 7 pruebas nuevas en `test/sentado-politica.test.ts` (altura, mediana, sin suelo, suavizado), 3 en `test/destellos.test.ts` (limitador compartido, «menos movimiento» no cuenta) y 1 en `test/vr-mano-menu.test.ts` (el ajuste). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (un ajuste nuevo, apagado por defecto). Commit: rama `ola/v7`.
- Siguiente: no hay sacudida ni balanceo de cámara en el motor, así que nada más que recortar; falta probar el modo sentado en un visor real (V2) y una altura de vista para el escritorio.
