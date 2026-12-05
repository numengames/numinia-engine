---
"numinia-engine": patch
---

## 2026-12-04 13:28 · avatares · El avatar por defecto ya no sale como una silueta negra · hecho
- Qué: el avatar de la casa (el Nomad) se veía casi negro, y en un mundo con poca luz ambiente y el jugador a la sombra, negro del todo (0/255). Dos causas, dos arreglos. (1) Los datos: su textura tenía mediana 38/255; `tools/aclarar-avatar.ts` la sube con una curva gamma 0,577 sobre sRGB (mediana 85, alfa intacto, WebP calidad 92; 205.228 → 220.872 B) y `test/avatares-material.test.ts` impide que el avatar por defecto vuelva a ser tan oscuro. (2) La luz: todo avatar pasa a Lambert con una autoluz del 50 % de su propio color y su mismo mapa (`packages/render/src/avatar-material.ts`); en el mundo de prueba el avatar a la sombra pasa de 0 a 33/255 de mediana. La conversión a Lambert ya era fiel (color y mapa sRGB intactos): ahora lo comprueba una prueba.
- Cómo: sin textura nueva, sin llamada de dibujo nueva; una lectura más (en caché) de la misma textura por píxel de avatar (12 avatares como mucho en móvil).
- Números: capturas antes/después en la plaza y en dos mundos, PC y móvil (en el cuerpo del PR). Mediana de los píxeles del avatar en el mundo oscuro: 0 → 22 (autoluz 0,35) → 33 (0,5, la elegida).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `fix/default-avatar-too-dark`.
- Siguiente: regenerar los retratos de la rueda (`tools/retratos.mjs`, necesita GPU) con la textura aclarada; probarlo en gafas.
