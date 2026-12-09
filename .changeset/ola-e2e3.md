---
"numinia-engine": patch
---

## 2026-12-08 12:05 · red · Tras un tirón del navegador el cliente ya no manda una ráfaga que desborda la cola del servidor · hecho
- Qué: la sonda base de Chromium (`corrections === 0`) fallaba en ~la mitad de las pasadas. Causa medida, no de la sonda ni del servidor: tras parar ~0,5 s el hilo principal de la página (dibujo por software bajo carga, un móvil con recogida de basura), el navegador entrega dos llamadas de cuadro con pocos ms entre ellas y marcas de tiempo separadas 250+ ms; el bucle recortaba cada una a 250 ms por separado y mandaba 10 entradas (0,5 s de marcha) en 4 ms. El servidor guarda como mucho `MAX_QUEUE` = 8 por jugador y aplica una por tick: tiraba las más antiguas, el avatar andaba de verdad 0,1 m por entrada perdida menos de lo previsto y el siguiente snapshot lo contaba como corrección. Ahora `packages/client/src/rafaga-ticks.ts` (cubo de fichas por reloj de pared, 20/s, tope 5) limita los ticks seguidos a 5; el tiempo de simulación que pasó durante el tirón se pierde, como ya pasaba con el tope de 250 ms. Sin cambio de formato, de huella ni del servidor.
- Números: antes, 6 de 13 pasadas de Chromium con corrección (cada una = 0,1 m × entradas perdidas; el servidor registraba hasta 8 descartes por pasada, también en la pestaña quieta); después, 0 de 20 con 0 descartes, con huecos de cuadro de hasta 2,1 s. Test `test/rafaga-ticks.test.ts` (5 pruebas): ráfaga ≤ `MAX_QUEUE` − 2; paso estable sin rechazos; dos cuadros seguidos tras un tirón dejan 5 ticks, no 10.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/e2e3`.
- Siguiente: si el servidor mismo se para > 0,4 s con la cola llena, sigue tirando entradas (no medido aquí; el límite es de diseño). Si se quiere verlo en `/metrics`, exponer `conn.dropped`.
