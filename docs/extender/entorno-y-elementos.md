# Environment and elements (H4, H8, H12)

Detail moved out of `llms.txt`, which keeps one short pointer to this page. Nothing was changed in the text below.

## From llms.txt: Environment and elements (H4, H8, H12) (moved verbatim)

Environment and elements (H4, H8, H12): features/entorno (entorno@1; its optional `aparicion` {x, z, radio} says where people appear and goes to the sim's `spawnAvatar` through `InstanceOptions.aparicion`, never on the wire; `camara` {inicio: primera|tercera, distanciaMax: 1–20 m} and `aparicion.giro` (degrees, the `pnj@1` convention; P1) tell the page the view people enter with, the farthest third-person distance and the heading they face — they ride the entorno state (`camaraInicio`, `camaraMax`, `llegadaGira`, `llegadaGiro`), file-owned, builders cannot move them; the camera sphere also sweeps the collision mesh (`barridoMalla`) and the near plane is 0.05 m in first person; `mapa.corte` (m, U14) cuts both maps at that height — a floor plan inside a building — and the world's file says it again at each start), features/elementos (water, fire, smoke, dust); render packages/render/src/entorno.ts, calidad.ts (quality by device tier), particulas.ts, elementos.ts.
