# Movedor «paso»: un engranaje, una manecilla, una corredera que suma un paso fijo por orden

`features/movedores` ya llevaba cosas de una postura a otra: `vaiven` (va y vuelve solo) e `interruptor` (va a B y vuelve a A con cada orden).
El tipo **`paso`** es el que **acumula**: cada orden suma **el mismo paso** (metros y/o grados) a donde está, y lo recorre en `duracion`
segundos. Tras *n* órdenes descansa en `A + n · paso`. Sirve para un engranaje que gira un diente, una manecilla que avanza un minuto, un
contador que desliza una muesca. Lo decide el **servidor** (todos lo ven igual, a la vez); la página solo dibuja lo que llega.

## Cómo se enciende (solo datos)

En `entorno/movedores.json` del mundo (`numinia-engine/movedores@1`), una línea con `"tipo": "paso"`:

```json
{ "schema": "numinia-engine/movedores@1", "movedores": [
  { "id": "engranaje", "nombre": "Engranaje", "modelo": "<hash del GLB>", "tipo": "paso",
    "ax": 12, "ay": 3, "az": -4, "prz": 45, "ciclo": 8, "duracion": 0.5, "evento": "engranaje-gira" },
  { "id": "minutero", "nombre": "Minutero", "modelo": "<hash del GLB>", "tipo": "paso",
    "ax": 0, "ay": 20, "az": 0, "prz": -6, "ciclo": 60, "duracion": 0.3, "espera": 0.7 }
] }
```

| Campo | Para `paso` |
|---|---|
| `ax,ay,az` (+ `arx,ary,arz`) | La postura de partida (A). **No hace falta B** (`bx…`): si falta, vale A. |
| `px,py,pz` | Metros que suma cada orden (−100 … 100, por defecto 0). |
| `prx,pry,prz` | Grados que suma cada orden (−360 … 360, por defecto 0). Hace falta **al menos un paso distinto de 0**. |
| `ciclo` | Cada cuántos pasos vuelve a A (entero 0 … 100000; 0 = nunca). Con 8 pasos de 45° el engranaje da una vuelta y sigue. |
| `duracion` | Lo que tarda cada paso (s, 0,2 … 120). |
| `espera` | Con `espera` > 0 el movedor **se manda solo** un paso cada `espera` segundos, al terminar el anterior (una manecilla: `duracion` 0,3 + `espera` 0,7 = un paso por segundo). Con 0, solo anda cuando se le ordena. |
| `radio` | Desde cuánto se puede ordenar con «usar» (m, por defecto 2,5). |
| `evento` | Nombre que oye el cable al terminar un paso (ver abajo). |

Los campos `px…ciclo` en una línea que **no** es `paso` se rechazan con su motivo (esa línea no se usa), igual que cualquier otro campo mal puesto.

## Quién da la orden

- Una persona cerca: «E: usar» (el mismo verbo `activa` del interruptor, `spoken`: «activar el movedor»), o un agente con el mismo verbo.
- El cable: el receptor `mueve` con el id del movedor (sin comprobar distancia: lo manda el servidor).
- El propio movedor, con `espera` > 0.

Una orden **mientras ya se mueve** se rechaza («ya se está moviendo»); no se acumulan en cola. Si sin `ciclo` el siguiente paso sacaría la pieza
de los ±2000 m que caben en el estado (o pasaría de 100000 pasos), se rechaza con «ha llegado al final de su recorrido»; con `espera` se
detiene en su última postura.

## Qué se ve y qué se oye

- Los ángulos se publican **envueltos en [−180°, 180°)** (la misma orientación; un engranaje que lleva mil vueltas no se sale del rango). La
  orientación de arranque (`arx…`) sí puede ser de ±1080.
- Entre dos descansos se publican posturas intermedias unas 5 veces por segundo (como el resto de movedores); la página no inventa nada.
- **Con `ciclo`**, el último paso del ciclo termina en A: con giros de una vuelta entera (8 × 45°, 60 × 6°) no se nota; con una traslación la
  pieza **salta** de vuelta a A (usa giros para ciclos continuos).
- `llegada` (a quien está cerca, el cable la oye con `evento`) lleva ahora también `paso` (cuántos pasos lleva; 0 al volver a A). Un `paso` que se
  manda solo y **no tiene `evento`** no emite nada: un reloj que avanza cada segundo no llena de avisos a un lector de pantalla. Si le pones
  `evento`, anuncia cada paso («{nombre} ha llegado»): hazlo solo si lo quieres.
- `lado`: `a` mientras está en la postura de partida (0 pasos), `b` en cuanto ha dado alguno, `entre` mientras se mueve.
- El estado cuenta lo que lleva en `pasos`; **no se guarda**: al reiniciar el servidor vuelve a 0 (A), como cualquier movedor.

## Accesible

No hay verbos ni sucesos nuevos: `activa` (spoken «activar el movedor»), `llegada` (announce «{nombre} ha llegado», silencio si se mueve solo
sin `evento`) y `rechazado` (announce con el motivo) ya estaban. La tarjeta (`state.card`) sigue ahí con «usar {nombre}». Quien tenga
«reducir movimiento» ve el movedor saltar de postura en postura igual que antes: el movimiento es del mundo, no un adorno de la página.

## Coste

Nada en la simulación (la huella no cambia) y nada por cuadro en la página. En el servidor, un movedor `paso` en reposo cuesta una resta por
tick (solo si tiene `espera`); mientras se mueve, publica 5 veces por segundo como los demás. El estado de cada movedor lleva 8 campos más
cada vez que se publica (sin medir los bytes); el tope sigue siendo 24 movedores por mundo. Sin medir bajo carga (misma estimación que los otros tipos).

## Pruebas

`test/movedor-paso.test.ts`: la cuenta (`poseDePaso`, `envolver`), el lector del fichero (qué se rechaza y con qué motivo), un engranaje que gira
un diente por orden y da la vuelta, una orden a mitad de paso, una corredera hasta el final del recorrido, `ciclo`, un minutero que se manda solo
(con y sin `evento`) y que `vaiven` e `interruptor` siguen igual.
