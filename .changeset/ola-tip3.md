---
"numinia-engine": patch
---

## 2026-12-08 01:40 · tipos · Tipos estrictos a 0 en features, servidor, red, cliente, herramientas y la mayor parte de la plaza · hecho
- Qué: el control de tipos estrictos (D1) baja de 287 a 221 errores (de 127 a 93 archivos permitidos). Quedan a 0 todos los archivos de `features/`, `packages/server`, `packages/net`, `packages/client`, `tools/` y `apps/banco`, y casi toda `apps/plaza` (salvo `avatar.ts`, `movil.ts`, `xr.ts` y `perfil-aparato.ts`, de otros chats). Sin `any` nuevos.
- Cómo: tipos reales en lugar de errores tolerados (uniones literales, `Uint8Array<ArrayBuffer>`, parámetros opcionales, un `vite-env.d.ts` para las hojas CSS y `import.meta.env`, una declaración mínima para `qrcode-svg`). Tres arreglos de comportamiento que el tipado destapó: `dardos.ts` llamaba a `escribiendo()` sin evento al pulsar una tecla con el tablero abierto (ahora le pasa el evento), `llamar-ia.ts` ponía `enterkeyhint` como propiedad inexistente (ahora `enterKeyHint`, el teclado móvil muestra «enviar») y la lista de avatares de la ficha del mundo ya no ofrece una opción sin id.
- Formato: ninguno. La huella `7e630965` y el formato de red no se mueven (`packages/net/src/index.ts` solo cambia un tipo).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/tip3`.
- Siguiente: TIP1 (`packages/render`) y TIP2 (`test/`) para llegar a 0 en todo el repositorio.
