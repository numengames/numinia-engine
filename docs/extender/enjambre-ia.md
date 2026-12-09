# Many AIs in one world (M-12 groundwork): a repeatable recipe and a measured number

`tools/enjambre-ia.ts` puts N AI agents in ONE world and measures what it costs the server. It is a recipe, not a
benchmark of record: the same command on the same seed does the same thing, so two runs can be compared.

- **Same door as every outside AI.** Each agent is a `PuenteMundo` (`packages/agent/src/mcp-mundo.ts`): its own Ed25519
  key, one `a2` ticket signed per connection, listed in the world's `aventura/agentes/<id>.json`, and the bridge's own
  tools `mirar`, `ir_a` and `decir`. No browser, no model, no key of a real agent.
- **Scripted echo brain** (`cerebroEco`, `tools/lib/enjambre-ia.ts`): look → walk (4–15 m) → say (the last line it heard,
  as `eco: …`, or a short greeting), round and round, one action every 2–5 s (`ritmoMs`). Seeded: the run repeats
  (two runs of 50 agents did 149 / 130 / 143 calls of `mirar` / `ir_a` / `decir` in the 30 s window, both times).
- **Open loop.** An agent never waits for the world before its next pause; the pause is the only clock.
- **Its own server and world.** Unless you point it at one, it makes a throwaway world folder under `$TMPDIR` (seeded like
  any new world, plus one `agente@1` file per agent: public key only) and starts `packages/server/src/main.ts` on
  `--puerto`. The agents' keys come from the seed and are public by construction: throwaway worlds only.

## Run it

```sh
nice -n 19 taskset -c 8-9 node tools/enjambre-ia.ts --n 200 --secs 30 --puerto 9680 --cpus-servidor 6-7 --salida informe.json
```

Give the server cores the agents do not use (`--cpus-servidor`, a `taskset` list) and put the agents on others, or the
report will say the machine, not the engine, was the limit. stdout is one JSON line (`enjambre-ia@1`); progress goes to
stderr; `--salida` also writes it indented. Options: `--n` (default 50) · `--secs` (steady window, 1–30, default 30) ·
`--calentamiento` (s, default 8; the server windows and the agents' bytes before it do not count) · `--semilla` ·
`--lote` (agents joining per half second, default 20) · `--mundo <folder>` · `--url`/`--metrics` · `--preparar`.

To measure a server you started yourself: `--mundo <dir> --preparar` writes the world and the agents' files and stops;
start your server with `MOTOR_MUNDO=<dir>`; run again with `--mundo <dir> --url ws://… --metrics http://…/metrics`
(the server reads `agentes/` when it starts, so prepare before starting it).

## What the report says

| Field | Meaning |
|---|---|
| `dentro`, `fallaron`, `caidos`, `primerError` | agents that got in, never got in, and were let go afterwards (the bridge retried) |
| `servidor.tickP50Ms`, `tickP99Ms`, `tickP99PeorMs` | the server's tick: median of the steady windows' p50 and p99, and the worst window's p99 |
| `servidor.respuestaP99Ms`, `cpuProcesoPct`, `stealMaxPct`, `rssMaxMB` | tick answer p99 (lateness + duration), the server's CPU, host steal, memory |
| `servidor.bytesPorAgenteS` | bytes the server sent per agent per second (its own counter, between the first and last steady window) |
| `agentes.bytesRecibidosPorAgenteS`, `bytesEnviadosPorAgenteS` | the same from the agents' sockets: what each one downloads and uploads |
| `agentes.acciones`, `errores`, `fallosTotal` | tool calls that worked / failed in the window, by tool; failures = errors + never in + dropped |
| `agentes.bucleP99Ms` | the agents' own event-loop delay: high = the generator is the limit |
| `carga` | `uptime` at the end |
| `fiable`, `avisos` | `false` and why when steal or main-thread CPU wait is over 2 % (the gate of `swarm`), the agents' loop p99 over 20 ms, or someone did not get in |

A run with `fiable: false` is a number of the machine: repeat it on quieter cores, never quote it.

## Dev-PC numbers (2026-12-08, shared machine; NOT in `limits.json` or `docs/SABER.md`)

Server on cores 6–7, agents on 8–9, 30 s window, seed 1, load average 3–6 from other work on the same PC:

| Agents | Tick p50 / p99 (worst p99) | Bytes per agent per second | Failures | `fiable` |
|---|---|---|---|---|
| 50 | 0.83 / 2.21 ms (6.48) | 3,464 down · 123 up | 0 | yes |
| 200 | 3.49 / 9.05 ms (12.87) | 4,025 down · 122 up | 0 | yes |

Two earlier 200-agent runs with the server on one shared core read p99 49.7 and 52.5 ms and were flagged `fiable: false`
(main-thread CPU wait 34–35 %, agents' loop p99 37–42 ms): that is the neighbours, not the engine. Not measured yet:
more than 200 agents in one process (the agents' loop is the first thing to saturate; split the run), a real
network, real agents that build.

## Pure parts and the test

`tools/lib/enjambre-ia.ts` holds what has no network or clock: seeded generator, pace, brain, keys, the report's shape.
`test/enjambre-ia.test.ts` checks them (seeding repeats, pace in range, ids/files valid for the world's door, the brain's
cycle, the report's fields and warnings).
