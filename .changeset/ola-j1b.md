---
"numinia-engine": minor
---

## 2026-12-05 22:48 · render · Los nombres y bocadillos se posan en la cabeza real de cada VRM · hecho
- Qué: el nombre, el bocadillo y el rótulo de gesto de cada persona ya no flotan a una altura fija (la de la cápsula): se posan justo sobre la cabeza del modelo que esa persona lleva, pequeño o alto, y vuelven a la cápsula mientras lleva una cápsula.
- Cómo: la página entrega a `nombres.setTop` la función `crearAlturaDePlaca` (`packages/render/src/cabeza-placa.ts`), que lee la cabeza ya medida de `avatares.cabeza` (se mide una vez por copia de modelo y se guarda) con UN punto reutilizado: sin basura por fotograma. `view.cabezaDe(t)` y `nameTags()[].y` quedan para comprobaciones.
- Números: `test/cabeza-placa.test.ts` (3 pruebas: tres alturas de modelo, cápsula de reserva, un punto reutilizado, la cabeza que se mueve); pierna de navegador `tools/e2e-piernas/nombres-cabeza.mjs` (tres personas con tres modelos distintos y un observador: cada placa a 0–0,3 m sobre su cabeza medida, y las tres cabezas a alturas distintas). Sin cambio de formato ni de huella.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j1b`.
- Siguiente: ninguno.
