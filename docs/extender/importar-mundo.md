# Importar un mundo (`db.sqlite` + `assets/` → carpeta de mundo)

`node tools/importar-hyperfy.ts <db.sqlite> <assets/> <carpeta-destino>` lee un mundo de origen (solo las tablas `config`,
`blueprints` y `entities`; nunca la de personas) y escribe una carpeta de mundo del motor. Sin servidor, sin red.

| De origen | Va a | Notas |
|---|---|---|
| `config.settings` (JSON): título, descripción, imagen, límite de personas | `aventura/ficha.json` | Mandan las claves del JSON; si faltan, valen las filas sueltas `config.title`, `desc`, `image`, `playerLimit`. Un límite de 0 = sin pedir aforo. |
| `config.spawn` (posición y giro) | `entorno/entorno.json` → `aparicion` `{x, z, radio: 1, giro}` | `giro` = 180° + el giro de origen (el motor mira a +z con 0). Si ya había `entorno.json`, el resto de sus claves se queda. **La altura `y` se pierde**: el motor hace aparecer a la gente sobre el suelo; el informe dice cuánto era. |
| cada entidad con modelo | `datos/objetos.json` | El cuaternión pasa a grados `rx, ry, rz` (orden YXZ); un cabeceo de ±90° da ángulos finitos. |
| modelos y VRM | `datos/activos/<sha256>.<ext>` | Un `.glb`/`.vrm` por encima del tope de `limits.json` (`upload_max_glb`, `upload_max_vrm`) se copia pero **avisa**: el zip del mundo no lo admitirá hasta aligerarlo. Un VRM solo se copia si su propia ficha dice CC0 o CC BY, uso comercial y (VRM 1.0) `allowRedistribution`; si no, **avisa y no se copia** (y sus objetos quedan fuera). Los CC BY salen en `creditos` del informe: van al `LICENCIAS.md` del mundo. |

El informe (`informe-importacion.json` y `.txt`, en la carpeta destino) lleva los recuentos, `avisos`, `creditos` y `aparicion`.
Lo que no hace aún (siguiente historia): optimizar los modelos al importar, copiar cielo y sonidos, portar la colisión y escribir el `LICENCIAS.md`.
