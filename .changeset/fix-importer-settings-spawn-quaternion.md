---
"numinia-engine": minor
---

## 2026-12-04 09:35 · importador · El importador de mundos lee los ajustes, la aparición y los giros de ±90°, y avisa de tamaños y licencias · hecho
- Qué: al importar un mundo (`tools/importar-hyperfy.ts`), el título, la descripción, la imagen y el límite de personas se leen del JSON de `config.settings` (antes salía siempre el nombre de relleno); el punto de aparición y su giro pasan a `entorno/entorno.json`; un objeto girado justo ±90° de cabeceo ya no queda con `rx: null` ni cae del esquema; y el informe avisa de cada modelo que pasa del tope por `.glb`/`.vrm` y de cada VRM cuya propia licencia no deja redistribuirlo (ese no se copia), con el crédito de los CC BY.
- Cómo: los ajustes se leen del JSON primero y de las filas sueltas después; el giro es 180° + el de origen; el argumento del `asin` se acota a [−1, 1] y la rama de bloqueo usa el elemento de la matriz que toca; los VRM se miran con `vrm.ts`. La altura de aparición no cabe en el motor (aparece sobre el suelo): el informe dice cuánta se perdió.
- Números: `test/importar-hyperfy.test.ts` pasa de 5 a 15 pruebas (3 de ellas en rojo antes del arreglo del cuaternión). Huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `fix/importer-settings-spawn-quaternion`.
- Siguiente: optimizar los modelos al importar, copiar cielo y sonidos, portar la colisión y escribir el `LICENCIAS.md`.
