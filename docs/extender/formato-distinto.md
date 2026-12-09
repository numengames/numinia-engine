# A server in another wire format: «the world was updated, reload the page» (J2b)

The server writes its wire format version (`WIRE_FORMAT`, `packages/net`) at the end of `WELCOME`. When the number differs from the
page's own — the world was updated while the tab was open, or the tab is an old cached copy — the two cannot read each other, and a
silent half-working session is worse than saying so.

## What happens

- `ClientSession` compares the number the moment `WELCOME` arrives (`formatoDistinto`, `packages/client/src/formato-distinto.ts`,
  pure). A server from before J2 sends no number: it reads as `0`, so it is «different» too.
- On a difference the session **never joins**: `entity` stays `-1`, `session.formatoDistinto` is `{ servidor, pagina, adelantado }`
  (`adelantado` = who is ahead, `"servidor"` or `"pagina"`), `onFormatoDistinto` fires once, and every later message is ignored. It
  sends nothing (`tick` does nothing before joining).
- The page (`apps/plaza/formato-distinto.ts`, imported statically on purpose: an old page whose lazy chunks are gone must still be able
  to say this) shows `#formato-distinto`: «The world was updated: reload the page.» (es: «El mundo se ha actualizado: recarga la
  página.») with one button, «Reload the page». The box is `role="alert"` + `aria-live="assertive"` so screen readers read it at once, the
  button takes focus (Enter is enough), the HUD is hidden and the socket is closed.
- The same words for both directions: a reload fetches the page the server serves, which has the server's format.

## Tests

`test/formato-distinto.test.ts` (a server of format 1, format 0, a newer format, the same format; nothing sent, nothing read after the
notice); browser: `tools/e2e-piernas/formato-distinto.mjs` rewrites the first `WELCOME` in flight to say format 1, checks the notice
(text, role, focus, no avatar) and that the button reloads into a normal session.

## Bumping the format

Whoever changes the wire format raises `WIRE_FORMAT` as before (see `docs/DETERMINISM.md`); nothing else is needed for the notice.
