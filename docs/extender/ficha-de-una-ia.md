# The card of an AI (P4b, part 2 · D11)

Every AI in a world (an inhabitant, an organization's AI, an outside agent) now has a card of its own among the things the page lists —
the same `state.card` path every feature uses (rule 1 of `AGENTS.md`). A screen reader, the map's list, an inhabitant's brain, the MCP bridge and
another agent read the same words. Nothing to switch on (the `ia` feature is in every world, R-1); nothing changes on the wire beyond three new text
fields at the end of the `ia` state (`version` 5) and nothing in the simulation: the sim fingerprint is untouched.

## What the card says

`session.features.cards()` lists, for each AI connected now:

| Card field | Value |
|---|---|
| `feature` / `key` | `ia` / the AI's entity number |
| `role` | `persona` |
| `name` | the name the world gave it, with the server's « · IA» mark (`Lía · IA`) — data, one field of its own |
| `description` | Spanish: `Es una IA, no una persona. Modelo mediano. Está activa. Puede: hablar, moverse, hacer gestos y usar cosas y construir.` |
| `en.description` | English: `This is an AI, not a person. Medium model. It is awake. It can: talk, move, make gestures and use things and build.` |
| `at` | none: where it stands is the player's own marker on the map (a second one would draw it twice) |

The sentence (`features/ia/ficha.ts`, pure) always starts by saying it is an AI, then the model's **class** (never its name: no model, small,
medium, large, unknown), whether it is awake, and what it can do from its ladder (`escalon` 0 script · 2 brain · 4 may build) and from what its
roles allow now: it only says «construir» when the world lets it. An AI the world says nothing about (an outside agent) gets the cautious
«hablar y moverse».

`Card.en` is the one addition to the card contract: `{ description }`, the English of the description, same `{field}` holes, validated by
`defineFeature`. `cards()` gives it as a **non-enumerable** `en` property of the card (a card compared or serialised is what it always was); a page in
English reads `c.en?.description ?? c.description`.

## Untrusted text

The sentence is written from closed words only (enums and numbers the server decides): no name and no text a person or a world wrote ever goes into
it. The only free text is the AI's name, and it is the card's `name`: data. Whoever puts it in a model's prompt cleans it and fences it
(STD-050, `<material>`), as with every other card.

## Where it shows

- `features/ia/server.ts` writes `alias`, `resumen`, `resumenEn` with the rest of the entry (identify, a fresh pass, an AI that sleeps).
- `iaPagina.ficha(entity)` (`features/ia/client.ts`, also `__numinia.ia`) gives `{ nombre, es, en }` to a page.
- The map: an AI's marker (kind «agente») carries the card's words as its `detalle`, so the big map's list and detail say what it is, its model and
  what it can do in the page's language.
- `cards()` has no `at` for it, so `Cuerpo.cosas()` (things with a place) does not list it; it is a person, listed by `Cuerpo.cercanos()` with `ia: true`.

## Tests

- `test/ia-ficha.test.ts`: the declaration and its limits, the sentence (every tier, awake and asleep, every model class), the card in a player's
  `cards()` with both languages and no place, leaving removes it, a hostile name stays data, the ladder and model arriving through the roles feature.
- `tools/e2e-piernas/ia-ficha.mjs` (`e2e-lenta`: starts its own server, inhabitants service and page; run it with `node tools/e2e-piernas/ia-ficha.mjs`):
  a real page joins next to Lía and finds her card in `cards()` and her words in the map's marker.
