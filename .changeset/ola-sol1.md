---
"numinia-engine": minor
---

## 2026-12-05 20:08 · motor · Sólidos por encima del tope: ahora se ven y se pueden arreglar · hecho
- Qué: la simulación solo respeta 512 cosas sólidas (las primeras por clave); si un mundo tenía más, las demás se atravesaban sin avisar. Ahora `/status`, `/metrics` y `/metrics.prom` dicen cuántas hay y cuántas se pierden, el log avisa una vez por cambio, quien construye recibe un `aviso` (el cambio se hace igual) y `tools/aventura.ts` advierte al revisar un mundo.
- Números: tope 512 sin cambios; qué cajas se guardan, igual que antes; huella de referencia `a4cd99ce` sin cambios; test/solidos-tope.test.ts con 512, 513 y 600 sólidos.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: branch `ola/sol1`.
- Siguiente: elegir los sólidos más cercanos o subir el tope pide la rejilla de sólidos y una decisión del dueño; `deshacer`/`rehacer` aún no avisan.
