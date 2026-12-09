---
"numinia-engine": patch
---

## 2026-12-05 14:00 · seguridad · `/sesiones` ya no enseña la ruta del disco del servidor; mapa de las rutas HTTP y su prueba · hecho
- Qué: `GET /sesiones` (público) devolvía `carpeta: <ruta absoluta>` de la carpeta de sesiones del servidor; ahora devuelve el nombre de la carpeta (`"sesiones"`) o `null`. Ningún lector lo usaba (`npm run sesiones --url` lee solo `ahora`). Nueva `docs/extender/rutas-http.md`: tabla de cada ruta HTTP (método, ruta, quién puede llamarla, qué devuelve, si puede filtrar, CORS, tope de cuerpo, límite) sacada del código, con una línea en `docs/EXTENDER.md`. Nueva `test/rutas-http.test.ts`: con un servidor real comprueba que ninguna respuesta pública contiene una ruta del disco ni el directorio personal, que cada ruta que cambia algo sin credencial responde 401/403/404 y que el 404 lista las rutas que existen.
- Números: la prueba falla con el fallo antiguo (1 de 3) y pasa con la corrección (3 de 3).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/sec2`.
- Siguiente: decisión del dueño: si `/metrics` y `/sesiones` deben pedir credencial cuando el puerto está abierto sin proxy.
