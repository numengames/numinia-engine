---
"numinia-engine": patch
---

## 2026-12-07 23:51 · cerradura · el código de una cerradura ya no viaja en claro en el zip del mundo · hecho
- Qué: una cerradura de código guarda una huella con sal (SHA-256 iterada, sal propia por cerradura) en lugar del código; un mundo guardado con códigos en claro los sella una vez al cargar, borra la clave vieja y reescribe los ficheros de datos (`store.purge`), así que ni `cerradura.json` ni `cerradura.jsonl` ni el zip llevan los dígitos. La descripción del almacén decía `f:<id>:<quienId>` para los fallos y el servidor usa `i:<id>:<quienId>`: ahora coinciden (con prueba). Los rechazos salen de un catálogo en inglés y castellano (`textos.ts`).
- Números: 7 pruebas nuevas en `test/cerradura-sello.test.ts` (SHA-256 contra `node:crypto`, migración, zip, claves, idiomas); una comprobación de código cuesta unos 8 ms con 5000 rondas. Un código de 3 a 8 cifras sigue pudiéndose probar entero fuera de línea con el zip: la huella lo saca de la vista, la espera del servidor es la protección real.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch (nada que antes funcionara deja de hacerlo; el almacén cambia de `c:` a `h:` y migra solo).
- Siguiente: pasar el idioma del mundo a `crearCerradura` desde `features/mundo.ts`.
