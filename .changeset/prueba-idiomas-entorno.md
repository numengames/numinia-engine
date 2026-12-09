---
"numinia-engine": minor
---

## 2026-12-05 18:05 · idiomas · el idioma del mundo llega a `entorno/` (el cable «Botón rojo») · hecho
- Qué: un mundo con `"idioma": "es"` ya no enseña inglés en el cable de muestra: el nombre «Red button» y la frase «E: pulsar»
  salen en castellano. Los ficheros de `entorno/` con palabras se traducen como los de `aventura/`: el fichero entero en
  `aventura/idiomas/<lang>.entorno.<fichero>` (`es.entorno.disparadores.json`), en la misma carpeta `idiomas/` (viaja ya en el zip).
  El servidor lee la traducción en lugar del inglés si existe y es JSON válido; si no, el inglés. Al guardar desde el panel
  (cable nuevo, interruptor), el dato va a la traducción tal cual y al fichero inglés con sus palabras inglesas puestas de vuelta:
  ninguno pierde una línea. `node tools/aventura.ts <carpeta>` lista y comprueba las traducciones de `entorno/` (mismas ids y
  números; solo cambian las palabras). La plantilla Taller trae `es.entorno.disparadores.json` («Botón rojo», «E: pulsar», como
  dicen sus misiones en castellano).
- Números: 6 pruebas nuevas (`test/idiomas-entorno.test.ts`: leer en es / en inglés / sin traducción o rota, guardar en un mundo
  traducido, la herramienta, el zip); 1 fichero nuevo en la plantilla; sin cambio de formato ni de huella.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: minor (algo nuevo que no rompe nada: sin traducción, todo se lee como antes). Commit: rama `prueba/idiomas-entorno`.
- Además: `paridad` ya no exige que `es.ficha.json` repita el `idioma` de la ficha inglesa (es lo que decide qué fichero se lee); prueba en `test/idiomas.test.ts`.
- Siguiente: traducir `entorno/` de las otras plantillas (`hermes`, `tabletop-rpg-room`, `art-gallery`); los rótulos que pone el
  propio motor (panel del cable) y un idioma por persona. 
