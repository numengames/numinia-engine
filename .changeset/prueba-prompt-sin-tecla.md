---
"numinia-engine": patch
---

## 2026-12-05 18:06 · interfaz · El aviso de un botón ya no repite la tecla («E  E: pulsar») ni llama «E:» al botón grande del móvil · hecho
- Qué: la frase de un botón del cable trae su tecla escrita («E: pulsar», la costumbre de `disparadores.json` y de la plantilla Taller). La página ya dibuja la tecla en su propia insignia, así que en el ordenador salía «E  E: pulsar»; en el móvil el botón grande tomaba la primera palabra y se llamaba «E:»; en el visor se leía «Gatillo: E: pulsar»; y quien había cambiado «usar» a otra tecla seguía leyendo «E». Ahora la tecla escrita al principio se quita antes de enseñar la frase: «E  pulsar» en el ordenador, «Pulsar» en el móvil, «Gatillo: pulsar» en el visor, y en inglés «press».
- Cómo: `sinTecla` en `packages/client/src/movil.ts` (solo una letra o un dígito antes de los dos puntos cuentan como tecla: «Nota: …» se queda; una tecla sin nada detrás se queda como está), usada por `promptVisible` y `contextoDe`; el visor (`apps/plaza/xr.ts`) pasa ya por `promptVisible`; «pulsar» suelto se traduce a «press».
- Pruebas: `test/prompt-sin-tecla.test.ts` (3, fallaban antes). Ningún fichero de mundo cambia: los mundos que ya escriben «E: pulsar» se ven bien sin tocarlos.
- Cambio: patch. Rama `prueba/prompt-sin-tecla`.
- Siguiente: nada obligatorio; la documentación del cable puede dejar de recomendar la tecla en la frase.
