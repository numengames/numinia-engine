---
"numinia-engine": minor
---

## 2026-12-05 19:40 · red · Aviso en pantalla cuando el servidor habla otro formato: «El mundo se ha actualizado: recarga la página» · hecho
- Qué: si el número de formato de la bienvenida del servidor no es el de la página (el mundo se actualizó con la pestaña abierta, o la pestaña es una copia vieja), la página ya no se queda a medias en silencio: no entra, y muestra un aviso visible y leído en voz alta por los lectores de pantalla («El mundo se ha actualizado: recarga la página», en inglés por defecto) con un botón «Recargar la página» que ya tiene el foco. Un servidor de antes de J2, o uno más nuevo, cuentan igual.
- Cómo: `ClientSession` compara el formato al llegar `WELCOME` (`formatoDistinto`, función pura); si difiere, no se une, no envía nada y no lee nada más. El aviso (`#formato-distinto`, `role="alert"`, `aria-live="assertive"`) se importa de forma estática para que una página vieja sin sus trozos perezosos aún pueda decirlo. Receta en `docs/extender/formato-distinto.md`.
- Números: `test/formato-distinto.test.ts` (4 pruebas: formato 1, 0, uno más nuevo, el mismo, y sesión real sin aviso); pierna de navegador `tools/e2e-piernas/formato-distinto.mjs` reescribe la bienvenida en vuelo y comprueba el aviso y la recarga. Sin cambio de formato: la huella `7e630965` no se toca.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/j2b`.
- Siguiente: ninguno; reconectar solo tras una actualización queda como idea aparte.
