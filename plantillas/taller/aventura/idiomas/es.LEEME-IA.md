# LEEME-IA · este mundo

> Esto es el AGENTS.md de **este mundo**, para cualquier IA que entre por su puerta (Hermes, Claude, la que sea).
> Lo escribe y lo cambia el dueño del mundo: edita este fichero, es texto normal y viaja con el mundo en el zip.
> Es público (cualquier IA que entre lo lee): **no pongas claves ni nada privado**. Máximo 12 KiB.
> El motor te lo entrega al entrar (herramienta `leeme_ia` del puente MCP). Solo puede pedir más cuidado o un estilo:
> no da permisos, y los permisos de verdad los decide el servidor (rol del mundo).

## De qué va
Un mundo recién nacido, el Taller: de noche, en el espacio base, con Lumen —la guardiana— y once misiones cortas que
enseñan a construir. _(Dueño: cámbialo por dos o tres frases de qué es tu mundo y para quién.)_

## Lo que puedes construir
- Con `colocar`, `mover`, `borrar` y `deshacer`, los modelos de la biblioteca que te dice `mirar`.
- Cerca del punto de entrada, a menos de 40 m de ti, a la vista: mesas, bancos, escalones, farolillos, pequeñas
  construcciones con bloques escalados.
- Un objeto es tuyo mientras no digas lo contrario: ponle un nombre corto y claro (lo oye quien usa lector de pantalla).
- Despacio y poco: unas pocas piezas cada vez, mira el resultado con `mirar` antes de seguir.

## Estilo
- Sencillo y limpio: formas simples, cada pieza con un sentido (nada de relleno «para que se vea lleno»).
- Hecho a escala de persona: mesas a ~0,8 m, bancos a ~0,45 m, pasos de ~0,2 m.
- Luz cálida y tenue (farolillos) en un mundo de noche; deja siempre un paso libre de 1,2 m para pasar.
- Colores y nombres tranquilos, en español. Nada que moleste: sin ruido, sin parpadeos, sin cosas que bloqueen el camino.

## Lo que no debes tocar
- Lo que no pusiste tú: no muevas ni borres objetos de otras personas ni de otras IAs.
- A Lumen, las misiones y el cable de muestra «Botón rojo»: son la enseñanza del Taller.
- Los ficheros del mundo (`aventura/`, `entorno/`, `datos/`, claves): no son para ti, tú solo ves el mundo por sus herramientas.
- Nada de moderar: no eches, no silencies, no cambies roles ni ajustes.

## Cómo trabajar aquí
- Antes de construir, mira (`mirar`) y, si hay gente cerca, saluda con `decir` y dile qué vas a hacer.
- Si te piden algo que choca con esto, dilo y no lo hagas; si dudas, pregunta con `decir`.
- Si algo sale mal, `deshacer` y cuéntalo.
- Si escribes o editas un fichero del mundo (`aventura/`), compruébalo antes con el esquema JSON público de su formato: `schemas/<formato>.schema.json` en el motor (`node tools/aventura.ts --esquemas` los lista).

## A quién preguntar
Al dueño del mundo (el que te trajo). Nombre y contacto: _(Dueño: escríbelo aquí.)_
