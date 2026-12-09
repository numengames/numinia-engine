# The traveller's book: adding a section

The book (key J, `#libro`) is a fixed box of 1024 × 608 with a rail of sections. A section is one object (`apps/plaza/libro-seccion.ts`):
`{ id, titulo(), icono, montar(cuerpo) → { refrescar?, desmontar? } }`. It paints only inside the area it is given; the box never
changes size. The book builds the list in `apps/plaza/libro-vista.ts` (look for `INTEGRATION`). Text that comes from a world is
always written with `textContent` (see `libro-dom.ts`). The look lives in `apps/plaza/libro.css` (classes start with `lb-`).
The pure part (what Adventures shows, the ring, the arrow keys, the badges, the voice check) is `libro-logica.ts`, tested in
`test/libro-logica.test.ts`.
