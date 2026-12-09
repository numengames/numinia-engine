---
"numinia-engine": patch
---

## 2026-12-08 15:45 · pruebas · La pierna menu-vr cabe otra vez en los 120 s de la batería: partida en cuatro · hecho
- Qué: la pierna de navegador del reloj y el menú de VR (`menu-vr.mjs`) ya no cabía en el tope de 120 s de la batería (76 pasos bien y la mataba el reloj con la máquina cargada). Ahora son cuatro piernas que comparten la preparación (`tools/e2e-menu-vr-comun.mjs`): `menu-vr` (aviso, ayuda, reloj, menú, «Gente», «Ir a su lado», B, «Construir»), `menu-vr-reloj` (poses del reloj de la v11, Y, salir y volver a entrar), `menu-vr-chat` (frases, ritmo, teclado y dictado) y `menu-vr-cerca` («Lo cercano» y el minimapa). Ninguna espera ni tope se ha subido; cada paso imprime ahora su segundo, así una pierna cortada por el tope dice dónde se quedó.
- Cómo: las ventanas bajan a 480×300 (A) y 240×160 (B) — el coste de un fotograma por software va con sus píxeles y un rayo + gatillo pasaba de varios segundos a uno—, B solo se abre donde hace falta, y escribir «Hola desde VR» es un solo evento de entrada y no trece teclas. Dos carreras que la pierna larga tapaba con su lentitud, ahora esperadas por su condición: la lista «Lo cercano» lee los marcadores del mapa, que se paran mientras la VR está encendida, así que A debe ver a B en su mapa antes de entrar; y la pose de la cabeza es nula hasta que arranca la sesión.
- Números: 12 pasadas de 12 en verde (3 por pierna), con la máquina a loadavg 8–13: menu-vr 44–51 s, menu-vr-reloj 24–28 s, menu-vr-chat 46–49 s, menu-vr-cerca 42–48 s (antes: cortada a los 120 s con loadavg 11).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/leg6`.
- Siguiente: el mapa de la página no se actualiza mientras dura la VR (`apps/plaza/mapa.ts`, el reloj «hidden in XR»), así que «Lo cercano» en VR enseña lo que había al entrar; si debe seguir al mundo es una decisión de producto, no de esta rama.
