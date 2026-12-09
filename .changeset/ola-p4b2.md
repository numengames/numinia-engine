---
"numinia-engine": minor
---

## 2026-12-08 06:50 · agentes · Una IA tiene su propia ficha en la lista de cosas del mundo (P4b, parte 2) · hecho
- Qué: cada IA del mundo (habitante, IA de una organización, agente de fuera) sale ahora en `cards()` con su nombre (el que le da el servidor, con « · IA»), que es una IA (siempre, lo primero), la clase de su modelo (nunca su nombre) y lo que puede hacer, en español e inglés, por el mismo camino de `state.card` que usa cualquier función. La frase la escribe el servidor solo con palabras cerradas: el nombre que da el mundo queda como dato. La ficha no tiene lugar propio (su marcador es el de la persona), y el marcador de la IA en el mapa lleva esas palabras como detalle. Pieza nueva del contrato: `Card.en` (inglés de la descripción).
- Números: 7 pruebas nuevas (`test/ia-ficha.test.ts`) y una pierna de navegador propia (`tools/e2e-piernas/ia-ficha.mjs`, con su servidor y el servicio de habitantes: Lía en una página real). Huella de la sim sin cambios; sin mensajes nuevos (3 campos de texto al final del estado `ia`, versión 5).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/p4b2`.
- Siguiente: P4b parte 3 (permiso por rol, H3) y la guía determinista de Alma. La lista «Lo cercano» (V4) aún no está en esta rama: cuando se junte, la fila de la IA ya trae su detalle.
