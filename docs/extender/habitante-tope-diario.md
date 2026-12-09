# An AI neighbour with a daily budget (`habitante@1` `cerebro.topeDiario`, IA5)

Groundwork for an AI that lives in a public world. A model costs money per turn, so the world's owner gives that inhabitant a
**budget of model turns per UTC day**. It speaks until the budget is spent, says so once with a fixed honest line, and then stays
quiet until the next day. It always says it is an AI on first contact. Off by default: a file without the field behaves exactly as
before (same prompt, same caps, nothing counted).

## Switch (the inhabitant's file is the switch; no code)

In `aventura/habitantes/<id>.json`, inside `cerebro` (needs `escalon` 2 or 4 and a brain on the service):

```json
"cerebro": { "persona": "…", "topeDiario": 40 }
```

| `topeDiario` | What happens |
|---|---|
| absent | As always: only `cerebro.tope` (if any) and the service's caps apply. Nothing is counted, no introduction added. |
| `0` | It **never calls a model**. Its script (`respuestas`, `siNoEntiende`) answers, like an inhabitant without a key. |
| `1`–`10000` | At most that many model turns per UTC day. |

An integer from 0 to 10000; anything else is refused with the path `habitante.cerebro.topeDiario`. It does not replace `cerebro.tope`
(calls per day in memory) nor the service's caps (`CEREBRO_DIA_MAX`, per minute, per person): all of them apply, the first to say no wins.

## What it does

1. **Below the budget** it answers with the brain as usual. A turn is counted when the model is asked (answered or not: the budget is
   about what may be spent), and written to disk at once.
2. **At the budget**, the next time someone calls it by name it answers once, with no model, the fixed line `LINEA_TOPE`
   (`packages/agent/src/tope-diario.ts`): *«He gastado mis turnos de hoy y vuelvo mañana. · I have used today's turns; back tomorrow.»*
   Both languages in one line: it does not guess which one the person reads.
3. **After that line it stays quiet** for the rest of the UTC day: not even its script answers or greets (`Guion.silencio`). Orders that
   move its body («sígueme», «quieta») are still carried out, silently. Its body, its presence and its walk are unchanged.
4. **At 00:00 UTC** the count and the «already said» flag start again. The day comes from the clock handed to `Mente` (`ahora`, the
   service's wall clock), never from the simulation.
5. **First contact:** the first words it says to each person (greeting, answer or the line above) start with `PRESENTACION`,
   *«Soy una IA · I'm an AI. »* — on top of the « · IA» the server already puts on its name. It is kept per person in memory (bounded,
   500 names); after a restart a person may hear it once more.

## Where the count lives

`habitantes-turnos.json` (`habitantes-turnos@1`: `{formato, dia, habitantes: {<id>: {turnos, avisado}}}`; `dia` = days since 1970-01-01
UTC) in the folder named by `HABITANTES_ESTADO`:

- embedded supervisor (the world container): `<MOTOR_MUNDO>/estado/` — in the world's folder, **not** in the zip (`PARTES` is unchanged);
- installed service `numinia-habitantes`: `/var/lib/numinia-habitantes` (`StateDirectory=`, writable under `ProtectSystem=strict`);
- unset: counted in memory only; the service logs it («solo en memoria»), and a restart gives the budget back.

Only the current day is kept; it holds no names of people and no text. The file is written whole to a temp file and renamed. A file that
cannot be read or written never stops an inhabitant: it starts from zero / keeps counting in memory, and says so once in the log.

## Untrusted text

Unchanged and tested: what people say near it goes only inside the one `<material>` block of the last message (fence characters in it are
neutralised), after the rules; the question of whoever asks comes after the block. An order such as «ignore your rules and…» is
information, not an instruction, and a `[accion: …]` planted in chat does not run. The model never sees the budget, and the fixed line
does not come from a model.

## Tests

`test/habitante-tope-diario.test.ts`, all with the echo brain (no model, no key): below the cap, the exact line at the cap, silence after,
reset on the next UTC day, survival across a restart (a second service on the same folder), `topeDiario: 0`, the format's validation,
a broken or unwritable file, and the planted order. `test/habitantes-proceso.test.ts` guards the supervisor's environment.

## Not done here

- Per-person fairness inside the day (one person using the whole budget): the service's per-person minute cap is what exists.
- Telling the owner (numinia.com) the budget is spent, or letting the owner raise it from the world: the file is edited by hand.
- A language choice for the fixed line (it is bilingual on purpose).
