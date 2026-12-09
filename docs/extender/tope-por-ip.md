# Connection cap per network address (O4a)

One machine opening hundreds of sockets can fill a world (its `aforo`) or starve the tick. The server counts the
connections each network address holds and closes the ones past the cap. Nothing in the simulation, the wire format or the
fingerprint changes: the door decides before the connection becomes a player.

## Switch

| Variable | Meaning | Default |
|---|---|---|
| `MOTOR_MAX_CONN_IP=<n>` | Most connections one address may hold at once. `0` = no cap. Not a whole number from 0 to 10000: the server does not start and says what to write. | `20` |
| `MOTOR_PROXY_CONFIABLE=si` | Every connection comes through the operator's own reverse proxy: the address is the LAST entry of `X-Forwarded-For`. | off |

The default is published in `limits.json` (`connections_per_ip`, state `config`) and in `docs/FICHA-TECNICA.md`.
20 is a choice (a classroom, a café or a VR meetup behind one NAT fits), not a measurement.

## Which address counts

- A socket from outside: its own address.
- A socket from this machine WITH an `X-Forwarded-For` header (a proxy such as the fleet's Caddy): the last entry, the
  one the proxy wrote itself. The first entries are whatever the client claimed and are never believed.
- A socket from elsewhere with that header: the header is ignored (nobody chooses their own address), unless
  `MOTOR_PROXY_CONFIABLE=si`.
- A local socket with no forwarded address (development, `tools/swarm.sh`, QA, bots and the MCP bridge on this machine):
  never capped.
- IPv6 counts by its first 64 bits; IPv4-mapped IPv6 counts as IPv4.

## What a refused client sees

The socket closes with code **4006** (`CIERRE_TOPE_IP`, `packages/net`) and the reason
`too many connections from your address (max N): close other tabs or devices, or raise MOTOR_MAX_CONN_IP`.
The plaza shows the same in its language (the `mundo-lleno` alert). `/metrics` counts `conexiones.rechazadasIp` and
`/metrics.prom` has `numinia_connections_total{result="rejected_ip"}`. A refused connection is never counted as accepted.

## Code

`packages/server/src/tope-ip.ts` (pure: `leerTopeIp`, `claveIp`, `ipDeConexion`, `crearTopeIp`, `motivoTopeIp`),
wired in `server.ts` where the full-world check is. Tests: `test/tope-ip.test.ts`.

## Not in this slice

A signed ticket to enter an instance, a cap on messages per second per connection beyond what the transport already
has, and export / delete of one's own data (the rest of O4).
