---
"numinia-engine": patch
---

## 2026-12-08 09:00 · errores · Un JSON roto dice por qué en los lectores que faltaban · hecho
- Qué: `npm run check` (`invalid JSON`), `app.json`, la clave `MOTOR_PASE_CLAVE`, la cabecera de un `.hyp`, el JSON de un `.glb`/`.vrm`, `mundo.json` y los `datos/*.json` de un zip de mundo, `confianza.json` (bienes) y los ficheros de escena (director) ahora añaden la causa habitual de un JSON roto (coma de más, comillas simples, fichero vacío o cortado) a lo que ya decían. Lo que se acepta y se rechaza no cambia: solo el texto.
- Cómo: los ocho lectores usan `explicarJson` de `packages/core` (de ERR1). El zip de mundo con `mundo.json` roto decía «no se puede leer»; ahora dice «no es JSON válido (…)» y qué hacer. `confianza.json` roto decía «no es JSON»; ahora dice la causa. El pase de numinia.com (`verificarPase`) no cambia: no se cuenta nada de un pase mal formado.
- Números: `test/errores-claros-json.test.ts` (8 pruebas, una por lector); ninguna prueba anterior cambió.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/err1b` (sobre `ola/err1`).
- Siguiente: revisar `espaciobase` `objeto` y `entorno` `apariencia`, que ERR1 cubrió solo en parte.
