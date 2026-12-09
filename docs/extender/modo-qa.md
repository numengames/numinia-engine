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

## The QA checklist inside the world (QA2)

QA mode brings its own adventure, «QA tests»: when the server runs in QA mode (`MOTOR_QA=1`), **any** world gets two judges
(people) standing a few metres from where people appear, and one adventure step per test of the engine's QA checklist. The tester
does the test in the world, then talks to the judge, who asks «How did it go?»: **Passes / Partly / Fails** (or **Skip it**). It is
reachable without a gesture like every adventure (the book, the nearby list, the dialogue's keys and buttons). Outside QA mode
nothing exists and nothing changes: the reader of the world's adventure folders is the same function.

| Piece | Where |
|---|---|
| The list of tests (key, the one-sentence task, the question, English + Spanish) and the two judges' words | `packages/server/src/qa-pruebas.json` (data: add a test = add an entry; keys are the ones the workshop's QA tab uses: `andar`, `correr`, `salto`, `doble-salto`, `escaleras`, `rampas`, `bloques`, `parkour`, `mapa`, `teletransporte`, `chat`, `medidor`, `materiales`, `avatar`, `sonidos`, `carga`, `rendimiento`) |
| Turns that data into a `mision@1` + `pnj@1` per judge and adds them to the world's reader only in QA mode; a world's own file of the same name wins | `packages/server/src/qa-aventura.ts` (`aventuraQA`, `conAventuraQA`), plugged in `server.ts` where `lectorAventura` is built |
| An answer says which verdict it is: pnj@1 option `qa: { prueba, veredicto }`, `veredicto` one of `pasa`, `en_parte`, `no_pasa` (the format refuses any other and says so). The server tells only the page that chose it (event `prueba`, silent) | `features/misiones/` (`formato.ts` `VEREDICTOS_QA`, `server.ts`, `client.ts` `alPrueba`; pnj v8) |
| The page reports it: `{ k: "prueba", clave, veredicto, qa }` | `apps/plaza/main.ts` |
| The session log writes it as a line of `sesiones-<day>.jsonl` — **only with the `qa` mark**, which the server drops unless it runs in QA mode; a known verdict, a plain key, its own budget (200 per session) | `packages/server/src/sesiones.ts` (`SHAPES.prueba`) |

The line: `{"t":"…","sesion":"…","k":"prueba","clave":"escaleras","veredicto":"en_parte","qa":"movimiento,graficos,…"}`. Answering the same test again
writes a new line; **the latest line of a key is the verdict**. Skipping writes nothing. Nothing personal is added (no name, no address).
The workshop's «QA del motor» tab only reads these lines and shows them; it holds no QA logic.

A world may add steps of its own (its own adventure files with `qa` answers work the same everywhere) but QA mode does not depend on the template:
the QA Range is just the default world where it is used. Tests: `test/qa-aventura.test.ts`.
## Graboso clips: kept by the server (QA mode only)

In any world that runs in QA mode (`MOTOR_QA=1`) every clip the tester records **from inside the world** with
the Graboso is also kept by the server: it is part of QA mode, not a separate piece. Nothing records by itself: the tester presses «Grabar» (or its key) as always; the clip is sent
when it is put away (by hand or by the 30–60 s hard cap). Outside QA mode nothing changes: no request, no route, no file.

### What happens

1. The page (`apps/plaza/graboso.ts`, option `qa`) sees a new clip. If QA is permitted AND on (`__numinia.qa.activa`), it sends the clip
   (`packages/client/src/graboso-qa.ts`, `subirClipQA`) to `POST /qa/clip` with the guest ticket, and says aloud (the aria-live line)
   «Clip guardado en la sesión de QA.» or why it could not (the local Descargar / Ver / Quitar keep working either way).
2. The server (`packages/server/src/clips-qa.ts`) writes it under `<MOTOR_MUNDO>/sesiones/clips/clip-AAAA-MM-DD-HH-MM-SS-xxxx.webm`
   (UTC; `.mp4` when that is what the browser made) and adds one line of kind `clip` to `sesiones-<day>.jsonl`:
   `{ t, sesion, k: "clip", fichero, tipo, bytes, segundos, x, z, clase, aparato }`. The client decides nothing but the bytes:
   `segundos` is **what the page claimed** (clamped 0–120), `sesion` / `clase` / `aparato` come from the server's own record of that
   connection, `x`/`z` from the simulation. The file name is made by the server; no path, IP or name is ever written or answered.
