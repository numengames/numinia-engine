---
"numinia-engine": minor
---

## 2026-12-05 09:40 · movimiento · Andar a paso vivo (2 m/s) con un andar real, y «Andar y correr» en Ajustes · hecho
- Qué: andar iba despacio (1,6 m/s, y el bucle de paseo dibujado a ese paso parecía casi un trote). Ahora el andar de la casa es 2 m/s y se dibuja con un clip nuevo, `brioso` (captura de movimiento real, 100STYLE «Rushed», CC BY 4.0, crédito en `activos/animaciones/LICENCIAS.md`): siempre hay un pie en el suelo. El correr no cambia (6 m/s). En Ajustes, el ritmo se llama «Andar y correr», con una explicación y las velocidades de la casa; «Correr siempre» ahora hace que Mayús (o pulsar la palanca del mando) ande en vez de correr; el id `controles.ritmo` y sus cuatro valores no cambian (lo guardado en cada aparato sigue valiendo).
- Cómo: `tools/vrma/bvh-a-vrma.mjs` + `bvh.mjs` (BVH → bucle `.vrma` sin deslizamiento), `tools/vrma/medir-mezcla.mjs` (vuelo y deslizamiento de la mezcla a una velocidad, sin navegador), `medir-paso.mjs` (vuelo por tobillo O punta). `marcha-mezcla.ts`: pasear → brioso → trotar → correr. `ritmoConTecla` en `packages/client/src/ritmo.ts`.
- Números (mezcla a velocidad de andar): antes 1,6 m/s → paso 1,03 m, 94 pasos/min, el pie de apoyo resbala 40 cm por apoyo, rebote de cadera 7,7 cm; ahora 2,0 m/s → paso 0,72 m, 167 pasos/min, resbala 15 cm, rebote 5,5 cm; vuelo 0 % en los dos.
- FORMATO (simulación 8, el cable no cambia): `SPEED` pasa de 1,6 a 2 m/s; la huella de referencia pasa de `fa118f02` a `a6ed6a7b`.
- Consumo: n/d (subagente).
