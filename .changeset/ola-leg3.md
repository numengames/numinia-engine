---
"numinia-engine": patch
---

## 2026-12-08 06:49 · constructor · Escape cierra el cajón del constructor aunque «Lo cercano» exista · hecho
- Qué: con el modo construir abierto, Escape no cerraba el cajón (ni salía del modo): `hayAlgoAbierto` contaba como «algo abierto en pantalla» el botón de cerrar de la lista «Lo cercano» cerrada, que vive recortada a 1 px (`.solo-lector`) solo para lectores de pantalla. Ahora lo que está dentro de `.solo-lector` no cuenta; con la lista abierta (`.panel-cercanos`) sigue mandando ella. La pierna `constructor.mjs` ya no se rompía en «un solo cajón abierto a la vez»: el producto estaba roto, la pierna no.
- Números: 1 prueba nueva (`test/cerrar.test.ts`); pierna `constructor.mjs` repetida 3 veces; huella de la sim sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/leg3`.
- Siguiente: ninguno.
