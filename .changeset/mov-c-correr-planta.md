---
"numinia-engine": patch
---

## 2026-12-05 11:10 · movimiento · Al correr los pies no resbalan · hecho
- Qué: a 6 m/s el pie de apoyo patinaba unos 37 cm por paso (46 cm en el estudio). Ahora ~9 cm. Las piernas dan más pasos (de 2,5 a 3,6 por segundo) y la zancada baja de 2,4 a 1,7 m.
- Cómo: el ritmo del clip de correr se calcula con la velocidad del pie apoyado (`CORRER_PLANTADO` = 3,87 alturas de cadera por segundo, `tools/vrma/medir-paso.mjs`) y no con la del catálogo (7,77, que incluye el despegue de la punta); sigue encontrándose a medio camino con la cadencia humana (`CADENCIA`) y escala con la cadera de cada avatar. No hay otro clip de correr CC0 de zancada más corta en UAL1 ni en UAL2 (solo `Jog_Fwd_Loop` y `Sprint_Loop`), así que no se añade ninguno.
- Consumo: n/d (subagente).
