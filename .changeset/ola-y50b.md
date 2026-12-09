---
"numinia-engine": minor
---

## 2026-12-05 19:52 · espacios · Interruptor «Espacios» en Entorno, tarjeta de mi espacio en la página y rincones de ejemplo en la plantilla · hecho
- Qué: quien dirige o manda enciende y apaga los espacios privados del mundo desde Entorno (fila «Espacios», como dados o asientos; apagado no cuesta nada y guarda dueños, invitados y cosas). La primera vez, sin espacios, el servidor pone uno junto a quien lo enciende y lo escribe en `espacios.json`; `"activa": false` en el fichero lo deja apagado. La persona que tiene un espacio ve en la página una tarjeta con su nombre, si es privado, cuántas cosas lleva, la lista de invitados y el botón «Entrar en mi espacio» (trozo aparte, solo se descarga si el servidor dice que tienes uno). La plantilla `tabletop-rpg-room` trae dos rincones de ejemplo apagados.
- Números: `test/espacios-interruptor.test.ts` (6 pruebas) y `test/espacios.test.ts` (13); pierna e2e `tools/e2e-piernas/espacios.mjs`; la huella de la simulación no cambia (7e630965); tope de primera carga medido en `npm run tamano`.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (aditivo: intención `encender` y eventos `permiso`, `encendido`, `tuyo` nuevos en `espacios`, clave `activa` opcional en `espacios.json`, la parte de página de `espacios` entra en la primera carga). Commit: rama `ola/y50b`.
- Siguiente: Y50c dibuja el borde y las cosas; Y50d `abrir`/cerrar, listado del director y mover el centro.
