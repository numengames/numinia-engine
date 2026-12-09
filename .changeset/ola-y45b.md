---
"numinia-engine": minor
---

## 2026-12-05 19:40 · derribado · Estado derribado en la página: botones «Levantar» y «Pedir ayuda», interruptor en Entorno y caída PVP · hecho
- Qué: quien cae queda marcado con «Derribado» sobre la cabeza (también en su propia pantalla). En la barra de acciones salen «Levantar» (mientras alguien está derribado cerca; el servidor levanta al más cercano a su alcance y, si no hay nadie, dice por qué), y a quien está derribado «Pedir ayuda» y «Reaparecer ya». El interruptor «Estado derribado» está en Entorno (solo quien dirige o manda; apagarlo pone en pie a todos). La caída PVP hasta Aletargado se une a la pieza: con ella encendida, la persona se queda derribada hasta que la levantan o se acaba el tiempo (no a los 10 s de la escalera) y vuelve a «ninguno». Sin la pieza, todo sigue como antes. `muerteSegura` queda documentada en la ficha técnica.
- Cómo: `features/derribado/client.ts` (etiqueta, tres acciones, `interruptor`), evento mudo `encendido` de la pieza, `levantar` sin nombre = el más cercano; `lucha` emite `aletargado { quien }` y escucha el `cae`/`levanta`/`reaparece` de la pieza. La huella de la simulación no cambia.
- Números: `test/derribado-pagina.test.ts` (9 pruebas: etiqueta, botones, interruptor, caída PVP sostenida, misma semilla = mismo hash).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/y45b`.
- Siguiente: probarlo en el navegador con dos personas y PVP encendido.
