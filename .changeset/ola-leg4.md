---
"numinia-engine": patch
---

## 2026-12-08 07:47 · vr · Las piernas de VR en rojo eran de la prueba, no del producto · hecho
- Qué: las pruebas de navegador `e2e-vr` (altura del suelo) y `voz-vr` (voz con una persona en gafas) llevaban rojas desde la junta; la causa estaba en las pruebas, no en el motor. El emulador de gafas (iwer 2.7.0) ignora `getOffsetReferenceSpace`: la prueba le daba el espacio desplazado 10 cm y la vista no subía (el producto sí lo pide bien). `voz-vr` esperaba que el micrófono se abriera solo al entrar en VR, algo que la privacidad (keymap v1) quitó a propósito; ahora comprueba que NO se abre y lo abre por la fila «Micrófono» del menú de muñeca. Y con páginas de 1400×900 el render por software dejaba la página bloqueada ~27 s al entrar en VR (perfil CDP: todo en llamadas GL síncronas), más que la espera de 25 s; con páginas pequeñas son ~2 s. Además `turnsOpposite` de `e2e-vr` ya no compara la distancia de dos caminatas de 1,2 s (bajo carga una llegaba a 4,3 m y la otra a 1,1 m, o a 0 m, con la misma dirección) sino su dirección, y cada empujón del stick espera a que el giro o el paso ocurra en vez de un pulso fijo de 220 ms que a 2 fps cae entre dos fotogramas.
- Números: `e2e-vr`: altura del ojo 1,6 → 1,7 → 1,6 con +10 cm (antes 1,6/1,6/1,6); `voz-vr`: bloqueo al entrar en VR 27 s → ~2 s, vuelta de 171–234 s a 91 s. No se ha subido ningún tiempo de espera ni tocado ninguna altura de cámara o avatar.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo pruebas y su README; el motor, el servidor y la huella no cambian). Commit: rama `ola/leg4`.
- Siguiente: si iwer corrige `getOffsetReferenceSpace`, el apaño de `e2e-vr` deja de actuar solo (comprueba antes si el desplazamiento sale NaN). La fila «Micrófono» en VR se prueba por `voz.alternar()`, no pulsando el panel con el mando.