3. A tool that closes a QA session (the taller's «QA del motor») reads those lines and files (`sesiones/clips/`) and lists them as the
   session's videos.

### The route

`POST /qa/clip`, body = the clip bytes, `content-type: video/webm` or `video/mp4`, header `x-clip-segundos`, `Authorization: Bearer <guest ticket>`.

| Answer | When |
|---|---|
| 404 (the route does not exist, and `hay` does not list it) | the server was not started in QA mode |
| 405 | the server keeps no sessions folder |
| 401 | no valid guest ticket |
| 415 | not webm / mp4 |
| 413 | over `qa_clip_max_mb` (64 MB; the body is cut) |
| 422 | empty, or the first bytes are not a webm (EBML) / mp4 (`ftyp`) |
| 429 | another clip from the same network address is still arriving (a local socket is never capped) |
| 503 | `CLIPS_QA_A_LA_VEZ` (2) clips arriving at once |
| 507 | the world's clips together reach `qa_clips_total_mb` (2048 MB) |
| 201 | kept: `{ fichero, tipo, bytes, segundos }` |

Limits are published in `limits.json` + `docs/FICHA-TECNICA.md` (`qa_clip_max_mb`, `qa_clips_total_mb`, state `config`). Clips are not purged by
the server (session files are, after 14 days): whoever runs the QA collects them when the session ends.

### Notes

- Any world may use it: the Graboso is for everyone unless the world defines it as a relic (then only its carrier records, and so only
  its carrier's clips arrive). `plantillas/qa-range` does not define it.
- A clip put away while the page closes (`pagehide`) is not sent: the page is gone. The next one is.
- Tests: `test/clips-qa.test.ts`.

## Tester's voice: recorded the whole session, kept in pieces (QA mode only)

In a QA session the tester talks aloud about what they see. The page records the microphone for as long as the session lasts, in
pieces of about 30 s, and the server keeps every piece in the world's folder so it can be transcribed later with the time of each
sentence. It is part of QA mode: a normal world never records anything, never asks for the microphone for this and has no route.

### What happens

1. The page (`apps/plaza/voz-qa.ts`; rules in `packages/client/src/voz-qa.ts`, no DOM, tested with fakes) waits for the tester's first
   click, key or touch (the browser wants a gesture) **with QA on** (`__numinia.qa.activa`). Then it asks for the microphone once and
   records with `MediaRecorder` (opus in webm when the browser can, else ogg, else mp4).
2. Every 30 s the recorder is stopped and started again, so each file plays alone; the finished piece goes to `POST /qa/voz` with the
   guest ticket and `x-voz-inicio` (epoch ms at which the page started it) and `x-voz-segundos`. A failed upload is tried once more
   3 s later; if it fails again the console says `[qa] voice piece not saved: …` and the recording goes on.
3. When the page is hidden (`visibilitychange`) the piece in progress is closed and sent at once and a new one starts; on `pagehide`
   what was recorded so far (the recorder hands out a chunk per second; at most the last second is lost) is sent at once, with `keepalive`
   when it is small enough, and the microphone is let go.
4. A small pill at the top centre (no HUD element sits there at 568×320, 390×844, 844×390, 1280×720 or 1920×1080) says **«● Voz QA»** (red) the whole time it records; it does not cover the HUD. Pressing it
   pauses («‖ Voz QA en pausa»; the piece in progress is kept and the microphone is let go) and resumes. A denied or missing
   microphone says «Voz QA: sin micrófono» and is not asked for again (pressing the pill is the tester asking again). The words are
   Spanish + English like the rest of the HUD; a line is also said aloud (aria-live) when it starts, pauses or fails.
5. The server (`packages/server/src/voz-qa.ts`) writes `<MOTOR_MUNDO>/sesiones/voz/voz-AAAA-MM-DD-HH-MM-SS-mmm-xxxx.webm` — **UTC time at
   which the piece started**, milliseconds included — and one line of kind `voz` in `sesiones-<day>.jsonl`:
   `{ t, sesion, k: "voz", fichero, tipo, bytes, inicio, segundos, clase, aparato }` (`t` = when it arrived, `inicio` = the bounded start, ISO UTC).
   The start is a **claim**: it is believed only when it is not in the future and not more than 10 min before the arrival; otherwise
   the server uses the arrival minus the claimed seconds. Seconds are clamped 0–120. No IP, name or disk path is ever written or answered.

The Graboso asks for the microphone on its own: two `getUserMedia` calls are two streams, so neither one's stop silences the other
(the clip keeps its sound; the voice keeps recording). In XR the recording goes on (the pill is not in the lenses).

### The route

`POST /qa/voz`, body = one finished piece, `content-type: audio/webm`, `audio/ogg` or `audio/mp4`, headers `x-voz-inicio`, `x-voz-segundos`,
`Authorization: Bearer <guest ticket>`.

| Answer | When |
|---|---|
| 404 (the route does not exist, and `hay` does not list it) | the server was not started in QA mode |
| 405 | the server keeps no sessions folder |
| 401 | no valid guest ticket |
| 415 | not audio/webm, audio/ogg or audio/mp4 |
| 413 | over `qa_voz_trozo_max_mb` (8 MB; the body is cut) |
| 422 | empty, or the first bytes are not a webm (EBML) / ogg (`OggS`) / mp4 (`ftyp`) as the type says |
| 429 | another piece from the same network address is still arriving (a local socket is never capped) |
| 503 | `VOZ_QA_A_LA_VEZ` (4) pieces arriving at once |
| 507 | the world's voice together reaches `qa_voz_total_mb` (1024 MB) |
| 201 | kept: `{ fichero, tipo, bytes, inicio, segundos }` |

Limits are published in `limits.json` + `docs/FICHA-TECNICA.md` (`qa_voz_trozo_max_mb`, `qa_voz_total_mb`, state `config`). Pieces are not
purged by the server: whoever runs the QA collects them when the session ends. Tests: `test/voz-qa.test.ts`.
