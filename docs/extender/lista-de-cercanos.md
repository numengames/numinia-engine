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
- **In VR (J13a)**: the HTML is not drawn, so the wrist menu's ninth row, «Lo cercano», carries the same rows (`filasCercanas` over the same
  markers; `apps/plaza/cerca-vr-logica.ts` + `xr-menu.ts`). Each row has a «Ver» button (ray, pinch or fingertip); it shows the thing's
  card as words in 3D (name, kind, distance and side, what its `state.card` says, or the marker's own sentence for an AI) with a «Volver»
  button, and says it through the page's announcements. Without a gesture: `__numinia.menuVR.cerca.filas()`, `.elegir(id | null)`,
  `.elegida()`. The panel grew from 8 to 9 rows (1440 × 972).
  **Minimap (J13b).** The first row of «Lo cercano» is «Minimapa»: its «Ver» opens the card view with the computer's minimap drawn on the left
  (`packages/render/src/menu-mini.ts`; the numbers come from `apps/plaza/minimapa-vr-logica.ts`, which reuses `proyectar`, `anguloFlecha`,
  `anguloBorde` and `puntoNorte` of `packages/client/src/mapa.ts` over the same markers and kind shapes/colours): you are the arrow at the centre,
  north up or turning with the camera as the computer's setting `interfaz.minimapaGira` says, the zoom radius is the computer's too, and a kind that
  points the way (destination, objectives) is pinned to the rim as an arrow when out of range. «Anterior» / «Siguiente» step through the list
  (nearest first, round and round) and the chosen thing is ringed and drawn on top, pinned to the rim if it is farther than the map reaches; its
  sentence is the same as in the list. Everything is rounded to whole px and degrees, so the panel repaints only when what it says changes. Without a
  gesture: `__numinia.menuVR.cerca.mini()` (the markers in map px), `.mapa(true|false)` and `.paso(1|-1)`. The panel keeps its 1440 × 972 canvas.
- **The data follows the world inside VR (J13c).** The map's clock (`apps/plaza/mapa.ts`, one look = `vueltaDelMapa` in `packages/client/src/mapa.ts`) keeps reading where you are, the markers and the destination while a headset (or AR) is on; only its 2D drawing stays stopped (and a hidden tab does neither). So these rows and the panel's minimap follow a person who walks. The panel itself repaints only while it is open on this section (≤ 10 Hz) and only when its rounded numbers change. Tests: `test/mapa-reloj-xr.test.ts`; browser: `menu-vr-cerca` (a person walks away while you are in VR).
- **…but it is read only while someone reads (J13d).** In a headset the markers are read only while the VR menu is open on «Lo cercano» or «Mapa» (`vrNecesitaMapa`, `packages/client/src/mapa.ts`); with the menu closed, or on another section, a look reads nothing and only checks the destination's arrival. The first reader afterwards (the menu painting, an agent calling `mapa.marcadores()`, `menuVR.cerca.filas()`) gets exactly one read first, so what it sees is fresh; `mapa.stats()` shows `vueltas` (reads), `quietas` (looks that read nothing) and `msLeer` (what the reads cost). Browser: `menu-vr-cerca` (reads stop when closed, one fresh read for the first reader, back at 5 Hz on open).
- **Not here yet**: V5 (spoken questions) and V14 (companion
  page) will read the same rows. Importance is the kind's `orden`, not the card's `importance` (the marker does not carry it).
- Tests: `test/cercanos-lista.test.ts`, `test/cerca-vr.test.ts`; browser: `tools/e2e-piernas/cercanos.mjs`, `tools/e2e-piernas/menu-vr.mjs` (VR, emulator only).
