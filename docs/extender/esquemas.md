# Esquemas JSON públicos de los ficheros de un mundo (IA3)

Una IA o una herramienta de fuera puede comprobar un fichero de `aventura/` **antes de enviarlo**, con un esquema JSON estándar
(draft 2020-12), sin instalar el motor. La carpeta es `schemas/` en la raíz del repo; un fichero por formato,
`schemas/<formato>.schema.json`, con `$id` estable `urn:numinia:schema:<formato>`.

## Qué hay

| Formato | Dónde vive el fichero | Lo valida el motor en |
|---|---|---|
| `habitante@1` | `aventura/habitantes/<id>.json` | `packages/agent/src/formato.ts` |
| `pnj@1` | `aventura/pnj/<id>.json` | `features/misiones/formato.ts` (`leerPnj`) |
| `mision@1` | `aventura/misiones/<id>.json` | `features/misiones/formato.ts` (`leerMision`) |
| `cosa@1` | `aventura/cosas/<id>.json` | `features/misiones/formato.ts` (`leerCosa`) |
| `secuencia@1` | `aventura/secuencias/<id>.json` | `features/misiones/formato.ts` (`leerSecuencia`) |
| `ficha@1` | `aventura/ficha.json` | `packages/server/src/aventura.ts` (`validarFicha`) |
| `agente@1` | `aventura/agentes/<id>.json` | `packages/server/src/aventura.ts` (`validarAgente`) |
| `objeto@1` | `aventura/objetos/<id>.json` | `features/inventario/objeto.ts` |
| `evento@1` | una línea de `eventos-<día>.jsonl` (no se escribe a mano) | `packages/server/src/eventos.ts` |
| `entorno@1` | `entorno/entorno.json` (cielo, sol, luz, niebla, suelo, cámara, ritmo, caminos…) | `features/entorno/esquema.ts` (`validarEntorno`) |
| `naturaleza@1` | `entorno/naturaleza.json` | `features/naturaleza/esquema.ts` (`leerNaturaleza`) |
| `espacio-base@1` | `entorno/espacio-base.json` | `features/espaciobase/esquema.ts` (`leerEspacioBase`) |
| `confianza@1` | `aventura/bienes/confianza.json` | `features/bienes/server.ts` (`leerConfianza`) |
| `condiciones@1` | `aventura/condiciones.json` | `packages/server/src/condiciones.ts` (`validarCondiciones`) |

`node tools/aventura.ts --esquemas` imprime dónde están. Aún sin esquema (lista explícita `AUN_NO` del test): **`marco@1`**, el marco de una
pieza de interfaz. Solo está diseñado (`docs/BACKLOG.md` U3; `packages/client/src/densidad.ts` lo nombra): no hay lector ni validador, así
que no hay nada contra lo que mantener honesto un esquema. Llegará con su validador, no antes.

## Qué dicen y qué no

- **Rangos y largos coinciden con el validador** (descripciones sacadas de los comentarios del código). Los largos del motor son
  **bytes UTF-8**; JSON Schema cuenta caracteres. `maxLength` es el tope en caracteres y el tope exacto en bytes va en `x-maxBytes`:
  un texto que el esquema rechaza el motor también lo rechaza; con tildes, el motor puede rechazar algo que el esquema aún deja pasar.
  (`condiciones@1` es la excepción: el motor cuenta unidades UTF-16, el esquema puntos de código.)
- **Campos desconocidos**: `habitante@1`, `mision@1`, `pnj@1`, `cosa@1`, `secuencia@1`, `evento@1`, `naturaleza@1` y `espacio-base@1` los
  rechazan (`additionalProperties: false`, como el motor); `ficha@1`, `agente@1`, `entorno@1`, `confianza@1` y `condiciones@1` los
  conservan o ignoran, igual que el motor.
- **Donde el esquema es más estricto que el motor, a propósito** (el test lo fija fila a fila): en `entorno@1` un bloque que no es un objeto
  (`"cielo": "x"`) el motor lo ignora en silencio y se pierden los valores del autor, así que el esquema lo rechaza; en `confianza@1` el
  motor también lee una lista de textos «ed25519:…» sin objeto y un `nombre` de tipo equivocado como vacío, y el esquema pide la forma
  canónica (objeto con `formato` y `emisores`, cada emisor un objeto).
- **Lo que solo sabe el motor** (no se puede decir en un esquema por fichero): que lo que un fichero nombra exista (una persona, una cosa,
  una misión, un nodo del diálogo, un modelo, una especie de la tabla de fauna), ids únicos entre ficheros o dentro de una lista (los
  puntos de una capa de `condiciones@1`), reglas entre campos (`minimo` ≤ `base`, orden de las claves de una pista, un momento dentro de
  la `duracion` de *esa* secuencia, un camino de luz de 0,5 a 2000 m, las especies de la fauna en 512 bytes), y que un texto «parezca una
  clave». Eso lo dice `node tools/aventura.ts <carpeta>` o el propio motor al arrancar. Un esquema que pasa es condición necesaria, no suficiente.
- Nunca va una clave en un fichero del mundo; el esquema no la admite como campo y el motor rechaza el texto que lo parezca.

## Cómo se mantienen honestos

`test/esquemas-publicos.test.ts` (sin dependencias nuevas: lleva un comprobador mínimo que solo entiende las palabras que usan los esquemas
y falla si encuentra otra):

1. cada fichero real de `plantillas/` y `aventuras/` de un formato con esquema pasa el esquema **y** el validador del motor;
2. por formato, una lista de ejemplos rotos (campo que falta, fuera de rango, texto largo, enum desconocido…) que **ambos** rechazan, y
   donde el motor da una ruta el esquema señala la misma; los huecos conocidos llevan `soloMotor` con el motivo;
3. las listas cerradas que el esquema copia (modelos de la biblioteca, avatares, sonidos, tipos de paso y de pista, tipos de evento, claves
   de cada hecho…) son las del motor: si el motor añade un valor, el test falla hasta que el esquema lo siga;
4. todo formato `nombre@N` que nombra el código tiene esquema, o está en `AUN_NO` / `NO_SE_ESCRIBE` con el motivo (hoy `AUN_NO` solo lleva `marco@1`).

## Añadir un formato

Escribe `schemas/<formato>.schema.json` (`$schema` 2020-12, `$id` `urn:numinia:schema:<formato>`, `title` que empiece por el formato, la
constante `formato`), añade su validador y sus ejemplos rotos a `test/esquemas-publicos.test.ts` y quítalo de `AUN_NO`.
