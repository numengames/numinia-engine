# Density dial (U20), frames (U3), clock and notices

Detail moved out of `llms.txt`, which keeps one short pointer to this page. Nothing was changed in the text below.

## From llms.txt: Density dial (U20) (moved verbatim)

Density dial (U20): Mínimo · Normal · Completo, setting `interfaz.densidad`, key U; the table of panels is packages/client/src/densidad.ts (keys `densidad`/`cuando`, the ones `marco@1` will carry), applied by apps/plaza/densidad.ts + CSS in tema.css (data-densidad attributes).

## From llms.txt: Frames (U3), clock and notices (moved verbatim)

Frames (U3, minimum): the same table also carries each panel's box (`caja`: anchor + offsets + size), glass (`cristal`) and compact-screen change; `cssMarcos()` makes the one stylesheet (apps/plaza/marcos.ts, wide screens only). Clock beside the minimap: apps/plaza/reloj.ts + packages/client/src/reloj.ts, setting `interfaz.hora` (local/UTC). Visible notices stack (≤ 3, 6 s): apps/plaza/avisos.ts, fed by `anunciar`.
