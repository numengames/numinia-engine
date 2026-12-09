---
"numinia-engine": patch
---

## 2026-12-08 04:05 · avatares · La página avisa antes de subir un CC BY como avatar propio · hecho
- Qué: al soltar un `.vrm` en «Subir tu .vrm…», la página pregunta lo mismo que el servidor (`motivoAvatarPropio`, AVL2) antes de subir nada: un CC BY suelto se dice en la línea de estado (la lee un lector de pantalla) con la misma frase que el servidor, en el idioma de la persona, y no se envía ni un byte; un CC BY que el mundo lista en `entorno/avatares.json` pasa, como en el servidor (antes la página lo rechazaba con otro texto, el de la biblioteca de la casa). Bajo el botón hay una línea fija enlazada con `aria-describedby` que lo dice antes de abrir el selector de ficheros.
- Números: 4 pruebas nuevas en `test/avatar-subir-cc-by-aviso.test.ts` (CC BY 0.x y 1.0 rechazados sin ninguna petición, CC0 y CC BY del mundo suben y se eligen, frases, aviso accesible); huella de la simulación sin cambios, sin formato nuevo.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/avl3` (sobre `ola/avl2`).
- Siguiente: que un CC BY ya elegido antes de AVL2 se vuelva a juzgar al reconectar.
