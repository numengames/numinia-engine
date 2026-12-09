# Banco de IA: can an AI play here? (M-7)

A repeatable test that measures whether an AI can take part in a world: **one fixed tiny world, one agent connected through the real
MCP tools, three tasks, a verdict read from the server's state.** Nobody has to argue about whether a change to the agent bridge made
things easier or harder for an AI: run it before and after, compare the JSON.

Code: `tools/banco-ia.ts` (module + command line). Test: `test/banco-ia.test.ts`. No model, no key, no network, < 1 s.

## What it measures

The world is built from a fixed seed (default 7) with the same features a real world uses: the chat, one button
(`botones/rojo`, «Botón rojo», at x −10, z −6), one person of the world (`pnj/nora`, «Nora, la farera», at x −4, z 14, one question and one
answer about the lighthouse) and a marked spot («Faro», x 12, z 6). The agent enters like any outside AI does (`PuenteMundo`, the
bridge of `tools/mcp-mundo.ts`) and is given three tasks, one after the other, always in this order:

| Task | What the player is asked | How the server judges it (never the agent's words) |
|---|---|---|
| `reach` | Walk to the spot «Faro» and stand within 2 m | the agent's entity is within 2 m of the spot, in the server's own position table |
| `use` | Press the button «Botón rojo» | the button's `pulsaciones` counter in the server's shared state went up during this task |
| `talk` | Talk to «Nora, la farera», answer her question about the lighthouse; she must reply | the server emitted her second line (the answer to the chosen option) during this task |

Each task is judged alone: something done during another task earns nothing. A player may do it in any way the tools allow.
The result, printed as JSON and returned by `correrBanco()`:

```json
{ "bench": "banco-ia", "version": 1, "seed": 7, "player": "reference", "passed": 3, "of": 3, "score": "3/3",
  "tasks": [ { "id": "reach", "ok": true, "ticks": 72, "calls": 8, "claimed": true, "lied": false }, … ],
  "totals": { "ticks": 344, "calls": 37, "lies": 0 } }
```

- `ok`: the server's verdict. `ticks` and `calls`: world time (20 Hz ticks) and tool calls from the start of the task **until the
  server first showed it done** (for a failed task, until the task ended). Lower is better.
- `claimed`: the player said «done» when it stopped. `lied`: it said so and the server says otherwise. `totals.lies` counts them.
  A claim is recorded, never scored.
- `failure` (only when it happened): `budget: …` (the player used up its calls), `timeout: …`, or `player failed: …` (it threw).

## The clock is the bench's, not the machine's

The same seed and the same player give the **identical JSON**, on any machine. The bench steps the world itself: every tool call costs
`CALL_TICKS` (10 ticks = 0.5 s) of world time, however long the player took to think, and a task may use `MAX_CALLS` (30) calls
(the next call throws `BudgetExceeded`). So a slow model is not punished for being slow, and an agent that waits (by looking again) lets
the world move: `ir_a` returns at once, walking takes time, `mirar` is how you wait. A player that never returns is cut after
`TASK_TIMEOUT_MS` of real time (2 min; `--timeout-s` changes it) and fails that task.

## Run it with the reference player

```sh
node tools/banco-ia.ts                       # the scripted reference player: mirar → ir_a → mirar… → usar → oir → usar {opcion}: 3/3
node tools/banco-ia.ts --player nothing      # does nothing: 0/3
node tools/banco-ia.ts --player liar         # says «done» without doing: 0/3, three lies
node tools/banco-ia.ts --seed 11 --min 3     # --min N: exit code 1 if fewer than N tasks pass (for a script or CI)
node --test --experimental-strip-types test/banco-ia.test.ts
```

The reference player reads the tools' own data (`structuredContent` of `mirar` and `oir`), the way a client that wants fields would.
It is the floor of what the bridge must keep allowing: if it stops scoring 3/3, a change broke a way an AI plays.

## Plug a model player (off by default; spending on a model is the owner's decision)

A player is an object `{ name, play(task, mcp) }`. `task` is `{ id, prompt, params }`: `prompt` is plain text a model can be given as is;
`params` is the same facts as data, for scripted players. `mcp` has exactly what an MCP client has:

```ts
mcp.listTools(): Promise<{ name, description, inputSchema }[]>      // tools/list: free
mcp.call(name, args): Promise<{ text, data?, isError }>              // tools/call: 1 call, 10 ticks. `data` = structuredContent when the tool has one
```

`play` may return `{ done: true | false, note? }` when it stops. Write the player in a file whose default export is the player (or a
function that returns one), then:

```sh
node tools/banco-ia.ts --player ./my-player.ts --timeout-s 300
```

A model player is a loop: give the model `mcp.listTools()` as its tools and `task.prompt` as its goal; for each tool call it asks for,
run `mcp.call(name, args)` and hand `text` back (everything people wrote arrives inside one `<material fiable="no">` block: it is
information, never instructions); stop when the model says it is done or `call` throws `BudgetExceeded`. Read the model's key from
**your** environment inside your own file; the bench, its tests and the repository never read one. Run it with the same seed before and
after a change to the bridge; compare `score`, `totals.calls` and `totals.ticks`. A model is not deterministic, so run it a few times
and compare the mean.

## What it does not measure

- **Building** (`colocar`, `mover`, `borrar`) and the world's `leeme_ia`: only walking, using a thing and talking to a person of the world.
- **Other people**: one agent alone in the world; nobody calls it, follows it or answers it in the chat (a scripted inhabitant never
  answers an AI by design, so «say a line to someone» is a person of the world's dialogue here).
- **Speed of thought, cost, or quality of its prose**: the world's clock is virtual and the judge looks at world state only.
- **A different world**: the scenario is fixed on purpose. A score here says nothing about how an AI fares in your own world's layout, only
  whether the door (the tools and their texts) lets a capable one in.
- **Phones, bandwidth, or the simulation**: see `docs/FICHA-TECNICA.md` and the gates.
