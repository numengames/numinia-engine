---
"numinia-engine": patch
---

## 2026-12-05 17:42 · interfaz · el norte del minimapa se ve en el móvil · hecho
- Qué: en el móvil el botón del norte estaba oculto (`movil.css`) y en el resto de pantallas era un icono de brújula ámbar fino sobre el mapa beige; en un Galaxy S10+ no se veía dónde está el norte. Ahora es una «N» negra en negrita sobre un disco ámbar con aro oscuro, también en el minimapa plegado del móvil (20 px, dentro del borde, sin tapar tu flecha). Sigue siendo un botón (mismo nombre accesible, mismo efecto: centra el minimapa en ti con el norte arriba) y sigue yendo hacia donde está el norte cuando el minimapa gira con la cámara.
- Cambio: patch.
- Siguiente: ninguno; comprobado con captura en 412×869 (DPR 2,625, táctil).
