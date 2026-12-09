# The nearby list (V4): an HTML list of what is around you

A real HTML list of the people, AIs, characters and things around you, for screen readers, keyboards and phones.
It is the accessible twin of what the world draws: «Ana (Person), 5 m away, on your left» with real buttons.

- **Source: the map's markers** (`mapa.marcadores()`): people this page receives (the area of interest already chose them),
  every card with `at` (`state.card`, the data agents read), quest objectives and a world's points. No second source, no
  request to the server. A kind an adventure registers with `mapa.registrar(id, { nombre, enLista: false })` is left out; a new
  card role added with `mapa.rol(role, tipo)` shows up by itself.
- **What is listed** (`packages/client/src/cercanos-lista.ts`, pure and tested): at most `CERCANOS_MAX` = 40; kinds drawn with
  `orden ≥ 70` (people, AIs, characters, quests, points of a world) are chosen before plain objects, then by distance; the rows
  come back nearest first. You are never listed; the destination marker is skipped (its twin is the real thing).
- **Each row**: name, kind, distance and side for whoever faces the camera («delante», «a tu izquierda», «aquí mismo» under
  1.5 m), and its buttons: «Saludar» (people and AIs; the same door as «Gente»: turns to them and makes the house wave) and
  «Marcar destino» (`aria-pressed`; again clears it).
- **Where it lives** (`apps/plaza/cercanos.ts`): `<section id="cercanos">` at the end of `<body>`, invisible to sight
  (`.solo-lector`) but in the reading order. Its buttons are out of the Tab order (`tabindex=-1`, a screen reader's own keys still
  reach them) until the list is opened, so a keyboard user does not cross 80 invisible stops.
- **Open it**: key **T** (Keymap `cercanos`, rebindable in Settings → Controls) or the bar's «Lo cercano» button
  (`aria-expanded`, `aria-controls="cercanos"`). It becomes a panel on the left; focus goes to the first row; ↑ ↓ move between rows,
  ← → between the buttons of a row, Tab works too; Escape (or the key, or the button again) closes it and gives the focus back.
  It is not a modal dialog: the world stays reachable. Y (the default key; T is the dash) is ignored while typing and while building.
- **Phones stay cool**: it looks again once a second, only while the tab is visible and not inside a headset; it rewrites the DOM only
  when what it says changed (same signature = no write, measured by the e2e leg: 0 mutations in 3 s of a still world); rows are
  updated in place and never reordered or removed under the focus.
- **For checks and agents**: `__numinia.cercanos.lista()` (the rows), `.abrir()`, `.cerrar()`, `.abierto()`.
- **Untrusted text**: every name goes in with `textContent`.
- **Not here yet**: in VR the HTML is not drawn (the wrist map lists the same markers); V5 (spoken questions) and V14 (companion
  page) will read the same rows. Importance is the kind's `orden`, not the card's `importance` (the marker does not carry it).
- Tests: `test/cercanos-lista.test.ts`; browser: `tools/e2e-piernas/cercanos.mjs`.
