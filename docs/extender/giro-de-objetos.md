# Giro continuo de un objeto (`giraEje` + `giraVpm`)

Un objeto de `features/objetos` puede **girar solo** (portales, tubos de teletransporte, molinillos, hélices, una moneda). Es un efecto de
página: se dibuja cuadro a cuadro en el cliente, **no viaja nada por la red, no entra en la simulación (la huella no cambia)** y no se
guarda más que los dos números del objeto.

## Cómo se enciende (solo datos)

En el estado del objeto (`datos/objetos.json`, o lo que escribe el importador), dos campos opcionales:

| Campo | Valores | Defecto | Qué dice |
|---|---|---|---|
| `giraEje` | `"ninguno"`, `"x"`, `"y"`, `"z"` | `"ninguno"` | El eje **suyo** (después de su giro colocado) alrededor del que gira. |
| `giraVpm` | −120 … 120, paso 0,1 | `0` | Vueltas por minuto. Negativo = al revés (positivo = sentido antihorario visto desde el extremo positivo del eje, como three.js). |

```json
["portal-engage", { "value": { "modelo": "<sha256>", "x": 6.1, "y": 121.6, "z": -80.9, "nombre": "Portal Engage", "decorado": false, "giraEje": "y", "giraVpm": 17 } }]
```

Sin los campos (o con eje `ninguno` o velocidad 0) el objeto se dibuja **exactamente igual que antes**: un mundo guardado antes de esta pieza
carga y no gira. Equivalencias útiles: un giro de `0,03 rad` por cuadro a 60 Hz son ≈ 17 vueltas por minuto; `0,01` son ≈ 5,7.

`ajustar`, `duplicar`, `mover` y `girar` conservan los dos campos (la copia gira igual). No hay verbo propio: es un dato del objeto, igual que
`volumen` o `enlace`. (Poner el giro desde el constructor es una historia aparte; hoy se escribe en los datos.)

## Qué hace la página

`features/objetos/client.ts` (`aDibujo`) pasa `gira: { eje, vpm }` al dibujo solo si hay eje y velocidad; `packages/render/src/giro.ts` (puro,
probado sin GPU) decide y `packages/render/src/index.ts` aplica. El ángulo sale del **reloj** (`radianesDeGiro(vpm, ms)`), no de contar cuadros:
un cuadro lento no frena el giro y al volver a mirar el objeto está donde dice el reloj. Se gira **encima** de donde el estado pone el objeto
(como el salto de `reaccion.ts`); al parar, el objeto vuelve exactamente a su sitio.

## Coste y «móvil frío» (AGENTS.md, principio 2)

El motor dibuja solo cuando algo cambia (`view.busy()`). Un giro **sí** obliga a dibujar mientras gira, así que se limita:

- **Solo si se ve:** a menos de `GIRO_ALCANCE_M` = 40 m (el mismo alcance que la animación de un clip, `ANIMATE_WITHIN_M`) **y** por delante de la
  cámara (el mismo cálculo barato que usan las personas que viven; en XR siempre cuenta). Lejos o a tu espalda no se mueve ni despierta el bucle.
- **Con «Reducir movimiento»** (`accesibilidad.menosMovimiento`, que por defecto sigue la preferencia del sistema) **no gira nunca**.
- Un objeto oculto, llevado en la mano o agarrado por el editor tampoco gira.
- Se respeta el tope de cuadros del aparato: el giro no pide más cuadros, aprovecha los que ya se dibujan.
- Un objeto `fijado` que gira sale de la malla fusionada de las cosas fijas (que no se mueven); los demás siguen igual.
- Coste en la red: dos campos más por objeto al entrar en una zona. Medido con `test/objetos.test.ts` («joining a zone…», 2.000 objetos): 247,2 kB antes → 251,5 kB después (≈ 2 bytes por objeto, 2026-12-04, PC cargado). `limits.json` (`objects_join_kb_at_max`, 186,8 kB de 2026-10-15) ya iba por debajo de la medida de antes de esta pieza y no se toca aquí.

Sin medir: el coste en un móvil real con muchos objetos girando a la vez (la prueba cubre la decisión, no el calor).

## Accesible

No hay verbos ni sucesos nuevos. El objeto sigue siendo una tarjeta (`state.card`: nombre, lugar, acciones). El giro es solo presentación: nada
que un lector de pantalla o un agente necesite anunciar. Para una página con «reducir movimiento» no hay ninguna diferencia más que que está quieto.

## Pruebas

`test/giro-objeto.test.ts`: la decisión pura (eje, velocidad, signo, vuelta, alcance, «reducir movimiento», detrás, oculto), el esquema (defecto
quieto, tope y paso), el dibujo (sin campos = idéntico a antes), un mundo guardado que llega a la página con el giro, uno guardado antes de los
campos que no gira, y que la copia gira igual.
