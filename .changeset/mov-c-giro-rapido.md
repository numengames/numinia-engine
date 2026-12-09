---
"numinia-engine": patch
---

## 2026-12-05 09:40 · movimiento · El cuerpo mira hacia donde va, enseguida · hecho
- Qué: al cambiar de dirección el cuerpo tardaba unos 0,3 s en ponerse de cara (hasta 75° de desalineo en un giro de 90° andando). Ahora andando tarda ~0,15 s (medido desde que se aprieta la tecla), y el desalineo máximo baja a ~52°. Corriendo, el límite es la propia simulación, que gira la velocidad en ~0,15 s.
- Cómo: `TAU_GIRO` 0,12 → 0,035 s y un tope de giro de 22 rad/s (`GIRO_MAX_RAD_S`) para que ningún fotograma dé un latigazo (como mucho ~21°); `girarHacia` acepta el tope. Girar parado (`rumboFijo`: sentarse, pescar) no cambia.
- Consumo: n/d (subagente).
