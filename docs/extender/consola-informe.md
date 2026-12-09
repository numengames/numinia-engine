# The page's console in the session log (QA gap 4)

What an uncaught error or a warning in a player's page leaves in the session log (`sesiones-<day>.jsonl`, T1). One module,
`apps/plaza/consola-informe.ts`, two modes.

| | every player (default) | full mode: `?qa=consola` |
|---|---|---|
| errors sent | first 5 | first 50 |
| characters per text | 160 | 600 |
| stack | no | first 8 lines, 800 characters (`pila`) |
| `console.warn` | not captured | `{ k: "aviso" }`, first 50 |
| payload | `{ k: "error", mensaje, donde }` (as ever) | adds `pila?` and `completo: true` |

The default mode is byte for byte what the page always sent (`test/consola-informe.test.ts` pins it). The pulse's `errores`
counts every error, sent or not.

## Rules

- Messages are untrusted text. In full mode control characters are replaced by spaces (the new lines of a stack stay) and every text is cut before it leaves the page. The server cuts again (`limpiar`: `texto` 160, `textoLargo` 800).
- One report is one WebSocket frame: at most `REPORT_MAX` (1000) bytes with the type byte (`limits.json` `report_max`). If it does not fit, the stack is cut first, then the message, then the place (`ajustar`); a text is never cut under 20 characters. Counted in `resumen().cortados`.
- The server keeps a full-mode report only when it says `completo: true`, under its own budget of `MAX_CONSOLA_QA` (50) per kind and session, apart from the 10 normal errors a session may write and from its 600 reports. A `aviso` without `completo` is dropped.
- A report kind the server does not know is refused and the server log says, once per kind, which ones it accepts (`entrada, carga, pulso, accion, xr, error, aviso`). A new kind: add its shape to `SHAPES` in `packages/server/src/sesiones.ts` and a test line.
- `?qa=` is read as a comma list: `?qa=consola`, `?qa=1,consola`. Nothing else turns it on.

## Reading it

`npm run sesiones` shows, for a session with a stack, `pila del primero: …` (first 3 lines) and `avisos (n): …`. The raw lines are in the JSONL.

## Checking it

- `test/consola-informe.test.ts`: defaults, caps, truncation, stack, control characters, the 1000-byte frame (worst case: 4-byte characters), the server's budget and the unknown kind.
- `tools/e2e-piernas/consola.mjs`: a real page, with and without `?qa=consola`; reads the REPORT frames off the WebSocket.
