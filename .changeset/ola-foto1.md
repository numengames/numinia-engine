---
"numinia-engine": patch
---

## 2026-12-08 04:59 · e2e · La pierna foto: el enlace `#foto=` sí carga; la pierna estaba mal planteada · hecho
- Qué: el producto no está roto. Un enlace `#foto=` abierto en una pestaña nueva carga el mundo y lleva la cámara al sitio (con la primera pestaña cerrada: lista en ~5 s, guía `en-camino`). Lo que agotaba los 60 s era la propia pierna: un navegador sin cabeza deja todas las pestañas «visibles» y dibujando, y con dos mundos a render por software (el primero a 2× de píxeles) la pantalla de carga de la segunda pestaña tarda más de 60 s; la misma URL sin `#foto=` tarda igual. Ahora la pierna deja la primera pestaña en `about:blank` antes de abrir el enlace (un navegador real oculta la otra pestaña y el motor no dibuja en una oculta). Además, el paso `cerrar` mantiene W hasta recorrer 0,7 m en vez de 600 ms de reloj (fallaba bajo carga con 0,45 m). Solo cambia una herramienta de prueba; el motor no se toca y no se ha subido ningún tiempo límite.
- Números: la pierna `foto` pasa 3 de 3 con puertos propios y carga de máquina ≈ 9 (cada pasada tarda unos 3,5 min bajo esa carga).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch (solo herramientas de prueba). Commit: rama `ola/foto1`.
- Siguiente: ninguno.
