---
"numinia-engine": patch
---

## 2026-12-07 23:40 · errores · Los errores de los ficheros del mundo dicen cómo arreglarlos · hecho
- Qué: cuando un fichero del mundo (`entorno.json`, `pesca.json`, `naturaleza.json`, `espacio-base.json`, `funciones.json`, `sucesos.json`, `espacios.json`, `web.json`, `dardos.json`, `condiciones.json`, `avatares.json`, misiones/pnj/cosas) tiene un fallo, el mensaje ahora dice el fichero y la ruta, lo que se encontró, lo que se admite y, si es una errata, «¿quisiste decir …?». Un JSON roto añade la causa habitual (coma de más, comillas simples, fichero cortado o vacío). Lo que se acepta y lo que se rechaza no cambia: solo el texto.
- Cómo: piezas puras en `packages/core` (`sugerir.ts`: distancia de edición ≤ 2; `json-roto.ts`) y su uso en los lectores de `features/*/esquema.ts`, `packages/schema` y `packages/server/src`. Un número fuera de rango o de tipo equivocado dice dónde está (`x` o `z`, no solo el objeto) y qué valor había.
- Números: `test/sugerir.test.ts` (5 pruebas) y `test/errores-claros.test.ts` (19: una por mensaje arreglado, comprueban ruta + lo permitido + la sugerencia); ninguna prueba anterior tuvo que cambiar. Tabla de la auditoría en `resultados/ERR1.md` de la ola.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/err1`.
- Siguiente: lo mismo para los mensajes de `packages/cli` (`check.ts`, «invalid JSON») y de `apps.ts`, `pase.ts`, `importar-hyp.ts`, que no entraron en los 10 peores.
