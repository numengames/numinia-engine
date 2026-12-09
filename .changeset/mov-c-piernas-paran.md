---
"numinia-engine": patch
---

## 2026-12-05 09:20 · movimiento · Las piernas paran con el cuerpo · hecho
- Qué: al soltar la tecla, el cuerpo se paraba y las piernas seguían unos 0,15 s más (al correr). Ahora se paran a los ~0,10 s (andando, de 0,11 a 0,09 s).
- Cómo: tu propio cuerpo se dibuja entre dos pasos de la simulación y se mueve en cada fotograma hasta que de verdad para, así que basta con 0,04 s de quietud para llamarlo parada (`PARADA_S.yo`); mientras mantienes una dirección sigue esperando 0,09 s (`PARADA_S.yoMandando`), porque en una inversión de marcha el cuerpo se queda quieto un paso. La página dice si hay dirección mantenida con `mando()`.
- Consumo: n/d (subagente).
