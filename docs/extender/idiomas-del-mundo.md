# Idiomas del mundo (R-1, primer trozo): inglés por defecto, traducciones como ficheros

Las palabras de un mundo (ficha, personas, misiones, `LEEME-IA.md`) se escriben en **inglés**, el idioma por defecto de todo el sistema
(2026-11-07: todo mundo público se puede jugar siempre en inglés). Una traducción es **un fichero más** (file over app), nunca código:
`aventura/idiomas/<lang>.<carpeta>.<fichero>` (`es.misiones.01-abre-el-taller.json`, `es.pnj.lumen.json`) o `aventura/idiomas/<lang>.<fichero>`
(`es.ficha.json`, `es.LEEME-IA.md`). Es el fichero **entero** traducido (mismos ids, pasos y números). El idioma del mundo es `idioma` en
`ficha.json` (`"es"`, `"pt-br"`…; sin él, `en`): el servidor lee la traducción en lugar del fichero inglés, y si a un fichero le falta la suya
lee el inglés. `ficha.json` traducida cambia `nombre` y `descripcion`; el panel de ajustes, al guardar un nombre, lo escribe también en la
traducción activa. `node tools/aventura.ts <carpeta>` dice el idioma, las traducciones, y falla si una traducción no tiene su fichero inglés o
cambia algo que no sean palabras (`paridad`, claves de texto: `titulo descripcion texto nombre aceptada completada notas aviso frase oficio`).
**`entorno/` también (segundo trozo):** los ficheros de `entorno/` que llevan palabras que alguien lee (el nombre y la frase del cable en
`disparadores.json`; los nombres de sucesos, espacios, contadores…) se traducen igual, enteros, en la **misma** carpeta `aventura/idiomas/`:
`aventura/idiomas/<lang>.entorno.<fichero>` (`es.entorno.disparadores.json`). Una sola carpeta `idiomas/` por mundo porque ya viaja en el zip
con `aventura/` y `entorno/` solo admite `<nombre>.json`. El servidor (`packages/server/src/entorno-idioma.ts`) lee la traducción en lugar del
`entorno/<fichero>` inglés si existe y es JSON válido; si no, el inglés. Cuando una pieza **guarda** su fichero (un cable nuevo, un interruptor),
el dato va tal cual a la traducción y al fichero inglés con sus palabras inglesas puestas de vuelta (`palabrasDe`): ninguno pierde una línea y
un reinicio no trae una lista vieja. Límite: las líneas nuevas entran en el inglés con las palabras con que se escribieron, y en una lista sin
`id` solo se reponen las palabras si tiene la misma longitud. `node tools/aventura.ts <carpeta>` dice «entorno translated: …» y aplica `paridad`
contra `<mundo>/entorno/<fichero>`.
Código: `packages/server/src/idiomas.ts`, `entorno-idioma.ts`; pruebas: `test/idiomas.test.ts`, `test/idiomas-entorno.test.ts`. **Para añadir un idioma:** copia la carpeta `idiomas/es.*` con el
nuevo código, traduce los valores, pon `"idioma"` en la ficha.
**Un mundo que nace en otro idioma:** `MOTOR_IDIOMA=es` (con `MOTOR_PLANTILLA`) escribe `"idioma": "es"` en la `ficha.json` del mundo
al nacer, y desde entonces lo dice su ficha; un mundo que ya existe no cambia. Un código que no es de idioma no arranca y dice qué poner.
Pruebas: `test/idioma-nacimiento.test.ts`.
**Lo que NO hace todavía** (siguientes trozos): un idioma por jugador (hoy es el del mundo); las plantillas que no son el Taller
(`hermes`, `tabletop-rpg-room`, `art-gallery`: su `entorno/` sigue en inglés); los avisos y rótulos que pone el motor mismo (el panel del cable,
«Wire … created») y los botones de la página (Construir, Añadir…; por eso el inglés de las misiones los cita con su nombre en castellano entre paréntesis).
