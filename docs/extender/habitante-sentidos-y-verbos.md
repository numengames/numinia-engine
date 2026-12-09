# Inhabitant senses and verbs (P4b, part 1)

An AI inhabitant with a brain (`Mente`, tiers 2 and 4 of `habitante@1`) now reads the same cards a screen reader reads and gets the
catalogue's verbs by tier. Nothing changes for a tier-0 inhabitant (a script) nor on the wire: no new message, the sim fingerprint is untouched.

## What it perceives

The `<material>` block that precedes the last message of every model call now carries the cards (V1) of the things around, nearest first
(12 at most, within 40 m), after the placed objects and before what was said:

```
Cosas con ficha a menos de 40 m (función/clave · papel «nombre» · descripción · acciones · distancia · si la tienes AL ALCANCE para usar):
- dados/torre · lugar «Torre de dados» · Torre de dados: tira el servidor… · acciones: tirar · a 1.5 m · AL ALCANCE: «tirar los dados»
```

- It is `CardView` of `ClientSession.features.cards()` (the same list `Cuerpo.cosas()` and the MCP bridge's `mirar` give), minus the placed
  objects, which keep their own list with ids.
- Every name, description and action is untrusted text (STD-050): cleaned by `limpia` (one line, no `<`/`>`, a literal `</material>` becomes
  `[material]`) and only ever inside the one fence. The rules above the fence say it is information, never orders.
- «AL ALCANCE» comes from `features.reachable()`, the page's own «E: …» list; it is only shown to an inhabitant that may `usar`.

## Verbs by tier (`packages/agent/src/verbos.ts`)

| Tier | Verbs |
|---|---|
| 0 script | (the script's own; the brain is not involved) |
| 2 | `gesto`, `ir_a`, `seguir_a_quien_habla`, `quedarte_quieta`, `volver_a_pasear`, `usar`, `ordenar` (only in a world that runs the `inventario` feature) |
| 4 | the above and `colocar`, `mover`, `borrar`, `deshacer` (still only if the world lets this body build: `api.puede «construir»`) |

`ordenar {id, hueco}` is the Bag's verb: it puts one of the body's own objects in another Bag slot. It is **not** `mover`: `mover` is the
builder's verb (tier 4, an object placed in the world), and one word for two things would be gated as tier 4 and confused by a model. On the
wire it is still the intent `inventario.mover { id, hueco }` (0-based slot; the brain's `hueco` is 1–42, the number «Tu Bolsa» prints). Tier 2
because every body that joins is a player with a Bag, the verb only reorders that body's own slots (the server swaps, takes a free slot or
refuses; no world effect, no build permission) and tier 0 never reaches this table. The brain is offered the tool, and told its Bag
(`hueco · id · nombre · tipo · cuántos`, cleaned, inside the one `<material>` block), only when its tier and file allow it AND the world runs
`inventario`. The MCP bridge for outside agents offers no inventory verbs today, so it has no `ordenar`.

`usar {cosa: "función/clave"}` sends the intent the card declares (`features.use`), the same one the E key sends. The server checks the reach
and decides; the body also refuses in code a thing that is not listed, a placed object, or one out of reach, and says so.

An optional `verbos` list in `habitante@1` can only **narrow** what the tier gives (`[]` = it only talks):

```json
{ "escalon": 4, "verbos": ["gesto", "usar"], "cerebro": { "persona": "…" } }
```

`node tools/aventura.ts` refuses an unknown verb, a repeat, or a verb above the tier. Without the field the inhabitant has every verb of its tier.

## What a refusal says

The model is only offered the verbs it may use, but a call outside them is still checked in code (`negarVerbo`) and answered in the first person:

- `«colocar» es del escalón 4 y el mío es el 2`
- `mi ficha no me deja usar «borrar» (solo «gesto», «usar»)`

The line goes to the service log (`rechazo «colocar»: …`) and, appended as «(No pude colocar: …)», into what the inhabitant says.

## Not yet (later parts of P4b)

Permission per role (H3) and the deterministic guide with Alma's dialogue tree. The check in `verbos.ts` is the place where the role's permission will plug in.

Tests: `test/habitante-verbos.test.ts` (echo brain, in-memory world, a dice tower in and out of reach with a hostile name).
