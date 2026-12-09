# QA mode: one switch (QA1)

QA mode is the same telemetry pipe with more detail, asked for on purpose and marked. This is slice 1: the switch and the
mark. Marks with a picture (Q2), the full console (Q3), lenses by interval (Q4), the MCP tool (Q5) and a remote pass (Q6) come later.
Nothing here changes the simulation, the wire format or the fingerprint; with QA off, every report is byte-identical to before.

## Who decides: the server

| How | Effect |
|---|---|
| `MOTOR_QA=1` (or `startServer({ qa: true })`) | `GET /status` says `qa: true`. Any other value, or nothing, says `qa: false`. |
| A report with a `qa` mark on a server that did not allow QA | The mark is dropped before it is written. |

A remote pass (the owner of a world lets testers in) is NOT here: until it exists, QA is for a server started in QA mode.

## What the page does (`packages/client/src/qa.ts`)

- The capability `qaPermitida` is `/status`'s `qa`; a late answer sets it late. No answer = no.
- Setting `qa.activa` («QA mode», group «QA», off by default): listed only when `qaPermitida` is true.
- `?qa=movimiento,graficos` switches it on for this load, with those lenses. Lenses: `movimiento`, `graficos`, `consumo`,
  `interfaz`, `accesibilidad`, `red`, `funcionamiento`. `?qa` alone, `?qa=todas` or `?qa=all` is every lens; `?qa=0|no|false|off` is nothing.
  The setting alone, with no `?qa=`, is every lens. An unknown word is ignored and said (console + `ignoradas`). If the server does not
  allow QA, `?qa=` is ignored and the console says so.
- The `entrada` and `pulso` reports of a QA session carry `qa: "movimiento,graficos"` (text, the lenses in the plan's order);
  read them in `sesiones-<day>.jsonl`, `GET /sesiones` and `npm run sesiones`.
- Agents: `window.__numinia.qa` = `{ permitida, activa, lentes, ignoradas, estado() }`.

## Adding a lens

A lens is a word in `LENTES_QA`. What each lens turns on (images, interval captures, the full console) is the job of the later
stories; they read `__numinia.qa.lentes` and ask `lentes.includes("graficos")`. Tests: `test/qa-modo.test.ts`.
