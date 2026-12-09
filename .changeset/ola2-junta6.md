---
"numinia-engine": patch
---

## 2026-12-08 02:43 · junta · Tres pruebas de navegador dejan de suponer posiciones · hecho
- Qué: tras sumar las seis funciones del mundo, tres pruebas de navegador fallaban. Las tres estaban desactualizadas, no el juego: la de interruptores en móvil esperaba tres filas fijas, la del menú VR daba por hecho que «Dardos» era el segundo botón de la página 2, y la de «Ir junto a otros» en móvil tocaba el botón «…» mientras la pantalla de carga seguía encima.
- Cambio: las pruebas leen la lista (mismas filas que en el PC; el botón de cada fila del menú VR por su nombre, pasando páginas; esperan a que la pantalla de carga suelte). Para lo segundo, `estado()` del menú VR añade `filasBotones` (a qué fila pertenece cada botón; solo lectura, para comprobaciones). Sin cambio de formato ni de huella.
- Consumo: sin medir · Sonnet 5.5.
- Siguiente: `aparato.mjs` y `camara.mjs` esperan `__numinia.carga.estado`, que es la carga de combate y no la pantalla de carga: conviene darles la misma espera por el DOM.
