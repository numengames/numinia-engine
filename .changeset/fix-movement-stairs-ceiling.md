---
"numinia-engine": patch
---

## 2026-12-04 08:23 · movimiento · Escaleras normales, techos y paredes: el cuerpo ya no se clava ni atraviesa · hecho
- Qué: las escaleras de peldaño normal (20-30 cm de alto, 25-50 cm de fondo) se suben siempre, andando o corriendo y empieces donde empieces; antes te quedabas parado abajo según el punto de partida. Un salto o un doble salto se para en el techo y ya no lo atraviesa para dejarte de pie encima (ni con cajas ni con modelos); volando, el techo para la subida y el suelo la bajada. Al andar contra una pared llegas a tocarla, sin el hueco de 7-20 cm de antes.
- Cómo: el suelo se busca bajo toda la planta del cuerpo (el mismo cuadrado que choca), no solo bajo su centro; en un modelo 3D, las esquinas solo cuentan un peldaño plano de 12 cm o más, para que en las colinas los pies sigan sobre el terreno bajo el centro. Un paso que choca avanza hasta tocar lo que tiene delante (seis mitades). Al subir, la cabeza busca el techo.
- Números: `test/escalones-techo.test.ts` 5 pruebas (6 escaleras × cajas/malla × andar/correr × 8 puntos de partida; techos a 1,8, 2,3 y 2,8 m; vuelo; pared) en rojo antes y en verde después. Huella de referencia sin cambios (la plaza plana no mira la geometría). 200 cuerpos sobre el terreno con relieve: mediana 0,32 → 0,45 ms por tic.
- Consumo: sin medir · Opus 5.5.
- Cambio: patch. Commit: rama `fix/movement-stairs-ceiling`, PR #388.
- Siguiente: probar la escalera de un mundo con modelo GLB en el navegador y en las gafas.
