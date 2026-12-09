---
"numinia-engine": minor
---

## 2026-12-04 20:27 · movimiento · Andar se ve andar: sin saltitos, brazos pegados, cabeza quieta, pies en el suelo · hecho
- Qué: a 3 m/s el avatar se dibujaba con el trote a un ritmo que no era el suyo, rebotando 24 cm por paso (la cabeza subía y bajaba como saltando a la comba), con los brazos abiertos y con la suela hundida hasta 9 cm en el suelo (2 cm incluso quieto). Ahora el trote se reproduce al paso real de su pie apoyado (sin patinar), el rebote se reduce al andar (se mantiene al correr), los brazos van 15° más pegados, la cabeza y el cuello conservan su promedio lento en vez del giro rápido del clip, y las suelas no entran en el suelo. Además la página predice las colinas cuando el espacio base está activo y la naturaleza no: antes corregía cada instantánea cuesta arriba (≈317 correcciones por minuto andando, dibujadas como pose de salto) y ahora 0.
- Cómo: `avatares-politica.ts` (`TROTAR_PLANTADO`, `reboteDe`, `levantarSuela`), `avatares-vrm.ts` (`ajustarMarcha`, `suelaMasBaja`, puntos de suela por pie sin skinning), `pideTerrenoElEstado` en el sim. Solo en pies, brazos, cabeza y cadera de los clips de marcha; nada en la simulación ni en la huella. Medida de los clips: `tools/vrma/medir-paso.mjs`.
- Límites: sigue siendo un trote suave, no un paseo: faltan un clip de andar rápido (CC0) o bajar la velocidad de andar.
