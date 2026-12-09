---
"numinia-engine": minor
---

## 2026-12-05 19:50 · conexión · Si se cae el socket, la página vuelve sola al mundo · hecho
- Qué: cuando el WebSocket se cierra sin que lo pidas (cambio de red, reinicio del servidor, un móvil que durmió), la página dice «Se perdió la conexión. Reconectando… (intento n de 8)» en el aviso del mundo (lo leen los lectores de pantalla), reintenta con espera creciente (0,5 s doblando hasta 15 s, con azar para que no vuelvan todas a la vez) y vuelve como el mismo invitado (o la misma persona, si traía pase de numinia.com). Tras ocho intentos fallidos (≈ 1 minuto) muestra «Reintentar» (un botón de verdad, con el foco); volver a tener red o volver a ver la pestaña salta lo que quede de la espera. El mundo se vuelve a leer entero: lo que se quitó mientras estabas fuera se quita también en tu página. No se reintenta si te sacaron los roles del mundo (4003), si entraste desde otra ventana (4006) o si la página nunca llegó a conectar.
- Servidor: la conexión que vuelve lo dice con `?reanudar=1`; el servidor suelta al instante las conexiones anteriores del mismo invitado (sin avatar fantasma mientras el socket viejo no se da por muerto) y las cierra con 4006. Dos pestañas normales del mismo navegador siguen conviviendo. Una pestaña cerrada con retraso ya no suelta la entidad de otra persona.
- Cómo: `packages/client/src/reconexion.ts` (política y transporte reconectable, con reloj y azar inyectados), `ClientSession.desconectar()` y segundo WELCOME que reinicia lo que la sesión sabía, `apps/plaza/reconexion-ui.ts`, `__numinia.conexion()`; `?reintentos=n` para pruebas. Sin cambio de formato de cable ni de la simulación (huella `7e630965` intacta).
- Números: `test/reconexion.test.ts` (política, transporte con sockets falsos, sesión que empieza de nuevo, servidor que suelta al fantasma y tres pruebas con sockets de verdad: corte, reemplazo, servidor que se va y vuelve); pierna e2e `tools/e2e-piernas/reconexion.mjs` mata el proceso del servidor con dos personas dentro.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/u1r`.
- Siguiente: la pantalla de carga de U1 (otra PR) puede leer `__numinia.conexion()`; probar en un móvil real con el avión puesto y quitado.
