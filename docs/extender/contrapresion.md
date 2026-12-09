# Send backpressure (BP1): a slow link never fills the server's memory

Not a game feature: it is how the instance treats a connection that cannot take what it is sent. Nothing to switch on.

## The rule

Every snapshot round (10 Hz) the instance asks each connection's transport how much it still holds (`Transport.buffered()`; the server's
WebSocket transport answers `ws.bufferedAmount`).

| Condition | What happens |
|---|---|
| holds ≤ `SNAPSHOT_BUFFER_MAX` (64 KiB) | normal: it gets its snapshot |
| holds more | **this connection's snapshot is skipped** this round (snapshots are unreliable and the newest wins; the page already tolerates a gap) and counted: per connection (`Conn.saltados`) and in total (`Instance.snapshotsSaltados`) |
| stays over for `SNAPSHOT_STALL_MS` (10 s, by the instance clock) without dipping under once | the host is asked once to cut it (`InstanceOptions.lento(entity)`); the server closes it with `CIERRE_LENTO` (4007) and terminates the socket after a second, because a full buffer cannot carry the close frame either |
| has no `buffered()` (bots, AIs over loopback, an old transport) | never skipped, never cut |

Never held back, whatever the buffer: WELCOME, CATALOG/FEATURE/STATE, voice, pongs, heartbeats. Only the snapshot is. The simulation and the
fingerprint do not see any of this (nothing here runs inside `step`).

## Numbers

- `/metrics`: `snapshotsSaltados`; `cierres.lento` (4007; the buckets still add up to `conexiones.cerradas`).
- `/metrics.prom`: `numinia_snapshots_skipped_total`; `numinia_connections_closed_total{motivo="lento"}`.
- A page cut this way sees 1006 (the socket is terminated); with the reconnection piece it retries with growing pauses, like any drop.
- The limits are **estimated**, not measured: 64 KiB is about 7 s of the bandwidth budget (70 kbit/s ≈ 8.75 kB/s per client, `docs/SABER.md`) and about 19 s at the
  measured 27 kbit/s per person; 10 s is longer than a tunnel or a lift. Both can be moved per server: `startServer({ bufferMax, atascoMs })`.

## Test

`test/contrapresion.test.ts`: fake transport with a `buffered()` we control (skip while over, resume at the cap, the stall clock and its reset,
cut once, others unaffected, WELCOME delivered, the simulation unchanged, a client gap of four snapshots), and a real server with
`bufferMax: -1` (= «always over»: the deterministic stand-in for a link that never drains) that cuts with 4007 and counts it.
