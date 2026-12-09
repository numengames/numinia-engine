---
"numinia-engine": patch
---

## 2026-12-08 02:55 · constructor · Pierna de navegador: tres cosas se mueven de un arrastre y un solo Ctrl+Z las devuelve · hecho
- Qué: nueva pierna `tools/e2e-piernas/constructor-deshacer.mjs` (ratón y teclado de verdad, dos contextos = dos invitadas). Coloca tres bloques por la API de la página, los selecciona, arrastra la flecha X del grupo una vez y comprueba en la segunda pestaña que los tres se movieron el mismo tramo; un Ctrl+Z los devuelve a la vez (A y B), un Ctrl+Y los vuelve a mover, otro Ctrl+Z los devuelve, y borra los tres. Cierra el resto de M22 «dos bloques encajan + tres seleccionados se deshacen de un paso»: el encaje y el giro/escala de grupo ya los cubría `constructor-grupo.mjs`; faltaba el mover de grupo.
- Números: pierna en verde 3 de 3 (≈ 41 s cada una con la máquina cargada, carga 16); sin cambios de código del motor ni de formato.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/rb1`.
- Siguiente: ninguno.
