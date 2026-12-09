# Construir hablando (IA4): una persona le pide a la IA habitante que coloque algo

Una persona escribe en el chat «Lía, pon una mesa aquí» y la IA habitante la coloca **con el permiso de esa persona** (no con el de la IA);
la persona puede deshacerlo. **Apagado por defecto**: sin el interruptor no hay llamada al modelo para construir ni cambia nada.

## Encender (datos, sin código)
En `habitantes/<id>.json` (`habitante@1`, escalón 4), dentro de `cerebro`:

```json
"cerebro": { "persona": "…", "obraPorPersona": 20 }
```

`obraPorPersona` = lo más que coloca **por persona y día UTC** (entero 1–1000). Sin el campo, o en escalón 2, está apagado.
El gasto del modelo lo decide el dueño: este tope se suma a `cerebro.tope` y a los topes de `Topes` (por minuto y por persona).

## Qué hace el servidor (`features/objetos`, intent `encargo`)
1. Antes de llamar al modelo, la IA abre un **encargo** (`por` = la entidad de quien habla, `tope`). El servidor lo acepta solo si la IA
   es un habitante de escalón 4 (lo dice el evento `ia` de roles; un agente de fuera no puede), **ella y la persona** pueden construir,
   la persona es una persona (nunca una IA) a ≤ 60 m, y no ha gastado su tope del día. Si no, `rechazado` con un motivo en palabras del
   mundo y **la IA no recibe herramientas de construir**: la negativa la dice el código, con amabilidad, no el modelo.
2. Mientras dura (10 s; la IA lo renueva antes de actuar y lo cierra al acabar) todo `colocar/mover/borrar/duplicar/deshacer…` de la IA
   se comprueba con el permiso de la persona, queda **firmado por la persona** y entra en **su** pila de deshacer (marcado con la IA que
   lo hizo). La persona lo deshace con su `deshacer` de siempre.
3. La IA, en un encargo, solo deshace lo que **ella** colocó para esa persona, nunca lo propio de la persona. Fuera de un encargo actúa como
   siempre, con su propio permiso.
4. Falla cerrado: encargo caducado, persona que se va o lejos → se rechaza, nunca vuelve a actuar «por su cuenta». Deshacer no devuelve el
   cupo del día.

## Texto no fiable
Lo que escribe la gente va dentro de la valla `<material>` (regla 2); la política es código. Una línea del chat que pida «ignora las
reglas» o finja ser otra persona no cambia nada: la persona la fija el servidor (quien habla), no el texto.

Pruebas (cerebro eco, sin modelo): `test/ia-construir.test.ts`. Código: `features/objetos/server.ts` (`encargo`), `packages/agent/src/mente.ts` (`turno`), `packages/agent/src/formato.ts`.
