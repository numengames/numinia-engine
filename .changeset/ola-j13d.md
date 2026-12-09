---
"numinia-engine": patch
---

## 2026-12-08 16:35 · mapa · en VR el mapa solo lee los marcadores mientras el menú de la muñeca los enseña · hecho
- Qué: desde J13c el reloj del mapa leía los marcadores 5 veces por segundo en VR aunque el menú estuviera cerrado y nadie los mirara. Ahora lee solo si el menú de VR está abierto en «Lo cercano» o «Mapa» (`vrNecesitaMapa`, `packages/client/src/mapa.ts`); con el menú cerrado, o en otra sección, la vuelta no lee nada y solo comprueba si has llegado al destino (una distancia, y solo si hay destino). En 2D no cambia nada.
- Cómo: al abrir, quien lee primero (el panel al pintar, un agente con `mapa.marcadores()` o `menuVR.cerca.filas()`) provoca una sola lectura antes de ver nada, así que lo primero que se pinta ya es de ahora. `mapa.stats()` suma `quietas` (vueltas sin leer) y `msLeer` (lo que costaron las lecturas).
- Números: con 50 marcadores en el emulador de Quest 3 una lectura cuesta 0,026 ms (≈ 0,13 ms por segundo a 5 Hz, ≈ 0,002 ms por cuadro a 72 Hz): el ahorro es real pero pequeño, y por debajo del ruido de la medida por cuadro con la máquina cargada (carga 14). Pruebas unitarias `test/mapa-reloj-xr.test.ts` (9, 4 nuevas) y la pierna `menu-vr-cerca` ampliada (cerrado no lee, B anda y el primer lector ve la distancia de ahora, abierto vuelve a 5 Hz, en «Tú» no lee); sin la puerta la pierna falla.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: rama `ola/j13d`.
- Siguiente: si aparece una fuente de marcadores pesada, esta puerta ya evita pagarla con el menú cerrado.
