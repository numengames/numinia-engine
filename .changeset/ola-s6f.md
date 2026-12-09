---
"numinia-engine": minor
---

## 2026-12-05 12:00 · sonido · Sonido espacial de lo que decide el servidor (S6f-1..4) · hecho
- Qué: la cerradura (`cerradura.abierta`), la máquina (`movedores.llegada`), la puerta (`puertas.cambio`, también al cerrarse sola) y el dardo (`dardos.dardo`, campos `sx`/`sz` con el sitio de la diana) llevan ahora su sitio en el evento, y `features/sonido/server.ts` los suena a quien esté cerca de ese sitio, no solo a quien actuó. El clic local de la cerradura de la página desaparece (ahora lo manda el servidor). Campos nuevos al final de cada evento: cambio aditivo, la huella de la simulación no se mueve.
- Números: `test/sonidos-espaciales.test.ts`, 6 pruebas (una por evento + diana remota).
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor. Commit: rama `ola/s6f`.
- Siguiente: S6f-5 (oído humano con auriculares) y S6f-6 (material por superficie) siguen abiertas.
