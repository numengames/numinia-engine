# HTTP routes: who may call what, and what each can leak (SEC2)

One server answers HTTP and the WebSocket on one port (`packages/server/src/server.ts`). This page is the table of every HTTP route, derived from the
code (the dispatcher in `server.ts` and the `atender(...)` doors it calls). `test/rutas-http.test.ts` starts a real server and checks the three promises
below; if you add a route, add a row here and, if it is public, a line in `PUBLICAS` in that test.

1. **No public answer carries a disk path** (data, uploads, sessions, adventure, environment, world folder, home). `GET /sesiones` names its folder
   (`"carpeta": "sesiones"`), never its path (it used to return the absolute path: fixed in SEC2).
2. **A route that changes something never answers 2xx without a credential**: 401 (none or invalid), 403 (valid but not allowed) or 404 (door shut).
3. **A 404 says which routes exist** (`hay`: the engine's routes plus every `METHOD /path (feature)` the world's features added).

Auth words: **public** = no credential; **pass** = a numinia.com world pass (`Authorization: Bearer <pass>`, signed, for this world, with
`manage-organization` or an owner; the door answers 404 when the world has no `MOTOR_PASE_CLAVE`: fail closed); **admin code** = the world's
administration code (`MOTOR_ADMIN`) as a Bearer token; **guest ticket** = the Bearer ticket a page gets by entering the world; **loopback** = only
this machine.

## Engine routes

