---
"numinia-engine": minor
---

## 2026-12-04 20:05 · servidor · Cada mundo sirve /llms.txt para las IAs que lo encuentran · hecho
- Qué: `GET /llms.txt` en el servidor del mundo (`packages/server/src/llms-mundo.ts`, ruta en `server.ts`), público y en texto llano como `/status` y `/leeme-ia`. Dice el nombre y la descripción del mundo (en una valla `<material>`, son texto de su dueño), su LEEME-IA dentro de su valla (o que no lo tiene y qué hacer con prudencia) y cómo entra una IA: el puente `tools/mcp-mundo.ts` con la llave del mundo o con el pase de su organización, `leeme_ia` primero, y el enlace a la documentación del agente. No lleva llaves, pases, tokens, cuentas de gente ni nombres de nadie conectado. La ruta sale en la lista del 404. El sitio de una futura política por mundo (qué IAs pueden leer, entrar o entrenar) queda apuntado en un comentario; no se lee ni se aplica nada todavía.
- Números: `test/llms-mundo.test.ts` (4 pruebas: 200 `text/plain`, sin la llave ni el código de administración del mundo en la respuesta, un mundo sin LEEME-IA y un servidor sin carpeta también responden, las vallas no se pueden cerrar desde dentro). Sin cambio en el peso de la página.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (una ruta nueva; nada deja de funcionar). Commit: rama `feat/world-llms-txt`.
- Siguiente: la política por mundo, cuando cada comunidad la decida.
