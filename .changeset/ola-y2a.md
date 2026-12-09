---
"numinia-engine": patch
---

## 2026-12-08 05:50 · inventario · el arma portada en la mano, comprobada en dos páginas (Y2, parte 1) · hecho
- Qué: el arma portada ya se dibujaba en la mano derecha del avatar de cada página (estado compartido `a:<entidad>` que
  decide el servidor; hueso `rightHand` si el avatar es VRM, a un lado de la cápsula si no). Esta parte lo deja probado:
  una prueba unitaria de dónde se engancha (hueso, cápsula, el bien de la misma mano espera, cuerpo oculto o ausente,
  modelo que falla) y una pierna del e2e con dos páginas (otro invitado) en la que una misión entrega un arma `objeto@1`,
  se equipa y la ven las dos páginas, y al guardarla desaparece de ambas. No cambia código del motor ni formatos.
- Números: `test/puestos-arma.test.ts` (5 pruebas) y `tools/e2e-piernas/arma-mano-dos.mjs` (14 comprobaciones). Huella de la sim intacta.
- Consumo: sin medir · claude-sonnet-5-5.
- Cambio: patch. Commit: branch `ola/y2a`.
- Siguiente: Y2 partes 2 y 3 (la reliquia como ficha V1; arrastrar y soltar en el panel).