| Method + path | Auth | Returns | Can it leak? | CORS | Body cap | Rate limit |
|---|---|---|---|---|---|---|
| `GET /health` | public | `{ ok, version, huella, conectados, personas, agentes }` | counts only | none | - | none |
| `GET /status` | public | uptime, counts, version/commit, world card (name, description, cover), `pases` counts, `leemeIA`, `espejo`... | names the world, never people or paths | `*` (not when embed mode is on and the origin is foreign) | - | none |
| `GET /metrics` | public (a reverse proxy decides who reaches it; see below) | tick, bandwidth, per-phase cost, counters (JSON) | counts and timings, no people, no paths | none | - | none |
| `GET /metrics.prom` | public (same) | the same as Prometheus / OpenMetrics text | same | none | - | none |
| `GET /sesiones` | public (same) | `{ schema, carpeta, resumen, ahora }`: how each connected person entered (device class, browser, XR) | per-session device facts, no names, no IPs; `carpeta` is a folder NAME | none | - | none |
| `GET /manifiesto.json` (and `HEAD`) | public | the zone's files, each with sha256, size, class | public file names of the world | `*` | - | none |
| `GET /apps` | public | the world's apps: properties, events, card, files | no script text, no disk paths | none | - | none |
| `GET /leeme-ia` | public | the world's note for AIs (`aventura/LEEME-IA.md`), or 404 | whatever the owner wrote there: public by intent | `*` | - | none |
| `GET /llms.txt` | public | the world's page for AIs: what it is, its note, how to come in | same | `*` | - | none |
| `GET`/`HEAD /a/<sha256>.<ext>` | public | the house library and uploaded files, by content hash | only files in those folders; dotfiles, `..` and links out are refused | `*` | - | none |
| `PUT /a/<sha256>.<ext>` | guest ticket + may build | stores an upload under its hash | no | `*` | per type (`TOPES_MB`: glb/vrm 12 MB, png/jpg/webp 4, ktx2/hdr/mp3/ogg 8, mp4/webm 32, strokes 32 kB); 1 GB total; 4 uploads at once (503) | the caps |
| `OPTIONS /a/...` | public | CORS preflight | no | `*` | - | none |
| `GET /agentes` · `POST /agentes` · `DELETE /agentes/<id>` | pass | list / add / remove the outside AI agents | agent ids and names, no keys | `https://numinia.com` only | 4096 B | the pass |
| `GET /habitantes` · `POST /habitantes` · `DELETE /habitantes/<id>` | pass (building rungs also need the build permission) | the world's own AI inhabitants | their cards, no keys | `https://numinia.com` only | 16384 B | the pass |
| `GET /funciones` · `POST /funciones` | pass | switch the world's functions on/off | no | `https://numinia.com` only | 1024 B | the pass |
| `GET /apps/<id>/main.ts` · `PUT /apps/<id>/main.ts` · `POST /apps/<id>/recargar` | pass or admin code | read / replace / reload an app's script (server code) | the script's text, to an admin only | `https://numinia.com` only | 256 KB | 5 wrong codes in 10 min, then 429 |
| `POST /qa/clip` | guest ticket, and only when the server was started in QA mode (`MOTOR_QA=1`; otherwise 404, the route does not exist) | keeps one Graboso clip (webm/mp4) under `sesiones/clips/` and answers `{ fichero, tipo, bytes, segundos }` | no: a file name made by the server, never a path, an IP or a name | none (same origin) | `qa_clip_max_mb` (64 MB, 413) · 2048 MB in all (507) | 1 at a time per address (429), 2 in all (503) |
| `POST /qa/voz` | guest ticket, and only when the server was started in QA mode (`MOTOR_QA=1`; otherwise 404, the route does not exist) | keeps one piece (~30 s) of the tester's voice (audio webm/ogg/mp4) under `sesiones/voz/voz-<UTC start, ms>-<xxxx>.<ext>` and answers `{ fichero, tipo, bytes, inicio, segundos }` | no: a file name made by the server, never a path, an IP or a name | none (same origin) | `qa_voz_trozo_max_mb` (8 MB, 413) · 1024 MB in all (507) | 1 at a time per address (429), 4 in all (503) |
| `GET /mundo` | public | an HTML page with the download/upload buttons; says where the admin code can be read, never the code | the version of the engine | none; `x-frame-options: DENY`, strict CSP | - | none |
| `GET /mundo/estado` · `GET /mundo/zip` · `POST /mundo/zip` (form) · `PUT /mundo/zip` | admin code | the world's status / download the world as a zip / replace the world | the whole world: admin only | none | zip up to uploads cap + 128 MB, 20 000 entries | 10 wrong codes in 10 min, then 429; 403 when the world has no admin code |
| `POST`/`OPTIONS /espejo/embed` | loopback + local host + allowed origin + embed credential | the embed bridge (only when embed mode is on; otherwise the route does not exist) | no | the world's own origin only | small | bad credentials counted |
| anything else | - | 405 for methods other than GET/POST; otherwise the page (`index.html`, assets) when the engine serves it, or a 404 with `hay` | no | - | 4096 B (`MAX_BODY`) for POST bodies, cut at 64x | none |

`/metrics`, `/metrics.prom` and `/sesiones` are public **by design**: the world's own reverse proxy never publishes them (see `docs/MEDIDAS.md`).
Anyone who can reach the port directly can read them. They hold no names, IPs or paths, but they are an internal view: the owner decides whether
to protect them (SEC2 only documents; it does not change who may call).

## Routes the world's features add (`api.route`)

Each feature registers `METHOD /path` with the feature host (`packages/feature/src/index.ts`); the 404's `hay` lists them as `METHOD /path (feature)`.
They run with no credential unless the feature asks for one. Known ones: `GET /sonidos.json` (the sound table, public, cached 30 min, CORS `*`),
`GET /e/:token` (a QR's page: the token is signed with the server secret, a wrong one gets a 404 page), `POST /bienes/comprobar` (checks a receipt
and says what it is; it never adds anything: a POST that reads, not one that changes). A feature route that changes the world must check who is
asking itself; the world's feature tests are where that is pinned.

## Adding a route

1. Write the route; answer 401/403/404 without a credential if it changes anything.
2. Never put a disk path, a key or a person's name in a public answer (the test checks the paths).
3. Add its row here, and a line in `PUBLICAS` (or `SIN_CREDENCIAL`) in `test/rutas-http.test.ts`.
