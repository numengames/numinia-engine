---
"numinia-engine": patch
---

## 2026-12-08 03:50 · e2e · la voz de una IA, comprobada en un navegador · hecho
- Qué: nueva pierna `tools/e2e-piernas/ia-habla.mjs`. Arranca un servidor con un agente registrado y el lanzador real del puente
  (`tools/mcp-mundo.ts --voz-cmd`) con un programa de voz falso (un seno de 800 ms; sin modelo ni voz real, nada se graba). Dos páginas
  sin micrófono: una junto a la IA y otra a 45 m. `hablar` «cerca»: la cercana lee la línea y recibe las 40 tramas, la lejana ni línea ni
  tramas; `hablar` «zona»: la lejana lee la línea pero sigue sin tramas; control: al volver junto a la IA recibe las 40.
- Cambio: solo una pierna de prueba y una línea en su README y en `docs/extender/voz-de-una-ia.md`; el código del motor y de la página no
  cambia (la pierna lee los contadores que ya existen: `__numinia.voz.estado.recibidas` y `__numinia.chat.lineas`). Es lenta
  (`// e2e-lenta`, ~30 s): `tools/auto.sh e2e` la salta salvo con `E2E_LENTAS=1`.
- Números: 3 pasadas seguidas verdes con la máquina cargada (load ~11): 40/0/40/0/40/40 tramas en cada una.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: rama `ola/ia7` (sobre `ola2/ia2`).
- Siguiente: ninguno; el sonido real de la voz en el altavoz de la página no se ha escuchado.
