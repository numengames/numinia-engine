# Oncyber frente a nuestro motor

Pablo (01-12-2026): «lo que hay que valorar es del 1 al 10 las distintas cosas que se están haciendo en uno y en otro
motor y adoptar lo que esté funcionando mejor de ellos, lo metemos en el backlog y lo vamos implementando». Este
documento es esa valoración; las tareas que salen de ella son las filas K de [`docs/BACKLOG.md`](../BACKLOG.md).

## Qué es Oncyber

Una casa de espacios 3D en la web: galerías (también de NFT), mundos que se hacen en el navegador con su Studio, un
recibidor social compartido y un «content host» que mete mundos hechos con otros motores en un iframe aislado. Su código
está abierto en <https://github.com/oncyberio/oncyber> (MIT en la raíz; la carpeta `multiplayer/` dice `UNLICENSED` en su
`package.json`). Por dentro: Next.js 15, Firebase, Colyseus y una sala repartida entre workers que comparten memoria en un
solo host, y three.js con WebGPU y caída a WebGL2. Lo leímos en el commit
[`29e21ed`](https://github.com/oncyberio/oncyber/tree/29e21ede0702b7bfc5f9c661fbe38ad371cc27f4) (28-11-2026).

## Cómo se midió

- 7 estudios, uno por área, con la misma escala del 1 al 10 para los dos motores y al menos una cita
  `ruta:línea` por nota; una herramienta comprobó que cada cita apunta a un fichero y una línea que existen.
- Una revisión adversaria volvió a leer las notas que más pesan, corrigió 17 y sacó de la lista lo que ya
  estaba en la cola.
- `oncyber.io` responde 403 a un navegador automatizado («Automated access is not allowed.»). No se esquivó: se usaron
  copias fechadas del Archivo de Internet, su código y los dos motores arrancados en local en el mismo PC.
- Confianza de cada nota: alta (medida o captura propia) en 18, media (código y documentos) en 117, baja
  (indicios) en 22. Nada sale de un móvil o un visor reales: ninguno de los dos motores está medido así a escala.

## El resultado

| Estudio | Capacidades | Media Oncyber | Media nuestra | Mejor Oncyber | Mejor nosotros | Empate |
|---|---|---|---|---|---|---|
| Arquitectura, infraestructura y capas (A1) | 22 | 6,24 | 6,90 | 6 | 12 | 3 |
| Red, multijugador, voz y lo social (A2) | 25 | 6,96 | 5,88 | 14 | 9 | 2 |
| Render, rendimiento, móvil y VR (A3) | 20 | 5,25 | 6,50 | 4 | 15 | 1 |
| Datos, contenido, creación y persistencia (A4) | 26 | 5,73 | 6,12 | 7 | 13 | 6 |
| Experiencia de uso, por código y copias archivadas (B1) | 19 | 6,84 | 6,00 | 9 | 5 | 5 |
| IA y accesibilidad (B2) | 19 | 5,00 | 6,89 | 4 | 11 | 3 |
| Proceso: pruebas, CI, versiones y diario (B3) | 26 | 5,77 | 6,96 | 4 | 18 | 4 |
| **Total** | **157** | **5,99** | **6,45** | **48** | **83** | **24** |

De 155 capacidades con nota en los dos, somos mejores en 83, Oncyber en 48 y empatamos en 24; la media
es 6,45 nuestra y 5,99 suya. La media dice poco: importa dónde gana cada uno.

**Oncyber nos gana en la red.** A quien está a la vista lo reparte en bandas de cadencia por prioridad (16 a 20 Hz, 32 a
5 Hz, 80 a 2 Hz), no le manda nada a un cliente con el socket atascado, se reconecta solo, deja que un grupo viaje junto
entre espacios y habla WebTransport con caída a WebSocket. También gana en las transiciones entre espacios, en el
descubrimiento de contenido y en la primera impresión, y en dos detalles de seguridad baratos de copiar: una guardia
anti-SSRF en sus salidas de red y cabeceras de seguridad por defecto.

**Nosotros ganamos en lo nativo para IA**: agentes que juegan con verbos simples y leen el mundo en texto, habitantes con
cuerpo, una nota para IAs en cada mundo y un camino accesible obligatorio por cada verbo. También en VR y AR (Oncyber no
tiene AR), en lo que se descarga antes de la primera imagen, en las capas que se hacen cumplir solas, en sacar un mundo y
volver a levantarlo, y en el proceso: versiones, diario, decisiones escritas y límites publicados y medidos.

## Lo que adoptamos

48 filas, de K1 a K48, al final de la cola de [`docs/BACKLOG.md`](../BACKLOG.md); si alguna debe pasar
delante, la sube Pablo. 27 las puede hacer un turno nocturno; el resto necesita a Opus, un visor o una
decisión de Pablo. Cinco adopciones más se suman a filas que ya existían (U1, M10, M21, F2 y X5). Cada fila tiene su ficha
en [`fichas.md`](fichas.md): de dónde sale en Oncyber, por qué es mejor, dónde va aquí, coste, riesgo y cuándo está hecha.
Las notas, una a una y con su primera cita, están en [`notas.md`](notas.md).

## Lo que no copiamos

Next.js, Firebase y la capa de NFT y carteras; WebGPU como primera opción (no hay medida que lo justifique en móvil); los
avatares y las fuentes cuyas licencias no entran aquí (`docs/SABER.md` §3.3); su recibidor de 3.533 líneas; y ningún
código de `multiplayer/`, que no tiene licencia clara: de ahí solo tomamos ideas.

## Lo que no sabemos

Cuánto le cuestan a Oncyber Vercel, Fly y Firebase; cuál de sus tres despliegues de tiempo real es el de producción; qué
backend gráfico sirve en producción; y cómo se portan los dos motores en móviles y visores reales con mucha gente.
