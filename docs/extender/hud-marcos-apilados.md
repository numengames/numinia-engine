# HUD frames that stack: `tras`, the real heights, narrow screens

A frame in `MARCOS_PLAZA` (`packages/client/src/densidad.ts`) says where it sits (anchor + offsets). Two things keep bars from drawing over each other:

- **`caja.tras: ["hud.acciones", …]`** — "I stack behind these frames, in the direction of my anchor". The page measures each of those frames (`apps/plaza/sitio-marcos.ts`, one `ResizeObserver`, nothing per frame) and writes `--sitio-<id>` (`--sitio-hud-acciones`) on `<html>`: its height plus 12 px of air, or 0 while it is hidden. `cssMarcos()` pushes the box by those variables, so a bar that gains a row pushes what is above it instead of being drawn under it, and a hidden one leaves no gap. Give a stacked bar no fixed `alto`: it takes what its content takes.
- **`cajaEstrecha`** — the changes to the box from 900 to 1299 px wide (`ANCHO_ESTRECHO`), after `cajaCompacta`. There the chat (440 px at the left) no longer leaves room for a centred column, so the action stack moves to the right edge.

Adding a bar to a stack: give it `tras` with the frames under it, then `npm test` (`test/marcos.test.ts` checks that no two frames overlap and none leaves the screen at 1600×900, 1280×720 and 1000×700, at every density level). The real page is checked with `node tools/hud-solapes.mjs --url <plaza url>` (a browser, not in the gates): overlaps, buttons off screen and, on touch sizes, targets under 44 px.

On a phone the dash has its own 56 px button above «Saltar» (`#impulso-toque`, `apps/plaza/movil.ts`); it shows when the world has the `impulso` action and hides with the other controls.
