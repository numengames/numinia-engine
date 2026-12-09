---
"numinia-engine": minor
---

## 2026-12-05 20:52 · interfaz · los paneles flotan, se mueven y se cierran con una X · hecho
- Qué: en el ordenador los paneles de la barra (Frases, Gente, Tú, Bolsa, Avisos, Mapa grande, Teclas y ayuda) ya no
  bloquean el mundo: flotan encima, el mundo de detrás sigue recibiendo clics, y se arrastran por la barra del título a
  cualquier sitio de la pantalla. Cada panel recuerda dónde lo dejaste y vuelve ahí al abrirlo; un doble clic en el título lo
  devuelve al centro; Escape y su tecla lo siguen cerrando. Siempre queda un trozo dentro de la ventana para poder
  agarrarlo. En el móvil siguen siendo una hoja a pantalla completa. El control de cerrar es solo una X en todo el juego
  (paneles, fichas, conversación); la palabra «Cerrar» queda como nombre para lectores de pantalla y agentes y como
  pista al pasar el ratón. Frases pasa a ser una columna estrecha (420 px) en vez de ocupar 1000 px.
- Números: `test/arrastrar.test.ts` (3 pruebas del límite a la ventana); pierna e2e nueva `paneles-flotantes` (no modal,
  clic al mundo, arrastre de (−300, +120) exacto, vuelve a su sitio, doble clic centra, Escape y la X cierran, en el móvil
  sigue modal con X de 44 px): verde con el cambio, roja sin él.
- Consumo: sin medir · claude-opus-5-5.
- Cambio: minor (cambia cómo se ven y se comportan los paneles; ningún formato). Commit: rama `feat/movable-panels`.
- Siguiente: llevar el arrastre a los paneles que no usan `crearDialogo` (Aventuras, Ajustes, el director) si se piden.
