# Impulso (v1): un lanzamiento corto que decide el servidor

Una pieza de movimiento: la persona se lanza **4,5 m** hacia donde va (o hacia donde mira la cámara si aún no se ha movido), **una vez por segundo**, en el suelo, y **una vez más en el aire** (al aterrizar se recupera). Cualquier espacio la tiene: está en la lista de funciones y no pide nada.

## Quién hace qué
- **La página** dice solo hacia dónde (`dx`, `dz`, el rumbo de la palanca en ejes del mundo, -127..127). Nunca una posición. `apps/plaza/impulso-rumbo.ts` recuerda el último empuje de la palanca; sin él, el frente de la cámara.
- **El servidor** (`features/impulso/server.ts`) comprueba el enfriamiento (20 ticks), el único impulso en el aire (`api.enSuelo`) y que haya dirección; normaliza el rumbo y pide a la instancia una orden `empujar` (`api.ordenar`, 11,25 m/s: el empuje decae 1/8 por tick, así que recorre 8 ticks de su primer paso = 4,5 m). La orden queda grabada con las entradas: una repetición da la misma huella.
- **La instancia** rechaza el empuje a quien lee las normas del mundo (`leyendoNormas`): entonces no se mueve nada y la persona lo oye (`rechazado`).

## El camino accesible (regla 1)
- Verbo: `impulso` (`spoken`: «dar un impulso»), con `dx` y `dz`; los agentes lo usan igual que la página.
- Tecla **T** (acción `impulso` de `teclas.ts`, reasignable en Ajustes › Controles); en pantalla táctil, el botón «Impulso» de la barra de acciones; en el ordenador, el chip «Impulso» de la barra.
- Evento `impulsa` (a 40 m): `announce: "silent"` (se ve y se oye el movimiento). Evento `rechazado`: texto + sonido de error, importancia 1 («Aún no: el impulso se recarga.», «Ya has usado el impulso en el aire…»).

## Números (medidos con `test/impulso.test.ts`, 20 Hz)
4,5 m ± 0,4 en el suelo; una vez por segundo; una vez en el aire hasta aterrizar.

## Lo que la página añade (no es de la pieza)
`features/impulso/cuerpo.ts`: con avatar VRM suena el clip `rodar` mientras dura el empuje (0,45 s, `sujeto`: el movimiento no lo corta); la cápsula da un saltito. `alImpulsar(fn)` deja a la página dibujar algo más.
