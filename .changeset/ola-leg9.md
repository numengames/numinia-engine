---
"numinia-engine": patch
---

## 2026-12-09 04:30 · e2e · La pierna dardos-enlace vuelve a pasar · hecho
- Qué: la pierna `tools/e2e-piernas/dardos-enlace.mjs` estaba desfasada, no era un fallo del producto. El móvil de la parte 6 llevaba el nombre de navegador de unas gafas (lo pone el runtime emulado) y la página, con razón, tomaba el perfil de VR sin botón «…»; ahora la pierna le da nombre de móvil. El botón «Entrar en AR» de ese móvil, en la Torre, tarda unos 25 s con la máquina cargada: el clic espera hasta 60 s. El título del selector se acepta en inglés o en castellano (desde que los menús van en inglés primero).
- Números: el tiro de B en AR (línea 271) pasó las 3 veces en esta máquina; no se reprodujo el rojo de la ola anterior. La pierna verde 3 de 3 seguidas, solo esta pierna, sin tocar ningún presupuesto.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo una pierna del navegador). Commit: rama `ola/leg9`.
- Siguiente: la pierna tarda unos 5 min con la máquina cargada; una versión más corta.
