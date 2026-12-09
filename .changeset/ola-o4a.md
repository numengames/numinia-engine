---
"numinia-engine": minor
---

## 2026-12-05 20:55 · seguridad · O4a: tope de conexiones por dirección de red · hecho
- Qué: el servidor cuenta las conexiones que mantiene abiertas cada dirección de red y cierra las que pasan del tope (por defecto 20; `MOTOR_MAX_CONN_IP=<n>`, `0` lo quita; un valor que no es un número no deja arrancar y dice qué escribir). La puerta se cierra con el código nuevo 4006 y un motivo que dice el tope y cómo arreglarlo; la página lo cuenta en su idioma. Detrás de un proxy cuenta la última dirección de `X-Forwarded-For` si el socket es local o con `MOTOR_PROXY_CONFIABLE=si`; un socket local sin esa cabecera (desarrollo, bots, enjambre) no cuenta; IPv6 cuenta por /64. `/metrics` suma `rechazadasIp` y `/metrics.prom` `result="rejected_ip"`. Publicado en `limits.json` (`connections_per_ip`, ajuste) y en `docs/FICHA-TECNICA.md`.
- Números: `test/tope-ip.test.ts` (8 pruebas: configuración, clave de dirección, contador, la puerta real por WebSocket con el tope en 2, sin tope, y que lo publicado coincide con el código). La huella de la simulación no cambia.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (variable nueva, tope por defecto de 20, formato de `/metrics` con un campo más al final). Commit: rama `ola/o4a`.
- Siguiente: el billete firmado para entrar a una instancia, y exportar y borrar lo tuyo (el resto de O4). Pendiente: que el puente MCP no insista en reconectar tras un 4006, y medir cuánta gente real comparte dirección para afinar el 20.
