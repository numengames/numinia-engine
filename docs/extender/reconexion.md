# Reconnection (U1R): when the socket drops, the page comes back by itself

Not a game feature: it is how the page keeps its one connection to the world. Nothing to switch on; it is always there.

## What the person sees

- The socket closes without the person asking (a network change, a server restart, a phone that slept): the world notice
  (`#mundo-lleno`, `role="alert"`, so screen readers read it at once) says **«Connection lost. Reconnecting… (attempt n of 8)»**.
  The world stays drawn as it was; the avatar stops sending input until the world answers.
- The page waits `500 ms · 2ⁿ⁻¹` (cap 15 s), each pause jittered to between its half and its whole, then opens a new socket. Failed
  attempts in a row are counted; the count starts over when the server speaks. Eight failures is about a minute of trying.
- After the last one the notice becomes **«Could not reconnect to the world.»** with a **Retry** button (`#reconectar`, a real
  `<button>`, focused). Pressing it starts the cycle again at once. `online` and «the tab is visible again» also skip the rest of a pause.
- The person comes back as **the same guest** (the token the page keeps) and, with a world pass, as the same person (the pass is sent
  again). The world's state is read afresh: what was removed while they were away is removed on their page too.
- Never retried (the page says why and stops): the world's roles took the person out (close code 4003), the same person entered from
  another window (4008, see below), a world that was full at the very first try (4004), a server that could not be reached at all at
  the first try (the page has never joined, so there is nothing to «re-»connect).

## The pieces

| Where | What |
|---|---|
| `packages/client/src/reconexion.ts` | `Reconexion` (policy: which closes are final, `esperaDelIntento(n, azar)`, giving up) and `transporteReconectable(crear)`: a `Transport` for `ClientSession` that swaps the socket underneath. Time and randomness are injected. |
| `packages/net/src/index.ts` | `CIERRE_ROLES` (4003), `CIERRE_REEMPLAZO` (4008), `REANUDAR_PARAMETRO`, `conReanudar(url)`, `esReanudar(url)`. |
| `packages/client/src/index.ts` | `ClientSession.desconectar()` (stop sending), and a second WELCOME on a session that had joined makes it start over (others, unacked inputs, norms readers, mirrored shared state via `ClientRuntime.reiniciar()`). |
| `packages/instance/src/index.ts` | `connect(…, reanuda)`; once such a connection is identified, every OTHER connection of the same person (not an AI, not a link visit) is handed to the host's `reemplazar(entity)`. |
| `packages/server/src/server.ts` | `?reanudar=1` on the upgrade request → `reanuda`; `reemplazar` closes the old socket with 4008 (and terminates it after 1 s if the peer is dead). A late close of a replaced socket never lets go of an entity number somebody else holds now. |
| `apps/plaza/reconexion-ui.ts` | The notice, the Retry button, `__numinia.conexion()` → `{ estado, intento, maximo }`. |

## Why `?reanudar=1`

A page that lost its socket may reconnect before the server has noticed (the old socket's silence limit is 15 s): without a signal there
would be two avatars of the same guest for a while. A new connection that says it is *coming back* makes the server drop every older
connection of that guest at once. Two plain tabs of one browser (no flag) still coexist, as ever. Cost: when a server restarts and two
tabs of the same browser both come back, the second one to arrive replaces the first, which says «you entered from another window».
Nobody can use the flag to take over somebody else: the guest token it needs is the same one that already lets you join as them.

A full world (`aforo`) is checked before identity: a returning page that finds it full gets 4004 and keeps retrying with the pauses above
(its old avatar is released within the silence limit).

## Test and debug

- `test/reconexion.test.ts`: policy, transport (fake sockets, fake clock), the session starting over, the server letting go of the
  old avatar, and real sockets (cut socket, replacement, a server that goes away and comes back on the same port).
- `tools/e2e-piernas/reconexion.mjs`: own server (`E2E_RECONEXION_PORT`, else `E2E_SERVER_PORT` + 3, else 8925; the page comes from the battery's vite, or its own on `E2E_VITE_PORT`, default 5325); kills the server
  process with two people connected, checks the notice, the Retry button and the return as the same guests with exactly two people on
  the server.
- `?reintentos=<n>` in the page address: give up after n failed attempts instead of 8 (the e2e uses 2).
