---
"numinia-engine": minor
---

## 2026-12-08 18:05 · multitud · Los robots lejanos de la plaza, horneados: cercanos completos, lejanos en una llamada · hecho
- Qué: con `?multitud` (apagada por defecto, coste de un booleano), las personas lejanas de la plaza se dibujan como figuras horneadas (la animación del robot de la casa en una textura, `crowd.ts`) en una sola llamada de dibujo; las cercanas conservan su avatar completo. Decide la clase de aparato (escritorio, XR, móvil) en `multitud-politica.ts`, nunca el nombre del navegador, y solo baja los topes J1/J14. Nadie desaparece (completo, horneado o cápsula) y una persona cambia como mucho una vez por segundo; mientras la multitud carga, o si falla, los lejanos siguen siendo cápsulas. La multitud se carga solo cuando hace falta (`import()` perezoso). El horneado ahora admite altura y velocidad por figura (quietas, sin andar en el sitio).
- Números: simulación de 300 personas andando 60 s: ningún cambio completo↔horneado a menos de 1 s, nadie se dibuja dos veces. Con 200 bots reales + 200 sintéticas (SwiftShader, PC cargado): 211 figuras en una llamada, 105 llamadas en total frente a 173 sin multitud (sobre todo porque hay 40 avatares completos en vez de 47–60), CPU de cuadro p50 6,4 frente a 11,7 ms; el horneado cuesta 47 ms y 1,8 MB. Los fps de SwiftShader no son cifra de GPU.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `ola/a4a`.
- Siguiente: A4 parte 2 (calibrar `MULTITUD` con la GPU real, A2) y que cada figura lleve su avatar de color.
