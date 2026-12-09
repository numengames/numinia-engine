---
"numinia-engine": patch
---

## 2026-12-05 08:33 · movimiento · El cuerpo ya no se deforma al andar: falda entera, rodillas hacia delante · hecho
- Qué: al andar se le quedaban las caderas unidas y perdía la falda (la túnica se quedaba en 0,20 m de ancho, parado 0,51); los brazos salían hacia fuera. Ahora la túnica anda a 0,445 m, los brazos van pegados (40° → 11°) y corriendo las piernas quedan como las dibuja el clip (separación 10° → 5°; el clip solo: 4,7°).
- Cómo: los avatares de la casa son VRM 0.x y su esqueleto normalizado mira a −z (su izquierda es −x). La bajada de cadera con rodillas (`pierna-ik.ts`), los brazos pegados y la inclinación estaban escritos para +z: doblaban las rodillas hacia atrás (rodilla 16 cm detrás de la línea cadera-tobillo, el clip solo: 15 cm delante), empujaban los brazos hacia fuera e inclinaban hacia atrás. Ahora se espejan con el eje del esqueleto (`avatares-vrm.ts`). Además el muslo conserva el giro del clip: antes se giraba ~170° sobre su eje con la pierna estirada (el desplazamiento de la rodilla no tiene dirección ahí).
- Medido: foto de cerca con el avatar por defecto (Nomad), parado/andando/corriendo, antes y después.
- Consumo: n/d (subagente).
