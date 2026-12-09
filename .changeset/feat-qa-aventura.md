---
"numinia-engine": minor
---

## 2026-12-07 09:44 · qa · La lista de pruebas de QA dentro del mundo, como aventura del modo QA · hecho
- Qué: con el servidor en modo QA (`MOTOR_QA=1`), cualquier mundo recibe la aventura «Pruebas de QA»: dos jueces junto al punto de aparición y un paso por prueba (andar, correr, salto, doble salto, escaleras, rampas, bloques, parkour, mapa, teletransporte, chat, medidor, materiales, avatar, sonidos, carga, rendimiento). Se contesta «¿Cómo ha ido?» con Pasa / A medias / No pasa (o Saltar). La lista es un dato del motor (`packages/server/src/qa-pruebas.json`); fuera del modo QA no existe nada. Idea de Pablo.
- Cada respuesta con veredicto llega al informe de sesión como una línea `prueba` (`clave`, `veredicto`, marca `qa`) en `sesiones-<día>.jsonl`; solo se escribe si el servidor está en modo QA. Formato aditivo: la opción de diálogo `qa: { prueba, veredicto }` (pnj v8, evento `prueba`), un tipo de informe nuevo. La huella de la simulación no cambia.
- Documentado en `docs/extender/modo-qa.md`. Prueba: `test/qa-aventura.test.ts`.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (formato aditivo, sin tocar la huella). Commit: rama `feat/qa-aventura`.
- Siguiente: que la pestaña «QA del motor» del taller lea las líneas `prueba` y las muestre.
