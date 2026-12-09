---
"numinia-engine": minor
---

## 2026-12-05 21:10 · modo QA · QA1: un solo interruptor que permite el servidor · hecho
- Qué: primer trozo del modo QA (decisión D-130). El servidor lo permite: `MOTOR_QA=1` (o `startServer({ qa: true })`) hace que `GET /status` diga `qa: true`; sin eso dice `qa: false`. La página solo entonces lista el ajuste «Modo QA» (`qa.activa`, grupo «QA», apagado por defecto, necesita la capacidad nueva `qaPermitida`) y solo entonces lee `?qa=movimiento,graficos,…` (lentes: movimiento, gráficos, consumo, interfaz, accesibilidad, red, funcionamiento; `?qa` solo = todas; una lente que no existe se ignora y se dice). Una sesión de QA lleva `qa: "movimiento,graficos"` en sus informes de entrada y de pulso; una normal escribe informes idénticos byte a byte, y el servidor tira la marca si él no permite QA. Los agentes lo leen en `window.__numinia.qa`.
- Números: `test/qa-modo.test.ts` (8 pruebas: dirección, estado, marca, ajuste oculto sin permiso, forma de la telemetría y dos servidores reales: `/status` y marca guardada o descartada). `/status` gana un campo `qa` al final (aditivo; `test/flota.test.ts` lo fija). Huella de la simulación sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor (variable `MOTOR_QA`, ajuste nuevo apagado por defecto, campo nuevo en `/status`). Commit: rama `ola/qa1`.
- Siguiente: Q2 (la tecla «marca» con foto y consola), el pase de QA remoto (decisión 2 del plan, aún abierta) y que las banderas sueltas (`?medidor`, `?debug`, `?pulso`, `?webgl2`, `MOTOR_QA_TRAZA`) pasen a ser lentes.
